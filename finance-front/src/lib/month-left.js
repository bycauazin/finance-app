import { shownAmount } from "./amounts";

/**
 * What is left in the month still running, from the accounts: everyday
 * accounts today + salary still to come − bills still to pay (this month and
 * the ones left open from earlier months). Reserve, investments and benefit
 * money stay out. Shared by Início and Relatórios › Agora so both show the
 * same number.
 * @param {{ accounts: object[], summary: object, carryOver?: object[] }} input
 */
export function monthLeft({ accounts = [], summary, carryOver = [] }) {
  const availableCents = accounts.filter((a) => a.isActive && a.group === "available").reduce((t, a) => t + a.currentBalanceCents, 0);
  const toReceiveCents = Math.max(0, summary.salary.plannedCents - summary.salary.receivedCents);
  const carryCents = carryOver.filter((i) => i.kind === "EXPENSE" && i.status === "PENDING").reduce((t, i) => t + shownAmount(i), 0);
  const toPayCents = summary.expenses.remainingCents + carryCents;
  return { availableCents, toReceiveCents, toPayCents, leftCents: availableCents + toReceiveCents - toPayCents };
}
