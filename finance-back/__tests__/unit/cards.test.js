import { describe, expect, it } from "vitest";
import { installmentIn, installmentSchedule, invoiceMonthFor, lastInstallmentMonth } from "../../src/utils/cardUtils.js";
import { monthsBetween } from "../../src/utils/dateUtils.js";

describe("invoiceMonthFor", () => {
  it("purchase before the closing day goes to this month's invoice (due after closing)", () => {
    expect(invoiceMonthFor("2026-11-02", 3, 10)).toBe("2026-11");
  });

  it("purchase on/after the closing day goes to the next invoice", () => {
    expect(invoiceMonthFor("2026-11-03", 3, 10)).toBe("2026-12");
    expect(invoiceMonthFor("2026-11-25", 3, 10)).toBe("2026-12");
  });

  it("when the due day is before the closing day, the invoice is due the month after closing", () => {
    expect(invoiceMonthFor("2026-11-10", 28, 5)).toBe("2026-12");
    expect(invoiceMonthFor("2026-11-28", 28, 5)).toBe("2027-01");
  });

  it("clamps the closing day to short months and crosses the year", () => {
    expect(invoiceMonthFor("2026-02-27", 31, 10)).toBe("2026-03");
    expect(invoiceMonthFor("2026-02-28", 31, 10)).toBe("2026-04");
    expect(invoiceMonthFor("2026-12-20", 15, 22)).toBe("2027-01");
  });
});

describe("installments", () => {
  const purchase = { totalCents: 100_000, installmentCount: 3, firstMonth: "2026-11" };

  it("splits cents with the remainder on the first installments", () => {
    expect(installmentSchedule(purchase)).toEqual([
      { number: 1, month: "2026-11", amountCents: 33_334 },
      { number: 2, month: "2026-12", amountCents: 33_333 },
      { number: 3, month: "2027-01", amountCents: 33_333 },
    ]);
    expect(lastInstallmentMonth(purchase)).toBe("2027-01");
  });

  it("returns the installment charged in a given invoice month, or null outside", () => {
    expect(installmentIn(purchase, "2026-12")).toEqual({ number: 2, amountCents: 33_333 });
    expect(installmentIn(purchase, "2026-10")).toBeNull();
    expect(installmentIn(purchase, "2027-02")).toBeNull();
  });

  it("monthsBetween counts calendar months", () => {
    expect(monthsBetween("2026-11", "2027-02")).toBe(3);
    expect(monthsBetween("2026-11", "2026-11")).toBe(0);
    expect(monthsBetween("2026-11", "2026-09")).toBe(-2);
  });
});
