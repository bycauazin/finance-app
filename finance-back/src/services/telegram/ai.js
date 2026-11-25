import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { env } from "../../config/env.js";
import { addDays, isCivilDate } from "../../utils/dateUtils.js";
import { MAX_CENTS } from "../../utils/moneyUtils.js";
import logger from "../logger.js";

/**
 * AI fallback for the Telegram bot: reads a message the rules could not (or
 * probably misread), with typos, numbers in words, "segunda passada"…
 *
 * Provider: Google Gemini when GEMINI_API_KEY is set (free tier available),
 * otherwise Claude when ANTHROPIC_API_KEY is set; no key = AI off.
 *
 * What it receives: the message, today's date and the NAMES of the user's
 * cards and accounts. Never balances or amounts from the app.
 * What it returns: the same shape as parser.js, after every field is checked
 * here (amount, date, card/account must be the user's). It never saves:
 * the user still confirms the summary with "Salvar".
 */

/**
 * One try, no automatic retries: the webhook runs on Vercel with a 30 s limit,
 * and a slow AI must not get the function killed (Telegram would then resend
 * the same message and hold the next ones). Past this, "não entendi" stands.
 */
const TIMEOUT_MS = 10_000;

const INTENTS = ["entry", "spent", "spent_month", "income", "balance", "to_pay", "can_spend", "invoices", "wishes", "wishes_fit", "income_month", "fixed_bills", "debts", "add_wish", "none"];

const Reading = z.object({
  intent: z.enum(INTENTS),
  kind: z.enum(["EXPENSE", "EXTRA_INCOME"]),
  amount_reais: z.number(),
  description: z.string(),
  date: z.string(),
  method: z.enum(["account", "card"]),
  card_name: z.string().nullable(),
  account_name: z.string().nullable(),
  installments: z.number().int(),
});

/** Same fields as `Reading`, as plain JSON Schema (Gemini's response_format). */
const READING_JSON_SCHEMA = {
  type: "object",
  properties: {
    intent: { type: "string", enum: INTENTS },
    kind: { type: "string", enum: ["EXPENSE", "EXTRA_INCOME"] },
    amount_reais: { type: "number" },
    description: { type: "string" },
    date: { type: "string", description: "YYYY-MM-DD" },
    method: { type: "string", enum: ["account", "card"] },
    card_name: { type: ["string", "null"] },
    account_name: { type: ["string", "null"] },
    installments: { type: "integer" },
  },
  required: ["intent", "kind", "amount_reais", "description", "date", "method", "card_name", "account_name", "installments"],
};

const SYSTEM = `You read short Brazilian Portuguese messages sent to a personal finance bot and turn them into structured data. Users type fast on the phone: expect typos ("gatei" = gastei, "catão" = cartão, "amoço" = almoço), slang ("conto", "pila" = reais), numbers in words ("trinta e cinco" = 35) and relative dates ("segunda passada", "sexta").

intent:
- "entry": the user spent or received money. Needs an amount and what it was for.
- "spent": a question about how much was spent on one day (today, yesterday, "dia 20", "segunda"...). Put that day in "date".
- "income": a question about how much came in on one day. Put that day in "date".
- "balance": a question about the account balances.
- "to_pay": a question about which bills are still to pay this month.
- "can_spend": a question about how much is left to spend this month.
- "invoices": a question about credit card bills ("qual o valor da minha fatura?", "quanto tá o cartão?"): the answer lists every card's bill and the total.
- "spent_month": a question about how much was spent in a whole month ("quanto gastei no mês?", "gastos de outubro", "quanto foi de avulsos?"). Put any day of that month in "date" (this month when none is named).
- "wishes": asks to see the wish list ("listar lista de desejos", "mostrar meus desejos", "o que tem na minha lista?", "desejos de prioridade alta").
- "add_wish": asks to put something on the wish list, to buy later ("coloca escova elétrica na lista de desejos, uns 30 reais", "anota aí que quero um ps5", "bota na minha lista um tênis de 300"). Not a purchase already made: "comprei", "gastei", "paguei" are "entry".
- "wishes_fit": asks what from the wish list can be bought now / fits in what is left this month ("dá pra comprar algo da lista?", "o que cabe na sobra?").
- "income_month": how much came in during a whole month ("quanto recebi esse mês?", "entradas de outubro"). Put any day of that month in "date".
- "fixed_bills": asks to see the fixed monthly bills or subscriptions ("minhas contas fixas", "quais assinaturas eu tenho?").
- "debts": asks how much the user owes, to people or in loans ("quanto eu devo?", "minhas dívidas", "quanto falta do empréstimo?").
- Questions about a whole week are "none" (not supported yet).
- "none": anything else (greetings, unclear text, several different purchases in one message, no amount). Never guess an amount.

For "entry":
- kind: "EXTRA_INCOME" when money came in (recebi, ganhei, vendi, caiu, me pagaram, reembolso); otherwise "EXPENSE".
- amount_reais: the total in reais as a number (35.5 for "35,50"). For installments ("3x de 150"), the total (450).
- description: what it was, 1 to 4 words, Portuguese, first letter capitalized, typos fixed ("Almoço", "Uber", "Pão e leite", "Venda da bike"). No amount, date or payment method in it.
- date: YYYY-MM-DD, using the given today. No date mentioned = today. Never a future date.
- method: "card" when paid by credit card (cartão, crédito, parcelado, "em 3x", or a card name from the list); otherwise "account".
- card_name / account_name: copy the exact name from the user's lists when the message refers to one, else null.
- installments: number of installments for card purchases, 1 when not said.

For "add_wish":
- description: the item, 1 to 6 words, Portuguese, first letter capitalized, typos fixed ("Escova elétrica", "PS5", "Tênis de corrida"). No amount or list words in it.
- amount_reais: the estimated price in reais when the message gives one, else 0.
- Other fields neutral, as below.

For other intents fill the entry fields with neutral values: kind "EXPENSE", amount_reais 0, description "", method "account", names null, installments 1, and date = the day asked about for "spent"/"income", a day of the month asked about for "spent_month"/"income_month", today otherwise.

Answer only with the JSON object.`;

/** "gemini", "anthropic" or null (AI off). */
export const aiProvider = () => (env.GEMINI_API_KEY ? "gemini" : env.ANTHROPIC_API_KEY ? "anthropic" : null);
export const aiEnabled = () => aiProvider() !== null;

const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const byName = (items, name) => (name ? (items.find((i) => strip(i.name) === strip(name)) ?? null) : null);

/**
 * Checks the AI's answer and converts it to the parser's shape, or null.
 * Exported for tests (no network).
 */
export function toParsed(r, { today, cards = [], accounts = [] }) {
  if (!r) return null;
  const validDay = (d) => (isCivilDate(d) && d <= today && d >= addDays(today, -366) ? d : null);
  if (r.intent === "balance" || r.intent === "to_pay" || r.intent === "can_spend" || r.intent === "invoices" || ["wishes", "wishes_fit", "fixed_bills", "debts"].includes(r.intent)) return { type: "query", query: r.intent, viaAI: true };
  if (r.intent === "income_month") return { type: "query", query: "income_month", month: (validDay(r.date) ?? today).slice(0, 7), viaAI: true };
  if (r.intent === "spent" || r.intent === "income") {
    const date = validDay(r.date);
    return date ? { type: "query", query: r.intent === "spent" ? "spent_on" : "income_on", date, viaAI: true } : null;
  }
  // The part of the spending asked about (avulsos, cartão, contas) is read from the message by the rules.
  if (r.intent === "spent_month") return { type: "query", query: "spent_month", month: (validDay(r.date) ?? today).slice(0, 7), viaAI: true };
  if (r.intent === "add_wish") {
    const name = r.description.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!name) return null;
    const cents = Math.round(r.amount_reais * 100);
    const estimatedCents = Number.isFinite(cents) && cents > 0 && cents <= MAX_CENTS ? cents : null;
    return { type: "wish", name: name.charAt(0).toUpperCase() + name.slice(1), estimatedCents, viaAI: true };
  }
  if (r.intent !== "entry") return null;

  const amountCents = Math.round(r.amount_reais * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > MAX_CENTS) return null;
  const description = r.description.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!description) return null;
  // A date the AI made up far in the past, or in the future, is not trusted: today instead.
  const date = isCivilDate(r.date) && r.date <= today && r.date >= addDays(today, -366) ? r.date : today;

  const card = byName(cards, r.card_name);
  const method = r.kind === "EXPENSE" && (r.method === "card" || card) ? "card" : "account";
  const installments = method === "card" && Number.isInteger(r.installments) && r.installments >= 1 && r.installments <= 72 ? r.installments : 1;
  return {
    type: "entry",
    kind: r.kind,
    amountCents,
    description: description.charAt(0).toUpperCase() + description.slice(1),
    date,
    method,
    cardId: method === "card" ? (card?.id ?? null) : null,
    accountId: method === "account" ? (byName(accounts, r.account_name)?.id ?? null) : null,
    installments,
    suspect: false,
    viaAI: true,
  };
}

// ── Providers: each returns the raw reading object, or null ──

let gemini;
async function readWithGemini(prompt) {
  gemini ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const interaction = await gemini.interactions.create(
    {
      model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      input: prompt,
      system_instruction: SYSTEM,
      // Not kept by Google for later retrieval through the API.
      store: false,
      response_format: { type: "text", mime_type: "application/json", schema: READING_JSON_SCHEMA },
      generation_config: { thinking_level: "minimal", max_output_tokens: 1024 },
    },
    { timeout_ms: TIMEOUT_MS, retries: { strategy: "none" } },
  );
  if (!interaction.output_text) {
    logger.warn("Telegram AI (Gemini) gave no text", { status: interaction.status });
    return null;
  }
  const checked = Reading.safeParse(JSON.parse(interaction.output_text));
  if (!checked.success) {
    logger.warn("Telegram AI (Gemini) answer did not match the schema");
    return null;
  }
  return checked.data;
}

let anthropic;
async function readWithClaude(prompt) {
  anthropic ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 0 });
  const response = await anthropic.messages.parse({
    model: env.ANTHROPIC_MODEL || "claude-haiku-5-5",
    max_tokens: 2048,
    system: SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(Reading) },
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    logger.warn("Telegram AI (Claude) gave no reading", { stopReason: response.stop_reason });
    return null;
  }
  return response.parsed_output;
}

/**
 * Asks the configured AI. Returns the checked result, or null when it does
 * not understand, refuses, times out or the API fails (the bot then shows
 * the usual "não entendi" message).
 * @param {string} text
 * @param {{ today: string, cards?: { id: string, name: string }[], accounts?: { id: string, name: string }[] }} ctx
 */
export async function interpret(text, ctx) {
  const provider = aiProvider();
  if (!provider) return null;
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${ctx.today}T12:00:00Z`));
  const prompt = [
    `Today: ${ctx.today} (${weekday})`,
    `User's credit cards: ${ctx.cards?.map((c) => c.name).join(", ") || "(none)"}`,
    `User's accounts: ${ctx.accounts?.map((a) => a.name).join(", ") || "(none)"}`,
    "",
    "Message:",
    `<message>${String(text).slice(0, 300)}</message>`,
  ].join("\n");
  try {
    // Hard stop on top of the SDK timeouts, whatever the SDK does inside.
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error("AI deadline"), { name: "TimeoutError" })), TIMEOUT_MS + 1_000);
    });
    const call = provider === "gemini" ? readWithGemini(prompt) : readWithClaude(prompt);
    const reading = await Promise.race([call, deadline]).finally(() => clearTimeout(timer));
    return toParsed(reading, ctx);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) logger.error("Telegram AI: invalid ANTHROPIC_API_KEY");
    else if (error instanceof Anthropic.APIError) logger.warn("Telegram AI (Claude) API error", { status: error.status });
    // Gemini errors: log the status/name only (the message can echo the request).
    else logger.warn(`Telegram AI (${provider}) failed`, { status: error?.status, error: error?.name ?? "Error" });
    return null;
  }
}
