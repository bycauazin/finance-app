import { ICON_GROUPS } from "@/lib/icons";

/**
 * Pure measurements for the report windows, from the lines of a month
 * (GET /months/:ym) and from cards, loans and accounts. No advice — only
 * what happened and what is already scheduled.
 */

/** Bills by origin. Colors validated for CVD separation (light + dark). */
export const SERIES = [
  { key: "recurring", label: "Contas fixas", color: "var(--s1)" },
  { key: "cards", label: "Cartões", color: "var(--s2)" },
  { key: "loans", label: "Empréstimos", color: "var(--s3)" },
  { key: "oneOff", label: "Avulsos", color: "var(--s4)" },
];
export const SERIES_VARS = "[--s1:#2a78d6] [--s2:#eb6834] [--s3:#1baf7a] [--s4:#eda100] dark:[--s1:#3987e5] dark:[--s2:#d95926] dark:[--s3:#199e70] dark:[--s4:#c98500]";

const OTHER_GROUP =ICON_GROUPS[ICON_GROUPS.length - 1];
/** Card spending typed as a lump sum ("other spending" of the invoice). */
export const CARD_LUMP = { key: "card-lump", label: "Cartão sem detalhe", color: "#8a93a6" };

export function groupOfIcon(icon) {
  return ICON_GROUPS.find((g) => g.icons.includes(icon)) ?? OTHER_GROUP;
}

const expensesOf = (items) => (items ?? []).filter((i) => i.kind === "EXPENSE" && i.status !== "SKIPPED");

/**
 * The month's spending as single lines: card invoices are opened into their
 * installments, subscriptions and the rest typed by hand.
 * @returns {{ name: string, icon: string, color: string, amountCents: number, group: { key: string, label: string, color: string } }[]}
 */
export function spendingLines(items) {
  const lines = [];
  for (const item of expensesOf(items)) {
    const inv = item.invoice;
    if (!inv) {
      lines.push({ name: item.name, icon: item.icon, color: item.color, amountCents: item.amountCents, group: groupOfIcon(item.icon) });
      continue;
    }
    const known = inv.installmentsCents + inv.subscriptionsCents;
    // A paid invoice is frozen and may differ from today's breakdown: keep it whole then.
    if (known > item.amountCents) {
      lines.push({ name: item.name, icon: item.icon, color: item.color, amountCents: item.amountCents, group: CARD_LUMP });
      continue;
    }
    for (const p of inv.installments) {
      const which = p.toNumber && p.toNumber !== p.number ? `${p.number}–${p.toNumber}` : p.number;
      lines.push({ name: `${p.description} (${which}/${p.count})`, icon: p.icon, color: p.color, amountCents: p.amountCents, group: groupOfIcon(p.icon) });
    }
    for (const s of inv.subscriptions) lines.push({ name: s.name, icon: s.icon, color: s.color, amountCents: s.amountCents, group: groupOfIcon(s.icon) });
    const rest = item.amountCents - known;
    if (rest > 0) lines.push({ name: `Outros gastos no ${item.name}`, icon: item.icon, color: item.color, amountCents: rest, group: CARD_LUMP });
  }
  return lines.filter((l) => l.amountCents > 0);
}

/** Spending per icon theme (Casa e contas, Comida, Lazer…), largest first, with its share. */
export function byCategory(lines) {
  const total = lines.reduce((t, l) => t + l.amountCents, 0);
  const map = new Map();
  for (const l of lines) {
    const row = map.get(l.group.key) ?? { ...l.group, cents: 0, count: 0 };
    row.cents += l.amountCents;
    row.count += 1;
    map.set(l.group.key, row);
  }
  return [...map.values()].map((r) => ({ ...r, share: total ? r.cents / total : 0 })).sort((a, b) => b.cents - a.cents);
}

export function topLines(lines, n = 5) {
  return [...lines].sort((a, b) => b.amountCents - a.amountCents).slice(0, n);
}

/** Paid bills per account the money left from (null = paid without an account). */
export function byAccount(items, accounts = []) {
  const names = new Map(accounts.map((a) => [a.id, a]));
  const map = new Map();
  for (const i of expensesOf(items).filter((x) => x.status === "PAID")) {
    const key = i.accountId ?? "none";
    const acc = names.get(i.accountId);
    const row = map.get(key) ?? { key, name: acc?.name ?? "Sem conta", icon: acc?.icon ?? "circle-ellipsis", color: acc?.color ?? OTHER_GROUP.color, cents: 0, count: 0 };
    row.cents += i.amountCents;
    row.count += 1;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}

/** Bills paid by the due date, paid late and left unpaid. */
export function punctuality(items) {
  const bills = expensesOf(items).filter((i) => i.dueDate);
  const paid = bills.filter((i) => i.status === "PAID");
  const late = paid.filter((i) => i.paidAt && i.paidAt > i.dueDate);
  return { total: bills.length, onTime: paid.length - late.length, late: late.length, unpaid: bills.length - paid.length };
}

/**
 * Day-to-day spending (one-off lines already paid) per day of the month `ym`.
 * @returns {number[]} cents per day, index 0 = day 1
 */
export function dailySpending(items, ym) {
  const [y, m] = ym.split("-").map(Number);
  const days = Array(new Date(y, m, 0).getDate()).fill(0);
  for (const i of expensesOf(items)) {
    if (i.source !== "ONE_OFF" || i.status !== "PAID") continue;
    const date = i.paidAt ?? i.dueDate;
    if (!date || date.slice(0, 7) !== ym) continue;
    days[Number(date.slice(8, 10)) - 1] += i.amountCents;
  }
  return days;
}

/** Bills still open (this month + left from earlier months), soonest first. */
export function upcomingBills(items, carryOver = [], n = 5) {
  const open = [...expensesOf(carryOver), ...expensesOf(items)].filter((i) => i.status === "PENDING");
  return open
    .sort((a, b) => {
      if (a.dueDate === b.dueDate) return b.amountCents - a.amountCents;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    })
    .slice(0, n);
}

/** What came in and went out so far this month (only lines already marked). */
export function cashSoFar(summary) {
  const inCents = summary.salary.receivedCents + summary.extras.receivedCents + summary.loansReceived.receivedCents;
  return { inCents, outCents: summary.expenses.paidCents, netCents: inCents - summary.expenses.paidCents };
}

/**
 * Card installments and loans still running after `fromMonth`, ending first
 * on top: how much per month and when it stops.
 */
export function commitmentsEnding(cards = [], loans = [], fromMonth) {
  const rows = [];
  for (const card of cards) {
    for (const p of card.purchases ?? []) {
      const left = (p.installments ?? []).filter((i) => i.month >= fromMonth && i.status === "PENDING");
      if (!left.length) continue;
      rows.push({
        key: `p-${p.id}`,
        name: p.description,
        where: card.name,
        icon: p.icon,
        color: p.color,
        monthlyCents: left[0].amountCents,
        leftCount: left.length,
        leftCents: left.reduce((t, i) => t + i.amountCents, 0),
        lastMonth: p.lastMonth,
      });
    }
  }
  for (const loan of loans) {
    const left = (loan.installments ?? []).filter((i) => i.month >= fromMonth && i.status === "PENDING");
    if (!left.length) continue;
    rows.push({
      key: `l-${loan.id}`,
      name: loan.name,
      where: "Empréstimo",
      icon: loan.icon,
      color: loan.color,
      monthlyCents: left[0].amountCents,
      leftCount: left.length,
      leftCents: left.reduce((t, i) => t + i.amountCents, 0),
      lastMonth: loan.lastMonth,
    });
  }
  return rows.sort((a, b) => (a.lastMonth === b.lastMonth ? b.monthlyCents - a.monthlyCents : a.lastMonth < b.lastMonth ? -1 : 1));
}

/** Subscriptions charged on cards, still running. */
export function cardSubscriptions(cards = []) {
  const list = cards.flatMap((c) => (c.isActive === false ? [] : (c.subscriptions ?? []).map((s) => ({ ...s, cardName: c.name }))));
  const monthlyCents = list.reduce((t, s) => t + s.amountCents, 0);
  return { list: list.sort((a, b) => b.amountCents - a.amountCents), monthlyCents };
}

/** Running sum of the planned balance month after month. */
export function runningBalance(rows) {
  let total = 0;
  return rows.map((r) => (total += r.summary.balanceCents));
}
