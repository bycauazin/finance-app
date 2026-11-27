import { ICON_GROUPS } from "@/lib/icons";
import { shownAmount } from "@/lib/amounts";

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
  { key: "oneOff", label: "Saídas avulsas", color: "var(--s4)" },
];
// No green here: green means money coming in across the app.
export const SERIES_VARS = "[--s1:#2a78d6] [--s2:#eb6834] [--s3:#8b6fd1] [--s4:#eda100] dark:[--s1:#3987e5] dark:[--s2:#d95926] dark:[--s3:#9a80e0] dark:[--s4:#c98500]";

const OTHER_GROUP =ICON_GROUPS[ICON_GROUPS.length - 1];
/** Card spending typed as a lump sum ("other spending" of the invoice). */
export const CARD_LUMP = { key: "card-lump", label: "Avulsos no cartão", color: "#8a93a6" };

export function groupOfIcon(icon) {
  return ICON_GROUPS.find((g) => g.icons.includes(icon)) ?? OTHER_GROUP;
}

const expensesOf = (items) => (items ?? []).filter((i) => i.kind === "EXPENSE" && i.status !== "SKIPPED");

/**
 * The month's spending as single lines: card invoices are opened into their
 * installments, subscriptions and the rest typed by hand.
 * `source`: ONE_OFF (Pix/débito/dinheiro), RECURRING, LOAN or CARD.
 * @returns {{ name: string, icon: string, color: string, amountCents: number, categoryId: string | null,
 *   source: string, date: string | null, card?: string, subscription?: boolean, group: object }[]}
 */
export function spendingLines(items) {
  const lines = [];
  for (const item of expensesOf(items)) {
    const inv = item.invoice;
    const date = item.paidAt ?? item.dueDate ?? null;
    if (!inv) {
      lines.push({ name: item.name, icon: item.icon, color: item.color, amountCents: item.amountCents, categoryId: item.categoryId ?? null, source: item.source, date, group: groupOfIcon(item.icon) });
      continue;
    }
    const card = item.name;
    const invoiceId = item.id;
    const known = inv.installmentsCents + inv.subscriptionsCents;
    // A paid invoice is frozen and may differ from today's breakdown: keep it whole then.
    if (known > item.amountCents) {
      lines.push({ name: item.name, icon: item.icon, color: item.color, amountCents: item.amountCents, categoryId: null, source: "CARD", card, invoiceId, date, group: CARD_LUMP });
      continue;
    }
    for (const p of inv.installments) {
      const which = p.toNumber && p.toNumber !== p.number ? `${p.number}–${p.toNumber}` : p.number;
      lines.push({
        name: `${p.description} (${which}/${p.count})`,
        icon: p.icon,
        color: p.color,
        amountCents: p.amountCents,
        categoryId: p.categoryId ?? null,
        source: "CARD",
        card,
        invoiceId,
        date,
        group: groupOfIcon(p.icon),
      });
    }
    for (const s of inv.subscriptions) {
      lines.push({ name: s.name, icon: s.icon, color: s.color, amountCents: s.amountCents, categoryId: s.categoryId ?? null, source: "CARD", card, invoiceId, date, subscription: true, group: groupOfIcon(s.icon) });
    }
    const rest = item.amountCents - known;
    if (rest > 0) lines.push({ name: `Avulsos no ${item.name}`, icon: item.icon, color: item.color, amountCents: rest, categoryId: null, source: "CARD", card, invoiceId, date, group: CARD_LUMP });
  }
  return lines.filter((l) => l.amountCents > 0);
}

const NONE = { key: "none", label: "Sem categoria", color: "#8a93a6", icon: "tag" };
const LUMP = { key: CARD_LUMP.key, label: CARD_LUMP.label, color: CARD_LUMP.color, icon: "credit-card" };
const sortDesc = (a, b) => b.cents - a.cents;

/** Category of a line resolved to { group, sub } (sub = subcategory, or null). */
function placeOf(line, byId) {
  const c = line.categoryId ? byId.get(line.categoryId) : null;
  if (!c) return { group: line.group?.key === CARD_LUMP.key ? LUMP : NONE, sub: null };
  const parent = c.parentId ? byId.get(c.parentId) : null;
  const root = parent ?? c;
  const group = { key: root.id, label: root.name, color: root.color, icon: root.icon };
  return { group, sub: parent ? { key: c.id, label: c.name, color: c.color, icon: c.icon } : null };
}

/**
 * Spending per category group (Alimentação, Transporte…) with its
 * subcategories (Mercado, Lanches e delivery…), largest first, with shares.
 * Lines without a category go to "Sem categoria"; card spending typed as a
 * lump to "Avulsos no cartão".
 * @param {object[]} lines from spendingLines
 * @param {object[]} categories flat list with parentId
 */
export function byCategory(lines, categories = []) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const total = lines.reduce((t, l) => t + l.amountCents, 0);
  const map = new Map();
  for (const l of lines) {
    const { group, sub } = placeOf(l, byId);
    const row = map.get(group.key) ?? { ...group, cents: 0, count: 0, subs: new Map(), lines: [] };
    row.cents += l.amountCents;
    row.count += 1;
    row.lines.push({ ...l, subLabel: sub?.label ?? null });
    if (sub) {
      const child = row.subs.get(sub.key) ?? { ...sub, cents: 0, count: 0 };
      child.cents += l.amountCents;
      child.count += 1;
      row.subs.set(sub.key, child);
    }
    map.set(group.key, row);
  }
  return [...map.values()]
    .map(({ subs, ...r }) => ({
      ...r,
      lines: r.lines.sort((a, b) => b.amountCents - a.amountCents),
      share: total ? r.cents / total : 0,
      children: [...subs.values()].map((c) => ({ ...c, share: r.cents ? c.cents / r.cents : 0 })).sort(sortDesc) }))
    .sort(sortDesc);
}

/** Leaf label of a line's category ("Lanches e delivery"), or the group's. */
function leafOf(line, byId) {
  const { group, sub } = placeOf(line, byId);
  return sub ?? group;
}

/**
 * Card purchases paid in one go (1x) made in month `ym`, as spending lines
 * dated on the purchase day: an "avulso" of this month even though the
 * invoice is paid in the next one. `cards` from GET /cards.
 */
export function cardOneOffLines(cards = [], ym) {
  return cards.flatMap((c) =>
    (c.purchases ?? [])
      .filter((p) => p.installmentCount === 1 && p.purchaseDate?.slice(0, 7) === ym && p.totalCents > 0)
      .map((p) => ({ name: p.description, icon: p.icon, color: p.color, amountCents: p.totalCents, categoryId: p.categoryId ?? null, source: "CARD", card: c.name, date: p.purchaseDate, cardOneOff: true, group: groupOfIcon(p.icon) })),
  );
}

/**
 * Purchases of a single go (Pix/débito/dinheiro, and card purchases in 1x
 * from cardOneOffLines) that happened more than once in the month, per
 * category (Lanches e delivery, Uber e 99…): how many times and how much in
 * total, with the purchases themselves. Debt payments stay out.
 * @returns {{ key: string, label: string, icon: string, color: string, cents: number, count: number, lines: object[] }[]}
 */
export function repeatedByCategory(lines, categories = [], minCount = 2) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const debts = categories.find((c) => c.name === "Dívidas e empréstimos")?.id;
  const map = new Map();
  for (const l of lines) {
    if ((l.source !== "ONE_OFF" && !l.cardOneOff) || (debts && l.categoryId === debts)) continue;
    const leaf = leafOf(l, byId);
    const row = map.get(leaf.key) ?? { ...leaf, cents: 0, count: 0, lines: [] };
    row.cents += l.amountCents;
    row.count += 1;
    row.lines.push(l);
    map.set(leaf.key, row);
  }
  return [...map.values()]
    .filter((r) => r.count >= minCount)
    .map((r) => ({ ...r, lines: r.lines.sort((a, b) => (a.date ?? "") < (b.date ?? "") ? -1 : 1) }))
    .sort(sortDesc);
}

/**
 * Subscriptions of the month: those charged on cards plus fixed bills in the
 * "Assinaturas" category (or a subcategory of it).
 */
export function monthSubscriptions(items, categories = []) {
  const subs = categories.filter((c) => c.name === "Assinaturas" || categories.find((p) => p.id === c.parentId)?.name === "Assinaturas").map((c) => c.id);
  const list = [];
  for (const item of expensesOf(items)) {
    for (const s of item.invoice?.subscriptions ?? []) list.push({ key: `${item.id}-${s.recurringItemId}`, name: s.name, icon: s.icon, color: s.color, amountCents: s.amountCents, where: item.name });
    if (!item.invoice && item.source === "RECURRING" && subs.includes(item.categoryId)) {
      list.push({ key: item.id, name: item.name, icon: item.icon, color: item.color, amountCents: item.amountCents, where: "conta fixa" });
    }
  }
  return { list: list.sort((a, b) => b.amountCents - a.amountCents), monthlyCents: list.reduce((t, s) => t + s.amountCents, 0) };
}

/** Each card invoice of the month split into installments, subscriptions and spending typed as a lump. */
export function cardInvoices(items) {
  return expensesOf(items)
    .filter((i) => i.source === "CARD_INVOICE" && i.amountCents > 0)
    .map((i) => {
      const inst = i.invoice?.installmentsCents ?? 0;
      const subs = i.invoice?.subscriptionsCents ?? 0;
      return { id: i.id, name: i.name, icon: i.icon, color: i.color, status: i.status, totalCents: i.amountCents, installmentsCents: inst, subscriptionsCents: subs, lumpCents: Math.max(0, i.amountCents - inst - subs) };
    })
    .sort((a, b) => b.totalCents - a.totalCents);
}

/** Change of each category group against another month: { [key]: deltaCents }. */
export function categoryChange(current, previous) {
  const before = new Map(previous.map((r) => [r.key, r.cents]));
  return Object.fromEntries(current.map((r) => [r.key, { deltaCents: r.cents - (before.get(r.key) ?? 0), previousCents: before.get(r.key) ?? 0 }]));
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
/**
 * Bills of the month by how they were paid. `unpaid` = open bills already past
 * their due date (by `todayIso`); `notDue` = open bills that are not due yet,
 * which only happens while the month is still running.
 */
export function punctuality(items, todayIso = "9999-12-31") {
  const bills = expensesOf(items).filter((i) => i.dueDate);
  const paid = bills.filter((i) => i.status === "PAID");
  const late = paid.filter((i) => i.paidAt && i.paidAt > i.dueDate);
  const notDue = bills.filter((i) => i.status !== "PAID" && i.dueDate >= todayIso).length;
  return { total: bills.length, onTime: paid.length - late.length, late: late.length, unpaid: bills.length - paid.length - notDue, notDue };
}

/**
 * Spending per day of month `ym`: `account` = paid one-off lines (Pix, débito,
 * dinheiro) on the day they were paid; `card` = card purchases paid in one go
 * (installmentCount 1) on the day they were made. `cards` from GET /cards.
 * @returns {{ account: number, card: number }[]}
 */
export function dailySpending(items, ym, cards = []) {
  const [y, m] = ym.split("-").map(Number);
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, () => ({ account: 0, card: 0 }));
  for (const i of expensesOf(items)) {
    if (i.source !== "ONE_OFF" || i.status !== "PAID") continue;
    const date = i.paidAt ?? i.dueDate;
    if (!date || date.slice(0, 7) !== ym) continue;
    days[Number(date.slice(8, 10)) - 1].account += i.amountCents;
  }
  for (const p of cards.flatMap((c) => c.purchases ?? [])) {
    if (p.installmentCount !== 1 || p.purchaseDate?.slice(0, 7) !== ym) continue;
    days[Number(p.purchaseDate.slice(8, 10)) - 1].card += p.totalCents;
  }
  return days;
}

/** Bills still open (this month + left from earlier months), soonest first. */
export function upcomingBills(items, carryOver = [], n = 5) {
  const open = [...expensesOf(carryOver), ...expensesOf(items)].filter((i) => i.status === "PENDING");
  return open
    .sort((a, b) => {
      if (a.dueDate === b.dueDate) return shownAmount(b) - shownAmount(a);
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    })
    .slice(0, n);
}

/** What came in and went out so far this month (only lines already marked). */
export function cashSoFar(summary) {
  const inCents = summary.salary.receivedCents + summary.extras.receivedCents + summary.loansReceived.receivedCents;
  const outCents = summary.expenses.outCents ?? summary.expenses.paidCents;
  return { inCents, outCents, netCents: inCents - outCents };
}

/**
 * Commitments in the order asked: "big" (most left to pay first), "small"
 * (least left first) or "ending" (the ones that end first).
 */
export function sortCommitments(rows, mode = "big") {
  const byLeft = (a, b) => b.leftCents - a.leftCents || b.monthlyCents - a.monthlyCents;
  if (mode === "big") return [...rows].sort(byLeft);
  if (mode === "small") return [...rows].sort((a, b) => -byLeft(a, b));
  return [...rows].sort((a, b) => (a.lastMonth === b.lastMonth ? b.monthlyCents - a.monthlyCents : a.lastMonth < b.lastMonth ? -1 : 1));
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

/**
 * The month so far: only what already happened by `todayIso` — paid lines, or
 * lines whose date (paid or due) is today or earlier. Same shape as the
 * summary of GET /months (back: utils/monthSummary.js), so the "Mês fechado"
 * blocks can show a running month while no month has closed yet.
 */
export function itemsUntil(items, todayIso) {
  return (items ?? []).filter((i) => {
    if (i.status === "SKIPPED") return false;
    if (i.status === "PAID") return (i.paidAt ?? i.dueDate ?? todayIso) <= todayIso;
    return Boolean(i.dueDate) && i.dueDate <= todayIso;
  });
}

export function summarizeItems(items, todayIso) {
  const sum = (list) => list.reduce((t, i) => t + i.amountCents, 0);
  const salaries = items.filter((i) => i.kind === "SALARY");
  const expenses = items.filter((i) => i.kind === "EXPENSE");
  const extras = items.filter((i) => i.kind === "EXTRA_INCOME" && i.status === "PAID");
  const loansIn = items.filter((i) => i.kind === "LOAN_RECEIVED" && i.status === "PAID");
  const pending = expenses.filter((i) => i.status === "PENDING");
  const salary = sum(salaries);
  const planned = sum(expenses);
  const paid = sum(expenses.filter((i) => i.status === "PAID"));
  const bySource = (s) => sum(expenses.filter((i) => i.source === s));
  const income = salary + sum(extras) + sum(loansIn);
  return {
    salary: { plannedCents: salary, receivedCents: sum(salaries.filter((i) => i.status === "PAID")) },
    expenses: {
      plannedCents: planned,
      paidCents: paid,
      remainingCents: planned - paid,
      count: expenses.length,
      bySource: { recurring: bySource("RECURRING"), cards: bySource("CARD_INVOICE"), loans: bySource("LOAN"), oneOff: bySource("ONE_OFF") },
      paidCount: expenses.length - pending.length,
    },
    extras: { receivedCents: sum(extras) },
    loansReceived: { receivedCents: sum(loansIn) },
    resultCents: salary - planned,
    incomeCents: income,
    balanceCents: income - planned,
    overdueCount: pending.filter((i) => i.dueDate < todayIso).length,
    dueSoonCount: 0,
  };
}

/**
 * Several months as one: totals of what came in and went out, so a period
 * (August + September, the last 3 months…) gets one set of numbers and one score.
 */
export function combineSummaries(summaries) {
  const total = (pick) => summaries.reduce((t, s) => t + pick(s), 0);
  const src = (k) => total((s) => s.expenses.bySource[k]);
  const salary = total((s) => s.salary.plannedCents);
  const extras = total((s) => s.extras.receivedCents);
  const loansIn = total((s) => s.loansReceived.receivedCents);
  const planned = total((s) => s.expenses.plannedCents);
  const paid = total((s) => s.expenses.paidCents);
  return {
    salary: { plannedCents: salary, receivedCents: total((s) => s.salary.receivedCents) },
    expenses: {
      plannedCents: planned,
      paidCents: paid,
      remainingCents: planned - paid,
      count: total((s) => s.expenses.count),
      bySource: { recurring: src("recurring"), cards: src("cards"), loans: src("loans"), oneOff: src("oneOff") },
      paidCount: total((s) => s.expenses.paidCount),
    },
    extras: { receivedCents: extras },
    loansReceived: { receivedCents: loansIn },
    resultCents: salary - planned,
    incomeCents: salary + extras + loansIn,
    balanceCents: salary + extras + loansIn - planned,
    overdueCount: total((s) => s.overdueCount),
    dueSoonCount: 0,
  };
}
