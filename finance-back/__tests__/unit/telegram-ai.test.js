import { describe, expect, it } from "vitest";
import { toParsed } from "../../src/services/telegram/ai.js";

const today = "2026-11-22";
const ctx = { today, cards: [{ id: "card-nu", name: "Nubank" }], accounts: [{ id: "acc-caixa", name: "Caixa" }] };
const reading = (o = {}) => ({
  intent: "entry",
  kind: "EXPENSE",
  amount_reais: 35,
  description: "Almoço",
  date: today,
  method: "account",
  card_name: null,
  account_name: null,
  installments: 1,
  ...o,
});

describe("AI reading is checked before it is shown", () => {
  it("a good reading becomes the parser's shape, marked as AI", () => {
    expect(toParsed(reading({ amount_reais: 35.5 }), ctx)).toEqual({
      type: "entry", kind: "EXPENSE", amountCents: 3550, description: "Almoço", date: today,
      method: "account", cardId: null, accountId: null, installments: 1, suspect: false, viaAI: true,
    });
  });

  it("card and account names must be the user's (case and accents ignored)", () => {
    expect(toParsed(reading({ method: "card", card_name: "NUBANK", installments: 3 }), ctx)).toMatchObject({ method: "card", cardId: "card-nu", installments: 3 });
    expect(toParsed(reading({ method: "card", card_name: "Itaú" }), ctx)).toMatchObject({ method: "card", cardId: null });
    expect(toParsed(reading({ account_name: "caixa" }), ctx)).toMatchObject({ accountId: "acc-caixa" });
  });

  it("income is never a card purchase", () => {
    expect(toParsed(reading({ kind: "EXTRA_INCOME", method: "card", card_name: "Nubank" }), ctx)).toMatchObject({ method: "account", cardId: null, installments: 1 });
  });

  it.each([
    ["zero amount", { amount_reais: 0 }],
    ["negative amount", { amount_reais: -10 }],
    ["absurd amount", { amount_reais: 1e12 }],
    ["empty description", { description: "  " }],
    ["not an entry", { intent: "none" }],
  ])("rejects %s", (_, o) => {
    expect(toParsed(reading(o), ctx)).toBeNull();
  });

  it("future or invalid dates become today; installments out of range become 1", () => {
    expect(toParsed(reading({ date: "2026-12-25" }), ctx).date).toBe(today);
    expect(toParsed(reading({ date: "ontem" }), ctx).date).toBe(today);
    expect(toParsed(reading({ date: "2020-01-01" }), ctx).date).toBe(today);
    expect(toParsed(reading({ date: "2026-11-16" }), ctx).date).toBe("2026-11-16");
    expect(toParsed(reading({ method: "card", installments: 500 }), ctx).installments).toBe(1);
  });

  it("questions pass through, with the day asked about checked", () => {
    expect(toParsed(reading({ intent: "balance" }), ctx)).toEqual({ type: "query", query: "balance", viaAI: true });
    expect(toParsed(reading({ intent: "spent", date: "2026-11-16" }), ctx)).toEqual({ type: "query", query: "spent_on", date: "2026-11-16", viaAI: true });
    expect(toParsed(reading({ intent: "income", date: today }), ctx)).toEqual({ type: "query", query: "income_on", date: today, viaAI: true });
    expect(toParsed(reading({ intent: "spent", date: "2026-12-01" }), ctx)).toBeNull(); // future day
  });
});

describe("AI reading of a wish to add", () => {
  it("becomes a wish, with the estimate when it gave one", () => {
    expect(toParsed(reading({ intent: "add_wish", description: "escova elétrica", amount_reais: 30 }), ctx)).toEqual({ type: "wish", name: "Escova elétrica", estimatedCents: 3000, viaAI: true });
    expect(toParsed(reading({ intent: "add_wish", description: "PS5", amount_reais: 0 }), ctx)).toEqual({ type: "wish", name: "PS5", estimatedCents: null, viaAI: true });
  });

  it("no item = not understood; a bad estimate is dropped", () => {
    expect(toParsed(reading({ intent: "add_wish", description: "  " }), ctx)).toBeNull();
    expect(toParsed(reading({ intent: "add_wish", description: "Iate", amount_reais: -5 }), ctx).estimatedCents).toBeNull();
    expect(toParsed(reading({ intent: "add_wish", description: "Iate", amount_reais: 1e12 }), ctx).estimatedCents).toBeNull();
  });
});
