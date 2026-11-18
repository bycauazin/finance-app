/**
 * Month summary:
 *   balance = everything that came in (salary + extras + loans received) − bills
 *   result  = salary − bills only (does the salary alone cover the month?)
 * Extras and loans count only once received (never forecast).
 * Pure function: easy to test and reuse in reports.
 *
 * @param {{ kind: string, status: string, amountCents: number, dueDate: string | null }[]} items
 * @param {string} today civil date, used for "overdue"/"due soon"
 */
export function summarizeMonth(items, today) {
  const active = items.filter((i) => i.status !== "SKIPPED");
  const sum = (list) => list.reduce((total, i) => total + i.amountCents, 0);

  const salaries = active.filter((i) => i.kind === "SALARY");
  const expenses = active.filter((i) => i.kind === "EXPENSE");
  const extras = active.filter((i) => i.kind === "EXTRA_INCOME" && i.status === "PAID");
  const loansIn = active.filter((i) => i.kind === "LOAN_RECEIVED" && i.status === "PAID");

  const pendingExpenses = expenses.filter((i) => i.status === "PENDING");
  const soonLimit = addDaysIso(today, 3);

  const salaryPlanned = sum(salaries);
  const expensesPlanned = sum(expenses);
  const expensesPaid = sum(expenses.filter((i) => i.status === "PAID"));
  // Card invoices paid ahead in parts: that money already left, it is not "to pay" anymore.
  const advanced = pendingExpenses.reduce((total, i) => total + (i.advancedCents ?? 0), 0);

  return {
    salary: {
      plannedCents: salaryPlanned,
      receivedCents: sum(salaries.filter((i) => i.status === "PAID")),
    },
    expenses: {
      plannedCents: expensesPlanned,
      paidCents: expensesPaid,
      remainingCents: expensesPlanned - expensesPaid - advanced,
      /** Paid ahead on invoices still open. */
      advancedCents: advanced,
      count: expenses.length,
      /** Planned bills split by origin: fixed bills, cards, loans, one-offs. */
      bySource: {
        recurring: sum(expenses.filter((i) => i.source === "RECURRING")),
        cards: sum(expenses.filter((i) => i.source === "CARD_INVOICE")),
        loans: sum(expenses.filter((i) => i.source === "LOAN")),
        oneOff: sum(expenses.filter((i) => i.source === "ONE_OFF")),
      },
      paidCount: expenses.length - pendingExpenses.length,
    },
    extras: { receivedCents: sum(extras) },
    /** Loans / FGTS advances received: cash in, never part of the result. */
    loansReceived: { receivedCents: sum(loansIn) },
    /** Salary minus the month's bills (negative = salary alone does not cover them). */
    resultCents: salaryPlanned - expensesPlanned,
    /** Everything that came in this month (salary + extras + loans received). */
    incomeCents: salaryPlanned + sum(extras) + sum(loansIn),
    /** What is left after the month's bills, counting everything that came in. */
    balanceCents: salaryPlanned + sum(extras) + sum(loansIn) - expensesPlanned,
    overdueCount: pendingExpenses.filter((i) => i.dueDate && i.dueDate < today).length,
    dueSoonCount: pendingExpenses.filter((i) => i.dueDate && i.dueDate >= today && i.dueDate <= soonLimit).length,
  };
}

function addDaysIso(civilDate, days) {
  const d = new Date(`${civilDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
