import { describe, expect, it } from "vitest";
import { summarizeMonth } from "../../src/utils/monthSummary.js";

const item = (kind, amount, status = "PENDING", dueDate = null) => ({ kind, amountCents: amount * 100, status, dueDate });

// The user's November spreadsheet.
const november = [
  item("EXPENSE", 1564, "PAID"), // Fatura Nu
  item("EXPENSE", 1311, "PAID"), // Fatura Itaú
  item("EXPENSE", 225, "PAID"), // Comida (mãe)
  item("EXPENSE", 140, "PAID"), // Fatura Mercado Livre
  item("EXPENSE", 181), // Gastos do mês passado (cartão)
  item("EXPENSE", 200), // Psicólogo
  item("EXPENSE", 170), // Faculdade
  item("EXPENSE", 120), // Cortar cabelo
  item("EXPENSE", 30), // Celular
  item("EXPENSE", 10), // Spotify
  item("EXPENSE", 90), // Aula de inglês
  item("EXPENSE", 110, "PENDING", "2026-11-10"), // Internet
  item("SALARY", 1931, "PAID"),
];

describe("summarizeMonth", () => {
  it("reproduces the spreadsheet: bills 4151, salary 1931, result −2220", () => {
    const s = summarizeMonth(november, "2026-11-11");
    expect(s.expenses.plannedCents).toBe(415_100);
    expect(s.salary.plannedCents).toBe(193_100);
    expect(s.resultCents).toBe(-222_000);
  });

  it("tracks what is paid and what is left", () => {
    const s = summarizeMonth(november, "2026-11-11");
    expect(s.expenses.paidCents).toBe(324_000);
    expect(s.expenses.remainingCents).toBe(91_100);
    expect(s.expenses.paidCount).toBe(4);
    expect(s.expenses.count).toBe(12);
    expect(s.overdueCount).toBe(1); // Internet, due on the 10th
  });

  it("never counts extra income in the salary result", () => {
    const s = summarizeMonth([...november, item("EXTRA_INCOME", 300, "PAID")], "2026-11-11");
    expect(s.resultCents).toBe(-222_000);
    expect(s.extras.receivedCents).toBe(30_000);
  });

  it("a one-off income planned ahead (pending) counts in the forecast, not as received", () => {
    const s = summarizeMonth([item("SALARY", 1000), item("EXPENSE", 400), item("EXTRA_INCOME", 250), item("EXTRA_INCOME", 50, "PAID")], "2026-11-11");
    expect(s.extras).toEqual({ plannedCents: 30_000, receivedCents: 5_000 });
    expect(s.balanceCents).toBe(100_000 + 30_000 - 40_000);
    expect(s.resultCents).toBe(60_000); // still salary − bills only
  });

  it("ignores skipped items and pending salary is still planned", () => {
    const s = summarizeMonth(
      [item("SALARY", 1931), item("EXPENSE", 100), item("EXPENSE", 50, "SKIPPED")],
      "2026-11-01",
    );
    expect(s.expenses.plannedCents).toBe(10_000);
    expect(s.salary.plannedCents).toBe(193_100);
    expect(s.salary.receivedCents).toBe(0);
  });

  it("flags bills due in the next 3 days", () => {
    const s = summarizeMonth([item("EXPENSE", 10, "PENDING", "2026-11-13"), item("EXPENSE", 10, "PENDING", "2026-11-20")], "2026-11-11");
    expect(s.dueSoonCount).toBe(1);
  });

  it("balance counts everything that came in; result is the salary alone", () => {
    const s = summarizeMonth(
      [
        { kind: "SALARY", status: "PAID", amountCents: 195_000, dueDate: "2026-11-07", source: "RECURRING" },
        { kind: "EXTRA_INCOME", status: "PAID", amountCents: 12_000, dueDate: "2026-11-09", source: "ONE_OFF" },
        { kind: "LOAN_RECEIVED", status: "PAID", amountCents: 200_000, dueDate: "2026-11-13", source: "ONE_OFF" },
        { kind: "EXPENSE", status: "PAID", amountCents: 362_791, dueDate: "2026-11-10", source: "CARD_INVOICE" },
      ],
      "2026-11-13",
    );
    expect(s.resultCents).toBe(195_000 - 362_791);
    expect(s.incomeCents).toBe(407_000);
    expect(s.balanceCents).toBe(407_000 - 362_791);
  });
});
