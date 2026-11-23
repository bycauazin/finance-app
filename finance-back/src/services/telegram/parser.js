import { addDays, isCivilDate, parseCivilDate, toCivilDate } from "../../utils/dateUtils.js";

/**
 * Reads a Telegram message written the way people talk ("gastei 35 no
 * almoço", "tênis de 450 em 3x no nubank", "recebi 200 do freela ontem")
 * with plain rules. Pure: no database, no network. When it cannot tell what
 * the message means it returns { type: "unknown" } and the AI fallback
 * (when configured) gets a try.
 *
 * Result:
 *   { type: "query", query: "spent_today" | "income_today" | "balance" | "help" }
 *   { type: "entry", kind: "EXPENSE" | "EXTRA_INCOME", amountCents, description,
 *     date, method: "account" | "card", cardId, accountId, installments }
 *   { type: "unknown", reason }
 *
 * `cardId` / `accountId` are set only when the message names one of the
 * user's cards/accounts; `method: "card"` with no `cardId` means "on the
 * card" without saying which (the service picks when there is only one).
 */

const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const INCOME_VERBS = /\b(recebi|ganhei|entrou|entraram|caiu|cairam|receb(?:imento)?|pingou)\b/;
const EXPENSE_VERBS = /\b(gastei|paguei|comprei|torrei|gasto|compra|pagamento de|pago)\b/;
const CARD_WORDS = /\b(cartao|credito|no credito|parcelad[oa]|fatura)\b/;
const ACCOUNT_WORDS = /\b(pix|debito|dinheiro|especie|transferencia|ted|boleto)\b/;

const QUERIES = [
  ["help", /^\/?(ajuda|help|comandos|menu)\b|^\/start$/],
  ["spent_today", /^\/hoje\b|^\/gastos\b|\b(quanto|qto|qnt)\b.*\b(gastei|gastou|gasto|saiu|sai)\b.*\bhoje\b|\bgastos? (de )?hoje\b|\bhoje\b.*\b(quanto|qto)\b.*\b(gastei|gasto)\b/],
  ["income_today", /^\/entradas\b|\b(quanto|qto|qnt)\b.*\b(entrou|recebi|ganhei|caiu)\b.*\bhoje\b|\bentradas? (de )?hoje\b/],
  ["balance", /^\/saldo\b|^saldos?\??$|\b(meu|qual|quanto)\b.*\bsaldo\b|\bsaldo\b.*\b(conta|contas|hoje|atual)\b|\bquanto (eu )?tenho\b/],
];

/**
 * Amounts: "35", "35,50", "R$ 35", "1.200", "1.200,50", "1200.50", "2 mil", "1,5k".
 * Not an amount: the "3" in "3x", the "20" in "dia 20" or "20/11".
 */
const AMOUNT_RE = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil|k)?(?!\s*(?:x\b|vezes|parcelas?\b|\/))/g;

function parseAmount(raw, multiplier) {
  let s = raw;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const value = Number(s) * (multiplier ? 1000 : 1);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/** Finds the money amount, skipping numbers that belong to installments or dates. */
function findAmount(t) {
  const blocked = [];
  for (const re of [/\b\d{1,2}\s*(x|vezes|parcelas?)\b/g, /\bdia\s+\d{1,2}\b/g, /\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g]) {
    for (const m of t.matchAll(re)) blocked.push([m.index, m.index + m[0].length]);
  }
  for (const m of t.matchAll(AMOUNT_RE)) {
    const start = m.index + m[0].indexOf(m[1]);
    if (blocked.some(([a, b]) => start >= a && start < b)) continue;
    // A digit glued to letters ("99pop", "c6") is a name, not an amount.
    const before = t[m.index - 1];
    const after = t[start + m[1].length];
    if ((before && /[a-z]/.test(before)) || (!m[2] && after && /[a-z]/.test(after))) continue;
    const cents = parseAmount(m[1], m[2]);
    if (cents && cents > 0) return { cents, text: m[0] };
  }
  return null;
}

function findInstallments(t) {
  const m = t.match(/\b(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas)\b/) ?? t.match(/\bparcelad[oa] em (\d{1,2})\b/);
  if (!m) return { count: 1, text: null };
  const count = Number(m[1]);
  return { count: count >= 1 && count <= 72 ? count : 1, text: m[0] };
}

/** "hoje", "ontem", "anteontem", "dia 20", "20/11", "20/11/2026". A day after today means last month. */
function findDate(t, today) {
  if (/\banteontem\b/.test(t)) return { date: addDays(today, -2), text: "anteontem" };
  if (/\bontem\b/.test(t)) return { date: addDays(today, -1), text: "ontem" };
  const { year, month, day } = parseCivilDate(today);
  const full = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (full) {
    const y = full[3] ? (full[3].length === 2 ? 2000 + Number(full[3]) : Number(full[3])) : year;
    let date = toCivilDate(y, Number(full[2]), Number(full[1]));
    if (!full[3] && date > today) date = toCivilDate(y - 1, Number(full[2]), Number(full[1]));
    if (isCivilDate(date)) return { date, text: full[0] };
  }
  const dayOnly = t.match(/\bdia\s+(\d{1,2})\b/);
  if (dayOnly) {
    const d = Number(dayOnly[1]);
    let date = toCivilDate(year, month, d);
    if (d > day) date = month === 1 ? toCivilDate(year - 1, 12, d) : toCivilDate(year, month - 1, d);
    if (isCivilDate(date)) return { date, text: dayOnly[0] };
  }
  return { date: today, text: /\bhoje\b/.test(t) ? "hoje" : null };
}

/** The first of `items` whose name appears as whole words in the text. Longest names win ("Nubank PJ" over "Nubank"). */
function findNamed(t, items) {
  const sorted = [...items].sort((a, b) => b.name.length - a.name.length);
  for (const item of sorted) {
    const name = strip(item.name).trim();
    if (name.length < 2) continue;
    const re = new RegExp(`(^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`);
    const m = t.match(re);
    if (m) return { item, text: name };
  }
  return null;
}

const FILLERS = new Set(
  "gastei paguei comprei torrei gasto compra pago pagamento recebi ganhei entrou entraram caiu cairam recebimento pingou de do da dos das no na nos nas num numa em com um uma uns umas o a os as pra para pro por pelo pela reais real conto contos pila r$ e que foi hoje ontem anteontem dia meu minha cartao credito debito pix dinheiro especie transferencia ted boleto fatura parcelado parcelada vezes x mil k ai la"
    .split(" "),
);

/** Words the rules rely on: a near-miss ("gatei", "catão", "recibi") means the rules probably read it wrong. */
const KEYWORDS = ["gastei", "paguei", "comprei", "recebi", "ganhei", "entrou", "cartao", "credito", "debito", "parcelado", "parcelas", "vezes", "ontem", "anteontem"];

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** True when a word looks like a misspelled keyword (distance 1, or 2 for longer words). */
export function looksLikeTypo(word) {
  if (word.length < 4 || KEYWORDS.includes(word)) return false;
  return KEYWORDS.some((k) => Math.abs(k.length - word.length) <= 2 && editDistance(word, k) <= (word.length >= 6 ? 2 : 1));
}

/** What is left once amount, date, installments, card/account and filler words are taken out. */
function describe(normalized, original, removals) {
  let t = normalized;
  for (const r of removals.filter(Boolean)) t = t.replace(r, " ");
  const words = t.split(/[^a-z0-9]+/).filter((w) => w && !FILLERS.has(w) && !/^\d+$/.test(w));
  if (words.length === 0) return "";
  // Keep the user's own spelling (accents) for the words that survived.
  const originalWords = original.split(/\s+/);
  const pretty = words.map((w) => originalWords.find((o) => strip(o).replace(/[^a-z0-9]/g, "") === w)?.replace(/[^\p{L}\p{N}]/gu, "") || w);
  const text = pretty.join(" ").slice(0, 80);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * @param {string} message
 * @param {{ today: string, cards?: { id: string, name: string }[], accounts?: { id: string, name: string }[] }} ctx
 */
export function parseMessage(message, { today, cards = [], accounts = [] }) {
  const original = String(message ?? "").trim().slice(0, 300);
  const t = strip(original).replace(/\s+/g, " ");
  if (!t) return { type: "unknown", reason: "empty" };

  const amount = findAmount(t);
  if (!amount) {
    for (const [query, re] of QUERIES) if (re.test(t)) return { type: "query", query };
    return { type: "unknown", reason: "no_amount" };
  }

  const income = INCOME_VERBS.test(t) && !EXPENSE_VERBS.test(t.replace(INCOME_VERBS, ""));
  const installments = findInstallments(t);
  const { date, text: dateText } = findDate(t, today);
  const card = income ? null : findNamed(t, cards);
  const account = findNamed(t, accounts);
  const saysCard = CARD_WORDS.test(t) || installments.count > 1;
  const saysAccount = ACCOUNT_WORDS.test(t);
  // "no pix do nubank" is the account; "no nubank" with a Nubank card is the card.
  const method = !income && (saysCard || (card && !saysAccount)) ? "card" : "account";

  const description = describe(t, original, [
    amount.text,
    installments.text,
    dateText,
    method === "card" ? card?.text : null,
    method === "account" ? account?.text : null,
  ]);
  if (!description) return { type: "unknown", reason: "no_description", amountCents: amount.cents };
  const suspect = strip(description).split(/[^a-z0-9]+/).some(looksLikeTypo);

  return {
    type: "entry",
    suspect,
    kind: income ? "EXTRA_INCOME" : "EXPENSE",
    amountCents: amount.cents,
    description,
    date,
    method,
    cardId: method === "card" ? (card?.item.id ?? null) : null,
    accountId: method === "account" ? (account?.item.id ?? null) : null,
    installments: method === "card" ? installments.count : 1,
  };
}
