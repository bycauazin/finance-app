import { shiftMonth } from "./months";

/**
 * Preview helpers for the purchase form. The backend is the source of truth
 * (same rules in finance-back/src/utils/cardUtils.js); these only show the
 * user, while typing, which invoice the purchase will land in.
 */

const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Invoice month ("YYYY-MM", the month it is due) of a purchase. */
export function invoiceMonthFor(purchaseDate, closingDay, dueDay) {
  const [year, month, day] = purchaseDate.split("-").map(Number);
  const ym = purchaseDate.slice(0, 7);
  const closesOn = Math.min(closingDay, daysIn(year, month));
  const closingMonth = day >= closesOn ? shiftMonth(ym, 1) : ym;
  return dueDay > closingDay ? closingMonth : shiftMonth(closingMonth, 1);
}

/** Splits a total in `count` installments; like the card issuers, leftover cents all go to the first one. */
export function splitInstallments(totalCents, count) {
  if (!count || count < 1 || totalCents < count) return [];
  const base = Math.floor(totalCents / count);
  const rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i === 0 ? rest : 0));
}
