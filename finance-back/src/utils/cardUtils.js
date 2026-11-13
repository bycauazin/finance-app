/**
 * Credit-card rules (pure functions).
 *
 * Invoice month = the month the invoice is DUE. A purchase made before the
 * closing day goes to the invoice that closes this month; on/after the
 * closing day, to the next one. When the due day is before the closing day
 * (closes 28, due 5), the invoice is due the month after it closes.
 */
import { addMonthsToYearMonth, daysInMonth, monthsBetween, parseCivilDate } from "./dateUtils.js";
import { splitInstallments } from "./moneyUtils.js";

/**
 * @param {string} purchaseDate "YYYY-MM-DD"
 * @param {number} closingDay 1–31 (clamped to short months)
 * @param {number} dueDay 1–31
 * @returns {string} "YYYY-MM" of the invoice that charges the first installment
 */
export function invoiceMonthFor(purchaseDate, closingDay, dueDay) {
  const { year, month, day } = parseCivilDate(purchaseDate);
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  const closesOn = Math.min(closingDay, daysInMonth(year, month));
  const closingMonth = day >= closesOn ? addMonthsToYearMonth(ym, 1) : ym;
  return dueDay > closingDay ? closingMonth : addMonthsToYearMonth(closingMonth, 1);
}

/**
 * Installment of a purchase charged in invoice month `ym`, or null.
 * @param {{ totalCents: number, installmentCount: number, firstMonth: string }} purchase firstMonth "YYYY-MM"
 * @param {string} ym
 * @returns {{ number: number, amountCents: number } | null}
 */
export function installmentIn(purchase, ym) {
  const index = monthsBetween(purchase.firstMonth, ym);
  if (index < 0 || index >= purchase.installmentCount) return null;
  return { number: index + 1, amountCents: splitInstallments(purchase.totalCents, purchase.installmentCount)[index] };
}

/**
 * Prepayments always take the last open installments, so the prepaid ones are
 * a tail: every number from the returned one on. `installmentCount + 1` = none.
 * Works for card purchases and loans ({ installmentCount, prepayments: [{ fromNumber }] }).
 */
export function prepaidFrom(source) {
  return (source.prepayments ?? []).reduce((min, p) => Math.min(min, p.fromNumber), source.installmentCount + 1);
}

/** All installments of a purchase: [{ number, month, amountCents }]. */
export function installmentSchedule(purchase) {
  return splitInstallments(purchase.totalCents, purchase.installmentCount).map((amountCents, index) => ({
    number: index + 1,
    month: addMonthsToYearMonth(purchase.firstMonth, index),
    amountCents,
  }));
}

/** Invoice month of the last installment. */
export function lastInstallmentMonth(purchase) {
  return addMonthsToYearMonth(purchase.firstMonth, purchase.installmentCount - 1);
}
