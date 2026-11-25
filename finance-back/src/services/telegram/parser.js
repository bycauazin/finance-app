import { addDays, isCivilDate, parseCivilDate, toCivilDate } from "../../utils/dateUtils.js";

/**
 * Reads a Telegram message written the way people talk ("gastei 35 no
 * almoço", "tênis de 450 em 3x no nubank", "recebi 200 do freela ontem")
 * with plain rules. Pure: no database, no network. When it cannot tell what
 * the message means it returns { type: "unknown" } and the AI fallback
 * (when configured) gets a try.
 *
 * Result:
 *   { type: "query", query: "spent_on" | "income_on", date } (the day asked about: hoje, ontem, dia 20, 20/11)
 *   { type: "query", query: "spent_month", month: "YYYY-MM", filter: "one_off" | "card" | "bills" | null }
 *   { type: "query", query: "income_month", month: "YYYY-MM" }
 *   { type: "query", query: "wishes_fit" | "fixed_bills" | "debts" }
 *   { type: "query", query: "wishes", priority: "HIGH" | "MEDIUM" | "LOW" | null } (the pending wish list)
 *   { type: "query", query: "balance" | "to_pay" | "can_spend" | "help" }
 *   { type: "wish", name, estimatedCents }
 *   { type: "entry", kind: "EXPENSE" | "EXTRA_INCOME", amountCents, description,
 *     date, method: "account" | "card", cardId, accountId, installments }
 *   { type: "unknown", reason }
 *
 * `cardId` / `accountId` are set only when the message names one of the
 * user's cards/accounts; `method: "card"` with no `cardId` means "on the
 * card" without saying which (the service picks when there is only one).
 */

const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const INCOME_VERBS = /\b(recebi|ganhei|entrou|entraram|caiu|cairam|receb(?:imento)?|pingou|vendi|reembolso|reembolsaram|estorno|estornaram|devolveram|me pagou|me pagaram|me deu|me deram|me transferiu)\b/;
const EXPENSE_VERBS = /\b(gastei|paguei|comprei|torrei|gasto|compra|pagamento de|pago)\b/;
const CARD_WORDS = /\b(cartao|credito|no credito|parcelad[oa]|fatura)\b/;
const ACCOUNT_WORDS = /\b(pix|debito|dinheiro|especie|transferencia|ted|boleto)\b/;

// Questions, written the way people ask (no amount in the message). The "/" commands still work.
const SPENT = String.raw`(gastei|gastou|gastamos|gasto|gastos|saiu|sairam|paguei)`;
const INCOME = String.raw`(entrou|entraram|recebi|ganhei|caiu|entrada|entradas|recebimento|recebimentos)`;
// The day a question is about. Also "dia 20" and "20/11" (no amount in a question, so they are dates).
const TODAY = String.raw`(hoje|do dia|de hoje|ontem|anteontem|dia \d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)`;
// The month a question is about: "esse mês", "mês passado", "em outubro".
const MONTH_NAMES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTH_WORD = String.raw`(mes|${MONTH_NAMES.join("|")})`;
const SPENDING_FILTERS = [
  ["one_off", /\b(avulsos?|pix|debito|dinheiro)\b/],
  ["card", /\b(cartao|cartoes|credito)\b/],
  ["bills", /\b(contas?|fix[ao]s|boletos?)\b/],
];

/** "avulsos", "cartão" or "contas" in a month question: what part of the spending to list (null = all). */
export function spendingFilter(text) {
  const t = strip(String(text ?? ""));
  return SPENDING_FILTERS.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** "YYYY-MM" the question is about: the named month (last time it happened), "mês passado", or this month. */
export function monthAsked(t, today) {
  const [year, month] = today.split("-").map(Number);
  if (/\bmes passado\b/.test(t)) return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const named = MONTH_NAMES.findIndex((name) => new RegExp(String.raw`\b${name}\b`).test(t)) + 1;
  if (named) return `${named > month ? year - 1 : year}-${String(named).padStart(2, "0")}`;
  return today.slice(0, 7);
}

/** "prioridade alta", "desejos de média": which priority of the wish list to show (null = all). */
export function wishPriority(text) {
  const t = strip(String(text ?? ""));
  if (/\b(alta|altas|urgentes?)\b/.test(t)) return "HIGH";
  if (/\b(media|medias)\b/.test(t)) return "MEDIUM";
  if (/\b(baixa|baixas)\b/.test(t)) return "LOW";
  return null;
}

/** Questions that are not about paying something ("paguei o empréstimo" pays a bill). */
const NOT_PAYING = String.raw`^(?!.*\b(paguei|pago|paga|quitei|pagar)\b)`;

const QUERIES = [
  // "o que da lista dá pra comprar?", "algum desejo cabe na sobra?"
  ["wishes_fit", /\b(desejos?|lista)\b.*\b(da pra|consigo|posso|cabe|cabem|caberia)\b|\b(da pra|consigo|posso) comprar\b.*\b(desejos?|lista)\b|\bcabem? na sobra\b/],
  // "mostrar lista de desejos", "meus desejos", "/desejos" (adding one is "quero comprar X" / "lista de desejos: X")
  ["wishes", /^\/desejos\b|^desejos?$|\blistas? de desejos?\b|\b(meus|minhas|os|quais) (sao )?(os )?(meus )?desejos\b|\bdesejos (pendentes|de prioridade)\b/],
  ["help", /^\/?(ajuda|help|comandos|menu|exemplos?)\b|^\/start$|\bo que (voce|vc) (faz|sabe)\b|\bcomo (te )?(uso|usar|funciona)\b/],
  // "minhas faturas", "qual o valor da fatura?" (paying one is "paguei a fatura…", handled as a bill)
  ["invoices", /^(?!.*\b(paguei|pago|paga|quitei|pagar)\b).*\bfaturas?\b/],
  ["to_pay", /\b(falta|faltam)\b.*\bpagar\b|\bcontas? (a|pra|para) pagar\b|\bo que (eu )?(tenho|preciso) (que |de )?pagar\b|\b(proximas|proximos) (contas|vencimentos)\b|\bvencimentos?\b|\bcontas? em aberto\b|\bo que (vence|ta vencendo)\b/],
  ["can_spend", /\b(posso|da pra|consigo|pode) gastar\b|\b(quanto|qnto|qto) (me )?sobra\b|\bsobra (do|no|esse|este) mes\b|\bcomo (ta|esta|estou) (o )?(meu )?mes\b|\bvai sobrar\b/],
  // "quanto gastei no mês?", "gastos de outubro", "quanto gastei com avulsos" (no day named = the month)
  ["spent_month", new RegExp(String.raw`^\/mes\b|\b${SPENT}\b.*\b(${MONTH_WORD}|avulsos?)\b|\b${MONTH_WORD}\b.*\b${SPENT}\b`)],
  // "quanto recebi esse mês?", "entradas de outubro"
  ["income_month", new RegExp(String.raw`\b${INCOME}\b.*\b${MONTH_WORD}\b|\b${MONTH_WORD}\b.*\b${INCOME}\b`)],
  // "minhas contas fixas", "quais assinaturas eu tenho"
  ["fixed_bills", new RegExp(String.raw`${NOT_PAYING}.*(\bcontas? fix[ao]s\b|\bassinaturas?\b|\bgastos? fixos?\b)`)],
  // "quanto eu devo?", "minhas dívidas", "quanto falta do empréstimo"
  ["debts", new RegExp(String.raw`${NOT_PAYING}.*(\b(quanto|o que) (eu )?(devo|to devendo|estou devendo)\b|\bdividas?\b|\bemprestimos?\b)`)],
  ["spent_on", new RegExp(String.raw`^\/(hoje|gastos)\b|\b${SPENT}\b.*\b${TODAY}\b|\b${TODAY}\b.*\b${SPENT}\b`)],
  ["income_on", new RegExp(String.raw`^\/entradas\b|\b${INCOME}\b.*\b${TODAY}\b|\b${TODAY}\b.*\b${INCOME}\b`)],
  ["balance", /^\/saldo\b|\bsaldos?\b|\bquanto (eu )?tenho\b|\bquanto (tem|ta|esta) na conta\b|\bquanto de dinheiro\b|\bdinheiro (eu )?tenho\b/],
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

const WISH_RE = /^(?:quero comprar|vou querer comprar|preciso comprar|desejo:|lista de desejos:?|add desejo:?)\s+(.+)$/i;
const WISH_ADD = String.raw`(?:por favor[,:]?\s+)?(?:pode\s+)?(?:adicion(?:ar|a|e)|coloc(?:ar|a)|coloque|inclu(?:ir|a|i)|bot(?:ar|a|e))`;
const WISH_LIST = String.raw`(?:na|à|a)\s+(?:minha\s+)?lista(?:\s+de\s+desejos)?`;
const WISH_LIST_FIRST = new RegExp(String.raw`^${WISH_ADD}\s+${WISH_LIST}(?:[,:]?\s+(.+))?[.!?]*$`, "i");
const WISH_ITEM_FIRST = new RegExp(String.raw`^${WISH_ADD}\s+(.+?)\s+${WISH_LIST}(?:\s+(.+))?[.!?]*$`, "i");
const WISH_ESTIMATE = /\s+(?:com\s+)?(?:valor estimado|pre[cç]o estimado|estimativa)\b\s*(?:de\b|:)?\s*(.+)$/i;

/** A wish to add to the list: { type: "wish", name, estimatedCents } (estimate null when no amount). */
function parseWish(original) {
  const m = original.match(WISH_RE) ?? original.match(WISH_LIST_FIRST) ?? original.match(WISH_ITEM_FIRST);
  if (!m) return null;
  let rest = [m[1], m[2]].filter(Boolean).join(" ").trim();
  if (!rest) return null;
  // "lista de desejos prioridade alta", "lista de desejos completa": asking to see it, not adding.
  if (/^(?:de\s+|com\s+)?(?:prioridade\s+)?(?:alta|m[eé]dia|baixa|completa|toda|inteira|pendentes?)[?!.]*$/i.test(rest)) return null;
  const estimate = rest.match(WISH_ESTIMATE);
  const amount = findAmount((estimate?.[1] ?? rest).toLowerCase());
  if (estimate) {
    rest = rest.slice(0, estimate.index);
  } else if (amount) {
    const at = rest.toLowerCase().indexOf(amount.text);
    rest = `${rest.slice(0, at)} ${rest.slice(at + amount.text.length)}`;
  }
  let name = rest.replace(/\br\$\s*/gi, " ").replace(/^\s*(?:um|uma|uns|umas|o|a|os|as)\s+/i, "").replace(/\s+/g, " ").trim().replace(/[.!?,;:]+$/, "");
  // Leftovers around the removed amount: "por R$ 349 reais", "de uns 4000".
  for (let before = ""; before !== name; ) {
    before = name;
    name = name.replace(/\s+(?:de|por|tipo|uns|umas|mais ou menos|reais|conto|contos|pila|r\$)$/i, "").trim();
  }
  name = name.slice(0, 60);
  if (!name) return null;
  return { type: "wish", name: name.charAt(0).toUpperCase() + name.slice(1), estimatedCents: amount?.cents ?? null };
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
  "gastei paguei comprei torrei gasto compra pago pagamento recebi ganhei entrou entraram caiu cairam recebimento pingou vendi reembolso reembolsaram estorno estornaram devolveram deu deram transferiu pagou pagaram me ficou custou total valor de do da dos das no na nos nas num numa em com um uma uns umas o a os as pra para pro por pelo pela reais real conto contos pila r$ e que foi hoje ontem anteontem dia meu minha cartao credito debito pix dinheiro especie transferencia ted boleto fatura parcelado parcelada vezes x mil k ai la"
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

  const wish = parseWish(original);
  if (wish) return wish;

  const amount = findAmount(t);
  if (!amount) {
    for (const [query, re] of QUERIES) {
      if (!re.test(t)) continue;
      if (query === "wishes") return { type: "query", query, priority: wishPriority(t) };
      if (query === "income_month") return { type: "query", query, month: monthAsked(t, today) };
      if (query === "spent_month") return { type: "query", query, month: monthAsked(t, today), filter: spendingFilter(t) };
      return query === "spent_on" || query === "income_on" ? { type: "query", query, date: findDate(t, today).date } : { type: "query", query };
    }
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
  // Money in from selling, refunds and chargebacks reads better with what it was.
  const kindWord = /\bvendi\b/.test(t) ? "Venda de" : /\bestorn/.test(t) ? "Estorno" : /\breembols/.test(t) ? "Reembolso" : null;
  const label = kindWord ? `${kindWord} ${description.charAt(0).toLowerCase()}${description.slice(1)}` : description;
  // Likely misread: a word that looks like a misspelled keyword, or a long leftover
  // ("pao leite padaria esquina") the rules cannot shorten well. The AI reads these.
  // Also an "expense" that talks about the wish list: probably a wish the rules missed.
  const words = strip(description).split(/[^a-z0-9]+/).filter(Boolean);
  const suspect = words.some(looksLikeTypo) || words.length >= 4 || /\b(?:desej|lista\b)/.test(strip(t));

  return {
    type: "entry",
    suspect,
    kind: income ? "EXTRA_INCOME" : "EXPENSE",
    amountCents: amount.cents,
    description: label,
    date,
    method,
    cardId: method === "card" ? (card?.item.id ?? null) : null,
    accountId: method === "account" ? (account?.item.id ?? null) : null,
    installments: method === "card" ? installments.count : 1,
  };
}

/**
 * Amount (or null), date and named account of a message that pays a bill
 * ("paguei a internet", "paguei 45 da professora ontem no pix do nubank").
 * @param {string} message
 * @param {{ today: string, accounts?: { id: string, name: string }[] }} ctx
 */
export function paymentDetails(message, { today, accounts = [] }) {
  const t = strip(String(message ?? "")).replace(/\s+/g, " ");
  return {
    amountCents: findAmount(t)?.cents ?? null,
    date: findDate(t, today).date,
    accountId: findNamed(t, accounts)?.item.id ?? null,
  };
}
