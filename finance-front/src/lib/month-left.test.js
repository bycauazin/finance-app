import { describe, expect, it } from "vitest";
import { monthLeft } from "./month-left";

describe("monthLeft", () => {
  it("is everyday accounts + salary to come − bills to pay (reserve and benefit out)", () => {
    const accounts = [
      { isActive: true, group: "available", currentBalanceCents: 42_771 },
      { isActive: true, group: "reserve", currentBalanceCents: 50_000 },
      { isActive: true, group: "benefit", currentBalanceCents: 30_000 },
      { isActive: false, group: "available", currentBalanceCents: 9_999 },
    ];
    const summary = { salary: { plannedCents: 193_172, receivedCents: 193_172 }, expenses: { remainingCents: 20_000 } };
    const carryOver = [
      { kind: "EXPENSE", status: "PENDING", amountCents: 5_500 },
      { kind: "EXPENSE", status: "PAID", amountCents: 1_000 },
    ];
    expect(monthLeft({ accounts, summary, carryOver })).toEqual({ availableCents: 42_771, toReceiveCents: 0, toPayCents: 25_500, leftCents: 17_271 });
  });
});
