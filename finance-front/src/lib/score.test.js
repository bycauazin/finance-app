import { describe, expect, it } from "vitest";
import { monthScore, scoreLabel } from "./score";

const summary = ({ salary = 0, extras = 0, recurring = 0, loans = 0, cards = 0, oneOff = 0 }) => ({
  salary: { plannedCents: salary, receivedCents: salary },
  extras: { receivedCents: extras },
  loansReceived: { receivedCents: 0 },
  expenses: { plannedCents: recurring + loans + cards + oneOff, bySource: { recurring, loans, cards, oneOff } },
});

describe("monthScore (50/30/20 by default)", () => {
  it("is 10 when the month follows the rule and the reserve is full", () => {
    const s = monthScore(summary({ salary: 100_000, recurring: 50_000, cards: 30_000 }), undefined, 80_000 * 6);
    expect(s.score).toBe(10);
    expect(s.rates.saved).toBeCloseTo(0.2);
    expect(s.spendLimitCents).toBe(80_000);
    expect(s.label.text).toBe("Ótimo");
  });

  it("drops when spending goes over the goals and nothing is saved", () => {
    const s = monthScore(summary({ salary: 195_000, recurring: 71_100, loans: 28_874, cards: 98_531 }), undefined, 0);
    expect(s.saved).toBeLessThan(0);
    expect(s.parts.saved).toBe(0);
    expect(s.score).toBeLessThan(5);
  });

  it("loans received are not income; no income means no score", () => {
    expect(monthScore(summary({ recurring: 10_000 }))).toBeNull();
  });

  it("follows custom goals", () => {
    const base = summary({ salary: 100_000, recurring: 60_000, cards: 30_000 });
    expect(monthScore(base, { needsPct: 60, wantsPct: 30, savingsPct: 10, reserveGoalMonths: 3 }, 270_000).score).toBe(10);
    expect(monthScore(base).score).toBeLessThan(10);
  });

  it("labels", () => {
    expect(scoreLabel(8.2).text).toBe("Ótimo");
    expect(scoreLabel(6).text).toBe("Bom");
    expect(scoreLabel(4.5).text).toBe("Atenção");
    expect(scoreLabel(2).text).toBe("Crítico");
  });
});
