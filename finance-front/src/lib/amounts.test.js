import { describe, expect, it } from "vitest";
import { shownAmount, sumShown } from "./amounts";

const line = (over) => ({ status: "PENDING", amountCents: 10_000, advancedCents: 0, ...over });

describe("shownAmount / sumShown", () => {
  it("an open invoice paid ahead shows and counts only what is left", () => {
    expect(shownAmount(line({ amountCents: 126_104, advancedCents: 36_400 }))).toBe(89_704);
    // the group in the user's screenshot: 140,47 + 288,74 + 152,52 + Nubank (1.261,04 − 364,00) + 120,83
    const group = [line({ amountCents: 14_047 }), line({ amountCents: 28_874 }), line({ amountCents: 15_252 }), line({ amountCents: 126_104, advancedCents: 36_400 }), line({ amountCents: 12_083 })];
    expect(sumShown(group)).toBe(159_960);
  });

  it("paid and skipped lines, and lines without advances, are not changed", () => {
    expect(shownAmount(line({ status: "PAID", amountCents: 126_104, advancedCents: 36_400 }))).toBe(126_104);
    expect(shownAmount(line({}))).toBe(10_000);
    expect(sumShown([line({}), line({ status: "SKIPPED" })])).toBe(10_000);
  });
});

describe("monthBills / monthLeftover", () => {
  it("discount what was paid ahead on open invoices, so they match the lines", async () => {
    const { monthBills, monthLeftover } = await import("./amounts");
    const summary = { balanceCents: 233_530, expenses: { plannedCents: 286_470, advancedCents: 36_404 } };
    expect(monthBills(summary)).toBe(250_066); // 2.159,90 fixed + 340,76 invoice left
    expect(monthLeftover(summary)).toBe(269_934);
    expect(monthLeftover({ balanceCents: -100, expenses: { plannedCents: 100 } })).toBe(-100); // nothing ahead
  });
});
