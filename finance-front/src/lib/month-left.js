import { shownAmount } from "./amounts";

/** Money still to come in the month: salary not received yet + one-off income planned ahead ("a receber"). */
export function toReceive(summary) {
  const extras = summary.extras ?? {};
  return Math.max(0, summary.salary.plannedCents - summary.salary.receivedCents) + Math.max(0, (extras.plannedCents ?? extras.receivedCents ?? 0) - (extras.receivedCents ?? 0));
}

/**
 * What is left in the month still running, from the accounts: everyday
 * accounts today + salary and extras still to come − bills still to pay (this month and
 * the ones left open from earlier months). Reserve, investments and benefit
 * money stay out. Shared by Início and Relatórios › Agora so both show the
 * same number.
 * @param {{ accounts: object[], summary: object, carryOver?: object[] }} input
 */
export function monthLeft({ accounts = [], summary, carryOver = [] }) {
  const availableCents = accounts.filter((a) => a.isActive && a.group === "available").reduce((t, a) => t + a.currentBalanceCents, 0);
  const toReceiveCents = toReceive(summary);
  const carryCents = carryOver.filter((i) => i.kind === "EXPENSE" && i.status === "PENDING").reduce((t, i) => t + shownAmount(i), 0);
  const toPayCents = summary.expenses.remainingCents + carryCents;
  return { availableCents, toReceiveCents, toPayCents, leftCents: availableCents + toReceiveCents - toPayCents };
}
