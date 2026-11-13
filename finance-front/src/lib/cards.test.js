import { describe, expect, it } from "vitest";
import { invoiceMonthFor, splitInstallments } from "./cards";

// Same cases as finance-back/__tests__/unit/cards-days.test.js: the preview must match the API.
describe("invoice preview", () => {
  it("follows the closing day and the due day", () => {
    expect(invoiceMonthFor("2026-11-02", 3, 10)).toBe("2026-11");
    expect(invoiceMonthFor("2026-11-03", 3, 10)).toBe("2026-12");
    expect(invoiceMonthFor("2026-11-10", 28, 5)).toBe("2026-12");
    expect(invoiceMonthFor("2026-11-28", 28, 5)).toBe("2027-01");
    expect(invoiceMonthFor("2026-02-28", 31, 10)).toBe("2026-04");
  });

  it("splits installments like the API", () => {
    expect(splitInstallments(100_000, 3)).toEqual([33_334, 33_333, 33_333]);
    expect(splitInstallments(8899, 5)).toEqual([1783, 1779, 1779, 1779, 1779]);
    expect(splitInstallments(2, 3)).toEqual([]);
  });
});
