import { describe, expect, it } from "vitest";
import { matchBills, paymentPlan } from "../../src/services/telegram/bills.js";

const bill = (name, source = "RECURRING", o = {}) => ({ id: name, name, source, kind: "EXPENSE", status: "PENDING", amountCents: 10_000, advancedCents: 0, ...o });
const bills = [
  bill("Inglês"),
  bill("Psicóloga"),
  bill("Internet"),
  bill("Corte de cabelo"),
  bill("Plano de saúde"),
  bill("Nubank", "CARD_INVOICE"),
  bill("Empréstimo Caixa", "LOAN"),
];
const first = (text) => matchBills(text, bills)[0]?.bill.name ?? null;

describe("which open bill a message pays", () => {
  it.each([
    ["paguei a professora de inglês", "Inglês"],
    ["paguei a psicologa", "Psicóloga"],
    ["internet 110", "Internet"],
    ["cortei o cabelo 40 reais", "Corte de cabelo"],
    ["corte de cabelo 40", "Corte de cabelo"],
    ["paguei o plano de saúde", "Plano de saúde"],
    ["paguei a fatura do nubank", "Nubank"],
    ["paguei o cartão nubank 800", "Nubank"],
    ["paguei a parcela do empréstimo da caixa", "Empréstimo Caixa"],
  ])("%s → %s", (text, expected) => {
    expect(first(text)).toBe(expected);
  });

  it("unrelated words do not match", () => {
    expect(first("gastei 30 no mercado")).toBeNull();
    expect(first("uber 22")).toBeNull();
  });

  it("a purchase on a card is never paying its invoice", () => {
    expect(first("mercado 50 no nubank")).toBeNull();
    expect(first("comprei um tênis 450 em 3x no cartão nubank")).toBeNull();
    expect(first("fatura do nubank")).toBeNull(); // no payment word: not sure it was paid
  });

  it("ignores paid and skipped lines and money in", () => {
    expect(matchBills("paguei a internet", [bill("Internet", "RECURRING", { status: "PAID" })])).toEqual([]);
    expect(matchBills("paguei a internet", [bill("Internet", "RECURRING", { status: "SKIPPED" })])).toEqual([]);
    expect(matchBills("salário", [bill("Salário", "RECURRING", { kind: "SALARY" })])).toEqual([]);
  });

  it("words in the plural still match", () => {
    expect(matchBills("paguei as academias", [bill("Academia")])[0]?.bill.name).toBe("Academia");
  });
});

describe("what a payment means", () => {
  const ingles = bill("Inglês", "RECURRING", { amountCents: 9_000 });

  it("no amount, or exactly what is left: pays it all", () => {
    expect(paymentPlan(ingles, null)).toMatchObject({ mode: "pay", payCents: 9_000 });
    expect(paymentPlan(ingles, 9_000)).toMatchObject({ mode: "pay", payCents: 9_000 });
  });

  it("less than what is left: pays a part, the rest stays", () => {
    expect(paymentPlan(ingles, 4_500)).toEqual({ mode: "part", payCents: 4_500, totalCents: 9_000, leftAfterCents: 4_500 });
  });

  it("after a part was paid, the rest closes it", () => {
    expect(paymentPlan({ ...ingles, advancedCents: 4_500 }, 4_500)).toMatchObject({ mode: "pay", payCents: 4_500, totalCents: 9_000 });
  });

  it("more than it said: pays it all with the real value", () => {
    expect(paymentPlan(bill("Luz", "RECURRING", { amountCents: 13_000 }), 14_300)).toMatchObject({ mode: "pay", payCents: 14_300, totalCents: 14_300 });
  });

  it("a part of an invoice or a loan installment is done on the site", () => {
    expect(paymentPlan(bill("Nubank", "CARD_INVOICE", { amountCents: 80_000 }), 30_000)).toMatchObject({ mode: "site" });
    expect(paymentPlan(bill("Caixa", "LOAN", { amountCents: 50_000 }), 10_000)).toMatchObject({ mode: "site" });
  });
});
