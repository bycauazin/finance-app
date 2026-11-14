/** How many rows a report list shows before "Ver todos". */
export const LIST_LIMIT = 5;

/** Height (px) estimate of a list of `n` rows of `rowH`, capped with its "Ver todos" button. */
export const listH = (n, rowH, limit = LIST_LIMIT) => Math.min(n, limit) * rowH + (n > limit ? 42 : 0);

const SOURCE_LABEL = { ONE_OFF: "Pix, débito ou dinheiro", RECURRING: "conta fixa", LOAN: "empréstimo" };

/** Where a spending line was paid: the card's name, "conta fixa", "Pix, débito ou dinheiro"… */
export function lineWhere(line) {
  return line.source === "CARD" ? line.card : (SOURCE_LABEL[line.source] ?? "");
}
