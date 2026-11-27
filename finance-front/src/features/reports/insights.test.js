import { describe, expect, it } from "vitest";
import { byAccount, byCategory, cardOneOffLines,sortCommitments, cardInvoices, commitmentsEnding, dailySpending, monthSubscriptions, punctuality, repeatedByCategory, spendingLines, upcomingBills } from "./insights";

const line = (over) => ({ kind: "EXPENSE", source: "ONE_OFF", status: "PAID", name: "x", icon: "tag", color: "#000", amountCents: 1000, dueDate: null, paidAt: null, accountId: null, ...over });

describe("spendingLines", () => {
  it("opens a card invoice into installments, subscriptions and the rest", () => {
    const invoice = line({
      source: "CARD_INVOICE",
      name: "Nubank",
      icon: "credit-card",
      amountCents: 10_000,
      invoice: {
        installments: [{ description: "Tênis", icon: "shirt", color: "#c00", number: 2, count: 5, amountCents: 3000 }],
        installmentsCents: 3000,
        subscriptions: [{ name: "Spotify", icon: "music", color: "#0c0", amountCents: 2000 }],
        subscriptionsCents: 2000,
      },
    });
    const lines = spendingLines([invoice, line({ kind: "SALARY" }), line({ status: "SKIPPED" })]);
    expect(lines.map((l) => [l.name, l.amountCents, l.group.key])).toEqual([
      ["Tênis (2/5)", 3000, "shopping"],
      ["Spotify", 2000, "fun"],
      ["Avulsos no Nubank", 5000, "card-lump"],
    ]);
  });

  it("keeps a frozen invoice whole when the breakdown is bigger than it", () => {
    const invoice = line({ name: "Inter", amountCents: 1000, invoice: { installments: [], installmentsCents: 1500, subscriptions: [], subscriptionsCents: 0 } });
    expect(spendingLines([invoice])).toMatchObject([{ name: "Inter", amountCents: 1000 }]);
  });
});

describe("categories in the reports", () => {
  const categories = [
    { id: "food", name: "Alimentação", icon: "utensils", color: "#e0843c", parentId: null },
    { id: "market", name: "Mercado", icon: "shopping-cart", color: "#6cae5a", parentId: "food" },
    { id: "snacks", name: "Lanches e delivery", icon: "utensils", color: "#e0843c", parentId: "food" },
    { id: "subs", name: "Assinaturas", icon: "repeat", color: "#4fa3a3", parentId: null },
    { id: "debts", name: "Dívidas e empréstimos", icon: "hand-coins", color: "#8b6fd1", parentId: null },
  ];

  it("sums by group with subcategories; no category and card lump apart", () => {
    const lines = spendingLines([
      line({ categoryId: "market", amountCents: 3000 }),
      line({ categoryId: "snacks", amountCents: 1000 }),
      line({ categoryId: "food", amountCents: 1000 }),
      line({ amountCents: 2000 }),
      line({ source: "CARD_INVOICE", name: "Nubank", amountCents: 3000, invoice: { installments: [], installmentsCents: 0, subscriptions: [], subscriptionsCents: 0 } }),
    ]);
    const rows = byCategory(lines, categories);
    expect(rows.map((r) => [r.label, r.cents, r.count])).toEqual([
      ["Alimentação", 5000, 3],
      ["Avulsos no cartão", 3000, 1],
      ["Sem categoria", 2000, 1],
    ]);
    expect(rows[0].children.map((c) => [c.label, c.cents])).toEqual([
      ["Mercado", 3000],
      ["Lanches e delivery", 1000],
    ]);
    expect(rows[0].share).toBe(0.5);
  });

  it("finds what repeats in the month by category, leaving debts and single purchases out", () => {
    const lines = spendingLines([
      line({ name: "Pastel", categoryId: "snacks", amountCents: 1600, paidAt: "2026-11-09" }),
      line({ name: "iFood", categoryId: "snacks", amountCents: 3400, paidAt: "2026-11-02" }),
      line({ name: "Pastel", categoryId: "snacks", amountCents: 1600, paidAt: "2026-11-05" }),
      line({ name: "Mercado", categoryId: "market", amountCents: 28_000 }),
      line({ name: "Pago a Pai", categoryId: "debts", amountCents: 1000 }),
      line({ name: "Pago a Pai", categoryId: "debts", amountCents: 1000 }),
    ]);
    const rows = repeatedByCategory(lines, categories);
    expect(rows.map((r) => [r.label, r.count, r.cents])).toEqual([["Lanches e delivery", 3, 6600]]);
    expect(rows[0].lines.map((l) => l.name)).toEqual(["iFood", "Pastel", "Pastel"]);
  });

  it("counts card purchases in 1x in the month they were made, next to Pix", () => {
    const cards = [{
      name: "Nubank",
      purchases: [
        { description: "Lanche", icon: "utensils", color: "#e0843c", categoryId: "snacks", totalCents: 7000, installmentCount: 1, purchaseDate: "2026-11-20" },
        { description: "Tênis", icon: "shirt", color: "#c00", categoryId: "snacks", totalCents: 30_000, installmentCount: 3, purchaseDate: "2026-11-21" },
        { description: "Lanche antigo", icon: "utensils", color: "#e0843c", categoryId: "snacks", totalCents: 2000, installmentCount: 1, purchaseDate: "2026-10-30" },
      ],
    }];
    const lines = [...spendingLines([line({ name: "Pastel", categoryId: "snacks", amountCents: 1600, paidAt: "2026-11-09" })]), ...cardOneOffLines(cards, "2026-11")];
    const rows = repeatedByCategory(lines, categories);
    expect(rows.map((r) => [r.label, r.count, r.cents])).toEqual([["Lanches e delivery", 2, 8600]]);
    expect(rows[0].lines.map((l) => [l.name, l.card ?? null])).toEqual([["Pastel", null], ["Lanche", "Nubank"]]);
  });

  it("lists subscriptions (card + fixed bills in Assinaturas) and splits card invoices", () => {
    const items = [
      line({
        id: "inv",
        source: "CARD_INVOICE",
        name: "Nubank",
        amountCents: 10_000,
        invoice: { installments: [{ description: "Tênis", number: 1, count: 2, amountCents: 3000 }], installmentsCents: 3000, subscriptions: [{ recurringItemId: "s", name: "Spotify", amountCents: 2190 }], subscriptionsCents: 2190 },
      }),
      line({ id: "net", source: "RECURRING", name: "Netflix", categoryId: "subs", amountCents: 4490 }),
    ];
    const { list, monthlyCents } = monthSubscriptions(items, categories);
    expect(list.map((s) => s.name)).toEqual(["Netflix", "Spotify"]);
    expect(monthlyCents).toBe(6680);
    expect(cardInvoices(items)).toEqual([expect.objectContaining({ name: "Nubank", totalCents: 10_000, installmentsCents: 3000, subscriptionsCents: 2190, lumpCents: 4810 })]);
  });
});

describe("byAccount / punctuality", () => {
  it("groups paid bills by account and counts late payments", () => {
    const items = [
      line({ accountId: "a", amountCents: 500, dueDate: "2026-11-10", paidAt: "2026-11-09" }),
      line({ accountId: "a", amountCents: 700, dueDate: "2026-11-10", paidAt: "2026-11-12" }),
      line({ amountCents: 200 }),
      line({ status: "PENDING", dueDate: "2026-11-20" }),
    ];
    expect(byAccount(items, [{ id: "a", name: "Nubank" }]).map((r) => [r.name, r.cents, r.count])).toEqual([
      ["Nubank", 1200, 2],
      ["Sem conta", 200, 1],
    ]);
    expect(punctuality(items)).toEqual({ total: 3, onTime: 1, late: 1, unpaid: 1, notDue: 0 });
    // While the month runs, a bill not due yet is not "em aberto".
    expect(punctuality(items, "2026-11-16")).toEqual({ total: 3, onTime: 1, late: 1, unpaid: 0, notDue: 1 });
  });
});

describe("dailySpending / upcomingBills", () => {
  it("puts paid one-off spending on its day", () => {
    const days = dailySpending([line({ paidAt: "2026-11-03", amountCents: 100 }), line({ paidAt: "2026-11-03", amountCents: 50 }), line({ source: "RECURRING", paidAt: "2026-11-03" })], "2026-11");
    expect(days).toHaveLength(30);
    expect(days[2]).toEqual({ account: 150, card: 0 });
  });

  it("adds card purchases paid in one go on the purchase day, not installments", () => {
    const cards = [
      {
        purchases: [
          { installmentCount: 1, purchaseDate: "2026-11-05", totalCents: 4000 },
          { installmentCount: 3, purchaseDate: "2026-11-05", totalCents: 9000 },
          { installmentCount: 1, purchaseDate: "2026-10-30", totalCents: 1000 },
        ],
      },
    ];
    const days = dailySpending([], "2026-11", cards);
    expect(days[4]).toEqual({ account: 0, card: 4000 });
    expect(days.reduce((t, d) => t + d.card, 0)).toBe(4000);
  });

  it("lists open bills soonest first, undated last", () => {
    const list = upcomingBills([line({ status: "PENDING", name: "b", dueDate: "2026-11-20" }), line({ status: "PENDING", name: "c" })], [line({ status: "PENDING", name: "a", dueDate: "2026-10-30" })]);
    expect(list.map((i) => i.name)).toEqual(["a", "b", "c"]);
  });
});

describe("commitmentsEnding", () => {
  it("lists what is still running, ending first", () => {
    const cards = [
      {
        name: "Nubank",
        purchases: [
          { id: "1", description: "Notebook", lastMonth: "2027-05", installments: [{ month: "2026-12", amountCents: 500, status: "PENDING" }, { month: "2027-05", amountCents: 500, status: "PENDING" }] },
          { id: "2", description: "Antigo", lastMonth: "2026-10", installments: [{ month: "2026-10", amountCents: 100, status: "PAID" }] },
        ],
      },
    ];
    const loans = [{ id: "l", name: "FGTS", lastMonth: "2027-01", installments: [{ month: "2027-01", amountCents: 900, status: "PENDING" }] }];
    expect(commitmentsEnding(cards, loans, "2026-11").map((r) => [r.name, r.leftCount, r.leftCents])).toEqual([
      ["FGTS", 1, 900],
      ["Notebook", 2, 1000],
    ]);
  });
});

describe("report additions", () => {
  it("keeps the lines of each category group, biggest first, with the subcategory name", () => {
    const categories = [
      { id: "food", name: "Alimentação", parentId: null },
      { id: "market", name: "Mercado", parentId: "food" },
    ];
    const rows = byCategory(
      spendingLines([line({ name: "Pão", categoryId: "food", amountCents: 500 }), line({ name: "Feira", categoryId: "market", amountCents: 4000 })]),
      categories,
    );
    expect(rows[0].lines.map((l) => [l.name, l.subLabel])).toEqual([
      ["Feira", "Mercado"],
      ["Pão", null],
    ]);
  });

  it("sorts commitments by what is left, both ways, or by the end month", () => {
    const rows = [
      { key: "a", leftCents: 100, monthlyCents: 100, lastMonth: "2027-03" },
      { key: "b", leftCents: 900, monthlyCents: 300, lastMonth: "2027-01" },
      { key: "c", leftCents: 400, monthlyCents: 200, lastMonth: "2026-12" },
    ];
    expect(sortCommitments(rows, "big").map((r) => r.key)).toEqual(["b", "c", "a"]);
    expect(sortCommitments(rows, "small").map((r) => r.key)).toEqual(["a", "c", "b"]);
    expect(sortCommitments(rows, "ending").map((r) => r.key)).toEqual(["c", "b", "a"]);
  });
});

describe("month so far", () => {
  it("keeps only what happened until today and sums it like the API", async () => {
    const { itemsUntil, summarizeItems } = await import("./insights");
    const items = [
      line({ kind: "SALARY", source: "RECURRING", status: "PAID", amountCents: 300000, dueDate: "2026-11-05", paidAt: "2026-11-05" }),
      line({ amountCents: 1000, paidAt: "2026-11-10" }),
      line({ source: "RECURRING", status: "PENDING", amountCents: 5000, dueDate: "2026-11-15" }),
      line({ source: "RECURRING", status: "PENDING", amountCents: 9000, dueDate: "2026-11-25" }),
      line({ status: "SKIPPED", amountCents: 700, dueDate: "2026-11-02" }),
      line({ kind: "EXTRA_INCOME", status: "PENDING", amountCents: 2000, dueDate: "2026-11-12" }),
    ];
    const soFar = itemsUntil(items, "2026-11-17");
    expect(soFar).toHaveLength(4);
    const s = summarizeItems(soFar, "2026-11-17");
    expect(s.expenses.plannedCents).toBe(6000);
    expect(s.expenses.bySource.recurring).toBe(5000);
    expect(s.incomeCents).toBe(300000);
    expect(s.balanceCents).toBe(294000);
    expect(s.overdueCount).toBe(1);
  });
});

describe("combineSummaries", () => {
  it("adds months into one period", async () => {
    const { combineSummaries, summarizeItems } = await import("./insights");
    const a = summarizeItems([line({ kind: "SALARY", amountCents: 1000 }), line({ amountCents: 300 })], "2026-11-30");
    const b = summarizeItems([line({ kind: "SALARY", amountCents: 2000 }), line({ source: "RECURRING", amountCents: 500 })], "2026-11-30");
    const c = combineSummaries([a, b]);
    expect(c.incomeCents).toBe(3000);
    expect(c.expenses.plannedCents).toBe(800);
    expect(c.expenses.bySource).toEqual({ recurring: 500, cards: 0, loans: 0, oneOff: 300 });
    expect(c.balanceCents).toBe(2200);
  });
});
