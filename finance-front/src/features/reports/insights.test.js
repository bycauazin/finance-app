import { describe, expect, it } from "vitest";
import { byAccount, byCategory, commitmentsEnding, dailySpending, punctuality, runningBalance, spendingLines, upcomingBills } from "./insights";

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
      ["Outros gastos no Nubank", 5000, "card-lump"],
    ]);
  });

  it("keeps a frozen invoice whole when the breakdown is bigger than it", () => {
    const invoice = line({ name: "Inter", amountCents: 1000, invoice: { installments: [], installmentsCents: 1500, subscriptions: [], subscriptionsCents: 0 } });
    expect(spendingLines([invoice])).toMatchObject([{ name: "Inter", amountCents: 1000 }]);
  });
});

describe("byCategory", () => {
  it("sums by icon theme with the share of the total", () => {
    const rows = byCategory(spendingLines([line({ icon: "house", amountCents: 3000 }), line({ icon: "wifi", amountCents: 1000 }), line({ icon: "utensils", amountCents: 4000 })]));
    expect(rows.map((r) => [r.key, r.cents, r.share])).toEqual([
      ["home", 4000, 0.5],
      ["food", 4000, 0.5],
    ]);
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
    expect(punctuality(items)).toEqual({ total: 3, onTime: 1, late: 1, unpaid: 1 });
  });
});

describe("dailySpending / upcomingBills", () => {
  it("puts paid one-off spending on its day", () => {
    const days = dailySpending([line({ paidAt: "2026-11-03", amountCents: 100 }), line({ paidAt: "2026-11-03", amountCents: 50 }), line({ source: "RECURRING", paidAt: "2026-11-03" })], "2026-11");
    expect(days).toHaveLength(30);
    expect(days[2]).toBe(150);
  });

  it("lists open bills soonest first, undated last", () => {
    const list = upcomingBills([line({ status: "PENDING", name: "b", dueDate: "2026-11-20" }), line({ status: "PENDING", name: "c" })], [line({ status: "PENDING", name: "a", dueDate: "2026-10-30" })]);
    expect(list.map((i) => i.name)).toEqual(["a", "b", "c"]);
  });
});

describe("commitmentsEnding / runningBalance", () => {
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

  it("accumulates the planned balance", () => {
    expect(runningBalance([{ summary: { balanceCents: 100 } }, { summary: { balanceCents: -30 } }])).toEqual([100, 70]);
  });
});
