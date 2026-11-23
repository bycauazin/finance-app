/**
 * "Paguei a professora de inglês", "cortei o cabelo 40", "paguei a fatura do
 * nubank": finds which open bill of the month a message is paying. Pure: gets
 * the message and the open lines, no database. A card invoice also needs a
 * payment word ("paguei", "quitei").
 *
 * A bill matches when the significant words of its name are in the message
 * ("Inglês" ← "professora de inglês", "Plano de saúde" ← "paguei o plano de
 * saúde"). A card invoice also needs "fatura" or "cartão" in the message, so
 * "mercado 50 no nubank" is never read as paying the Nubank invoice; a loan
 * installment needs "parcela" or "empréstimo" (or its own name).
 */

const strip = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const STOP = new Set(["de", "do", "da", "dos", "das", "e", "a", "o", "conta", "fatura", "parcela", "mensalidade", "pagamento", "the"]);

/** Words that identify a bill ("Plano de saúde" → plano, saude). */
const keyWords = (name) => strip(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));

/**
 * True when a word of the message starts like `word`: the stem is the word minus its
 * last two letters, at least 4 ("corte" → "cort": cortei, cortar; "academia" → "academ":
 * academias). Short words (3 letters) must match whole.
 */
function hasWord(text, word) {
  const stem = word.length <= 4 ? word : word.slice(0, Math.max(4, word.length - 2));
  return new RegExp(`(^|[^a-z0-9])${stem}[a-z0-9]*($|[^a-z0-9])`).test(text);
}

/**
 * Open bills the message refers to, best first.
 * @param {string} message
 * @param {{ id: string, name: string, source: string, kind: string, status: string }[]} bills open EXPENSE lines
 * @returns {{ bill: object, score: number }[]}
 */
export function matchBills(message, bills) {
  const t = strip(message);
  // An invoice is paid, never bought with: "comprei 450 em 3x no cartão nubank" is a purchase.
  const saysInvoice = /\b(fatura|cartao)\b/.test(t) && /\b(paguei|pago|paga|quitei|quitar|pagar|acertei)\b/.test(t);
  const saysLoan = /\b(parcela|emprestimo|financiamento)\b/.test(t);
  const found = [];
  for (const bill of bills) {
    if (bill.kind !== "EXPENSE" || bill.status !== "PENDING") continue;
    const words = keyWords(bill.name);
    if (words.length === 0) continue;
    const hits = words.filter((w) => hasWord(t, w));
    // All words of a short name, or most of a long one ("Plano de saúde Unimed" ← "plano de saude").
    const enough = hits.length === words.length || (hits.length >= 2 && hits.length >= words.length - 1);
    if (!enough) continue;
    if (bill.source === "CARD_INVOICE" && !saysInvoice) continue;
    if (bill.source === "LOAN" && !saysLoan && hits.length < 2) continue;
    found.push({ bill, score: hits.reduce((s, w) => s + w.length, 0) });
  }
  return found.sort((a, b) => b.score - a.score);
}

/**
 * What paying `amountCents` (null = not said) of a bill means:
 *   "pay"  — pays it all (the amount said, or what is left)
 *   "part" — pays a part, the rest stays to pay (fixed and one-off bills)
 *   "site" — a part of a card invoice or loan installment: done on the site
 * @param {{ source: string, amountCents: number, advancedCents?: number }} bill
 * @param {number | null} amountCents
 */
export function paymentPlan(bill, amountCents) {
  const advanced = bill.advancedCents ?? 0;
  const left = Math.max(0, bill.amountCents - advanced);
  if (amountCents === null || amountCents === undefined || amountCents === left) return { mode: "pay", payCents: left, totalCents: bill.amountCents, leftAfterCents: 0 };
  if (amountCents > left) {
    // Paid more than it said (the light bill came higher): the bill's total becomes what was really paid.
    return { mode: "pay", payCents: amountCents, totalCents: advanced + amountCents, leftAfterCents: 0 };
  }
  if (bill.source === "CARD_INVOICE" || bill.source === "LOAN") return { mode: "site", payCents: amountCents, totalCents: bill.amountCents, leftAfterCents: left - amountCents };
  return { mode: "part", payCents: amountCents, totalCents: bill.amountCents, leftAfterCents: left - amountCents };
}
