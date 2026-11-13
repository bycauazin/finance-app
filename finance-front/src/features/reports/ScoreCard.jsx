import { Settings2 } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { monthShort } from "@/lib/months";

const TONE_TEXT = { paid: "text-paid", accent: "text-accent", warn: "text-warn", late: "text-late" };
const TONE_BAR = { paid: "bg-paid", accent: "bg-accent", warn: "bg-warn", late: "bg-late" };

const pct = (v) => `${Math.round(v * 100)}%`;

/** One goal: how much of the income went there vs the goal. */
function GoalRow({ label, cents, rate, goalPct, kind }) {
  // kind "max": should stay under the goal; "min": should reach it.
  const ok = kind === "max" ? rate <= goalPct / 100 : rate >= goalPct / 100;
  const fill = Math.max(0, Math.min(1, kind === "max" ? rate / Math.max(goalPct / 100, 0.01) : rate / Math.max(goalPct / 100, 0.01)));
  return (
    <li className="px-4 py-3 md:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px]">{label}</span>
        <span className="num text-[14px]">{formatBRL(cents)}</span>
      </div>
      <div className="mt-1.5 h-[6px] overflow-hidden rounded-full bg-sunk">
        <div
          className={cn("h-full origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", ok ? "bg-paid" : kind === "max" ? "bg-late" : "bg-warn")}
          style={{ width: `${fill * 100}%` }}
        />
      </div>
      <p className="mt-1 flex justify-between text-[12px] text-muted">
        <span className={cn(!ok && (kind === "max" ? "font-[600] text-late" : "font-[600] text-warn"))}>{pct(Math.max(rate, 0))} do que entra</span>
        <span>
          meta: {kind === "max" ? "até" : "pelo menos"} {goalPct}%
        </span>
      </p>
    </li>
  );
}

/**
 * Score of the month (0–10) against the budget goals, with what makes it:
 * fixed bills, card/day-to-day, what is left to save, and the reserve.
 * @param {{ month: string, result: ReturnType<import("@/lib/score").monthScore> }} props
 */
export function ScoreCard({ month, result }) {
  if (!result) {
    return (
      <section className="sheet px-5 py-5">
        <p className="text-[15px] font-[600]">Nota de {monthShort(month)}</p>
        <p className="mt-1 text-[13px] text-muted">Cadastre o salário para ver a nota do mês.</p>
      </section>
    );
  }
  const { score, label, budget } = result;
  const over = result.spentCents - result.spendLimitCents;
  return (
    <section className="sheet overflow-hidden" aria-label={`Nota de ${monthShort(month)}`}>
      <div className="flex items-center gap-5 px-5 py-5 md:px-6">
        <div className="text-center">
          <p className={cn("display text-[44px] leading-none md:text-[52px]", TONE_TEXT[label.tone])}>{score.toFixed(1).replace(".", ",")}</p>
          <p className="mt-1 text-[12px] text-muted">de 10</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">Nota de {monthShort(month)}</p>
          <p className={cn("text-[20px] font-[650]", TONE_TEXT[label.tone])}>{label.text}</p>
          <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-sunk">
            <div className={cn("h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", TONE_BAR[label.tone])} style={{ width: `${score * 10}%` }} />
          </div>
        </div>
        <Link to="/configuracoes/metas" className="hidden shrink-0 items-center gap-1.5 text-[13px] font-[540] text-accent hover:underline sm:inline-flex">
          <Settings2 className="size-4" aria-hidden /> Metas
        </Link>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-rule bg-sunk px-5 py-3 md:px-6">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">Pode gastar até ({100 - budget.savingsPct}% do que entra)</p>
          <p className="num text-[17px] font-[620]">{formatBRL(result.spendLimitCents)}</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted">{over > 0 ? "Passou do limite" : "Ainda cabe"}</p>
          <p className={cn("num text-[17px] font-[620]", over > 0 ? "text-late" : "text-paid")}>{formatBRL(Math.abs(over))}</p>
        </div>
      </div>

      <ul className="divide-y divide-rule border-t border-rule">
        <GoalRow label="Contas fixas e parcelas" cents={result.needs} rate={result.rates.needs} goalPct={budget.needsPct} kind="max" />
        <GoalRow label="Cartão e dia a dia" cents={result.wants} rate={result.rates.wants} goalPct={budget.wantsPct} kind="max" />
        <GoalRow label="Sobra para guardar" cents={result.saved} rate={result.rates.saved} goalPct={budget.savingsPct} kind="min" />
        <li className="px-4 py-3 md:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[14px]">Reserva de emergência</span>
            <span className="num text-[14px]">{formatBRL(result.reserveCents)}</span>
          </div>
          <div className="mt-1.5 h-[6px] overflow-hidden rounded-full bg-sunk">
            <div
              className={cn("h-full origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", result.reserveMonths >= budget.reserveGoalMonths ? "bg-paid" : "bg-accent")}
              style={{ width: `${Math.min(1, result.reserveMonths / budget.reserveGoalMonths) * 100}%` }}
            />
          </div>
          <p className="mt-1 flex justify-between text-[12px] text-muted">
            <span>cobre {result.reserveMonths.toFixed(1).replace(".", ",")} meses de contas</span>
            <span>meta: {budget.reserveGoalMonths} meses</span>
          </p>
        </li>
      </ul>
      <Link to="/configuracoes/metas" className="flex items-center justify-center gap-1.5 border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-accent hover:bg-sunk sm:hidden">
        <Settings2 className="size-4" aria-hidden /> Ajustar metas
      </Link>
    </section>
  );
}
