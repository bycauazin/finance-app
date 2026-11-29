/**
 * Month score (0–10) against the user's budget goals — by default the
 * 50/30/20 rule: up to 50% of income on needs, up to 30% on lifestyle, at
 * least 20% left to save; plus an emergency reserve of N months of fixed bills.
 *
 * How lines are grouped (from the month summary):
 *   income    = salary + extras received (loans are not income)
 *   needs     = fixed bills + loan installments
 *   lifestyle = card invoices + one-off spending
 *   saved     = income − needs − lifestyle
 */

export const BUDGET_PRESETS = [
  { key: "50-30-20", label: "50 / 30 / 20", needsPct: 50, wantsPct: 30, savingsPct: 20, hint: "A mais usada" },
  { key: "60-30-10", label: "60 / 30 / 10", needsPct: 60, wantsPct: 30, savingsPct: 10, hint: "Contas fixas pesam mais" },
  { key: "70-20-10", label: "70 / 20 / 10", needsPct: 70, wantsPct: 20, savingsPct: 10, hint: "Para começar a se organizar" },
];

export const DEFAULT_BUDGET = { needsPct: 50, wantsPct: 30, savingsPct: 20, reserveGoalMonths: 6 };

const WEIGHTS = { saved: 0.4, needs: 0.25, wants: 0.2, reserve: 0.15 };

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** 1 while within the limit; drops linearly to 0 at twice the limit. */
function withinLimit(rate, limitPct) {
  if (limitPct <= 0) return rate <= 0 ? 1 : 0;
  const limit = limitPct / 100;
  return rate <= limit ? 1 : clamp01(1 - (rate - limit) / limit);
}

/**
 * How long the reserve covers the bills, readable: under a month in days
 * ("1 dia", "12 dias"), otherwise in months ("1 mês", "2,5 meses").
 */
export function coverageText(months) {
  if (!(months > 0)) return "0 dia";
  if (months < 1) {
    const days = Math.round(months * 30);
    return days < 1 ? "menos de 1 dia" : days === 1 ? "1 dia" : `${days} dias`;
  }
  const rounded = Math.round(months * 10) / 10;
  return rounded === 1 ? "1 mês" : `${String(rounded).replace(".", ",")} meses`;
}

/** Share of a goal as text: "1%", "menos de 1%", "100%". */
export function goalPercent(ratio) {
  if (!(ratio > 0)) return "0%";
  if (ratio < 0.01) return "menos de 1%";
  return `${Math.min(100, Math.round(ratio * 100))}%`;
}

export function scoreLabel(score) {
  if (score >= 8) return { text: "Ótimo", tone: "paid" };
  if (score >= 6) return { text: "Bom", tone: "accent" };
  if (score >= 4) return { text: "Atenção", tone: "warn" };
  return { text: "Crítico", tone: "late" };
}

/**
 * @param {object} summary month summary from the API
 * @param {{ needsPct: number, wantsPct: number, savingsPct: number, reserveGoalMonths: number }} [budget]
 * @param {number} [reserveCents] emergency reserve balance today
 * @returns {null | object} null when the month has no income to compare with
 */
export function monthScore(summary, budget = DEFAULT_BUDGET, reserveCents = 0) {
  const b = { ...DEFAULT_BUDGET, ...budget };
  const income = summary.salary.plannedCents + (summary.extras.plannedCents ?? summary.extras.receivedCents);
  if (income <= 0) return null;
  const src = summary.expenses.bySource;
  const needs = src.recurring + src.loans;
  const wants = src.cards + src.oneOff;
  const saved = income - needs - wants;
  const rates = { needs: needs / income, wants: wants / income, saved: saved / income };
  // Reserve measured in months of fixed bills (cards and one-off spending vary too much).
  const fixed = src.recurring;
  const reserveMonths = fixed > 0 ? reserveCents / fixed : 0;

  const parts = {
    saved: b.savingsPct > 0 ? clamp01(rates.saved / (b.savingsPct / 100)) : rates.saved >= 0 ? 1 : 0,
    needs: withinLimit(rates.needs, b.needsPct),
    wants: withinLimit(rates.wants, b.wantsPct),
    reserve: clamp01(reserveMonths / b.reserveGoalMonths),
  };
  const raw = Object.entries(WEIGHTS).reduce((t, [k, w]) => t + parts[k] * w, 0);
  const score = Math.round(raw * 100) / 10; // one decimal, 0–10

  return {
    score,
    label: scoreLabel(score),
    income,
    needs,
    wants,
    saved,
    rates,
    reserveCents,
    reserveMonths,
    /** Fixed bills of the month and the reserve goal in money (goal months × fixed bills). */
    fixedCents: fixed,
    reserveGoalCents: fixed * b.reserveGoalMonths,
    budget: b,
    /** Most the month can spend and still save the goal. */
    spendLimitCents: Math.round((income * (100 - b.savingsPct)) / 100),
    spentCents: needs + wants,
    parts,
  };
}
