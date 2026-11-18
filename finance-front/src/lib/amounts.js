/**
 * The value a month line shows and counts, in ONE place, so no screen adds it
 * up differently: an open card invoice paid ahead in parts counts only what
 * is left (total − advances); every other line counts its amount.
 */
export function shownAmount(item) {
  if (item.status === "PENDING" && item.advancedCents > 0) return Math.max(0, item.amountCents - item.advancedCents);
  return item.amountCents;
}

/**
 * Bills of a month as the screens show them: the planned bills minus what
 * was already paid ahead on its open invoices (that money left before).
 */
export function monthBills(summary) {
  return summary.expenses.plannedCents - (summary.expenses.advancedCents ?? 0);
}

/** What is left in a month (sobra, negative = falta), with the same rule. */
export function monthLeftover(summary) {
  return summary.balanceCents + (summary.expenses.advancedCents ?? 0);
}

/** Sum of what the lines show (skipped lines count nothing). */
export function sumShown(items) {
  return items.filter((i) => i.status !== "SKIPPED").reduce((t, i) => t + shownAmount(i), 0);
}
