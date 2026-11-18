import { ChevronLeft, ChevronRight, ClipboardCheck, CreditCard, LifeBuoy, PiggyBank, Receipt, Settings2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { HelpButton, HelpPanel } from "@/components/ui/Help";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { coverageText } from "@/lib/score";
import { monthShort } from "@/lib/months";

const TONE_TEXT = { paid: "text-paid", accent: "text-accent", warn: "text-warn", late: "text-late" };
const TONE_BAR = { paid: "bg-paid", accent: "bg-accent", warn: "bg-warn", late: "bg-late" };

const pct = (v) => `${Math.round(v * 100)}%`;

/** One goal: how much of the income went there vs the goal. */
/** Emergency reserve: how long it covers the fixed bills and the goal in money; the why behind the "?". */
function ReserveRow({ result }) {
  const [help, setHelp] = useState(false);
  const months = result.budget.reserveGoalMonths;
  const done = result.reserveMonths >= months;
  return (
    <li className="px-4 py-3 md:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-[14px]">
          <LifeBuoy className="size-[18px] shrink-0 text-accent" aria-hidden />
          Reserva de emergência
          <HelpButton open={help} onClick={() => setHelp((v) => !v)} about="Reserva de emergência" />
        </span>
        <span className="num text-[14px]">{formatBRL(result.reserveCents)}</span>
      </div>
      {help && (
        <HelpPanel className="mt-1.5 text-[12.5px]">
          Dinheiro só para imprevistos, pelo valor guardado hoje. A meta é {months} meses das contas fixas
          {result.fixedCents > 0 ? ` (${formatBRL(result.fixedCents)} × ${months})` : ""}. Dá para mudar em Metas.
        </HelpPanel>
      )}
      <div className="mt-1.5 h-[6px] overflow-hidden rounded-full bg-sunk">
        <div
          className={cn("h-full origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", done ? "bg-paid" : "bg-accent")}
          style={{ width: `${Math.min(1, result.reserveMonths / months) * 100}%` }}
        />
      </div>
      <p className="mt-1 flex justify-between text-[13px] text-muted">
        <span>
          cobre <strong className="text-ink">{coverageText(result.reserveMonths)}</strong>
        </span>
        <span>{done ? "meta batida" : <>meta <strong className="num text-ink">{formatBRL(result.reserveGoalCents)}</strong></>}</span>
      </p>
    </li>
  );
}

function GoalRow({ icon: Icon, iconTone = "text-accent", label, cents, rate, goalPct, kind }) {
  // kind "max": should stay under the goal; "min": should reach it.
  const ok = kind === "max" ? rate <= goalPct / 100 : rate >= goalPct / 100;
  const fill = Math.max(0, Math.min(1, kind === "max" ? rate / Math.max(goalPct / 100, 0.01) : rate / Math.max(goalPct / 100, 0.01)));
  return (
    <li className="px-4 py-3 md:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-[14px]">
          {Icon && <Icon className={cn("size-[18px] shrink-0", iconTone)} aria-hidden />}
          {label}
        </span>
        <span className="num text-[14px]">{formatBRL(cents)}</span>
      </div>
      <div className="mt-1.5 h-[6px] overflow-hidden rounded-full bg-sunk">
        <div
          className={cn("h-full origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", ok ? "bg-paid" : kind === "max" ? "bg-late" : "bg-warn")}
          style={{ width: `${fill * 100}%` }}
        />
      </div>
      <p className="mt-1 flex justify-between text-[13px] text-muted">
        <span className={cn(!ok && (kind === "max" ? "font-[600] text-late" : "font-[600] text-warn"))}>{pct(Math.max(rate, 0))} do que entrou</span>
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
export function ScoreCard({ month, result, onPrev, onNext, partialUntil }) {
  const title = partialUntil ? `Nota parcial de ${monthShort(month)} (até ${partialUntil})` : `Nota final de ${monthShort(month)}`;
  const nav = (onPrev || onNext) && (
    <div className="flex items-center gap-1">
      <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Mês anterior" className="grid size-8 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink disabled:opacity-30">
        <ChevronLeft className="size-4" />
      </button>
      <button type="button" onClick={onNext} disabled={!onNext} aria-label="Próximo mês" className="grid size-8 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink disabled:opacity-30">
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
  if (!result) {
    return (
      <section className="sheet px-5 py-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[15px] font-[600]">
            <ClipboardCheck className="size-[19px] shrink-0 text-accent" aria-hidden /> {title}
          </p>
          {nav}
        </div>
        <p className="mt-1 text-[13px] text-muted">{partialUntil ? "Ainda não entrou salário nem outra entrada até hoje, então não dá para calcular a nota." : "Sem salário ou entradas neste mês, não dá para calcular a nota."}</p>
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
          <p className="mt-1 text-[13px] text-muted">de 10</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <ClipboardCheck className="size-4 shrink-0 text-accent" aria-hidden /> {title}
          </p>
          <p className={cn("text-[20px] font-[650]", TONE_TEXT[label.tone])}>{label.text}</p>
          <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-sunk">
            <div className={cn("h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", TONE_BAR[label.tone])} style={{ width: `${score * 10}%` }} />
          </div>
        </div>
        {nav ?? (
          <Link to="/configuracoes/metas" className="hidden shrink-0 items-center gap-1.5 text-[13px] font-[540] text-accent hover:underline sm:inline-flex">
            <Settings2 className="size-4" aria-hidden /> Metas
          </Link>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-rule bg-sunk px-5 py-3 md:px-6">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">Podia gastar até ({100 - budget.savingsPct}% do que entrou)</p>
          <p className="num text-[17px] font-[620]">{formatBRL(result.spendLimitCents)}</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted">{over > 0 ? "Passou do limite" : "Ficou abaixo do limite"}</p>
          <p className={cn("num text-[17px] font-[620]", over > 0 ? "text-late" : "text-paid")}>{formatBRL(Math.abs(over))}</p>
        </div>
      </div>

      <ul className="divide-y divide-rule border-t border-rule">
        <GoalRow icon={Receipt} label="Contas fixas e parcelas" cents={result.needs} rate={result.rates.needs} goalPct={budget.needsPct} kind="max" />
        <GoalRow icon={CreditCard} label="Cartão e dia a dia" cents={result.wants} rate={result.rates.wants} goalPct={budget.wantsPct} kind="max" />
        <GoalRow icon={PiggyBank} iconTone="text-warn" label="Sobra para guardar" cents={result.saved} rate={result.rates.saved} goalPct={budget.savingsPct} kind="min" />
        <ReserveRow result={result} />
      </ul>
      <Link to="/configuracoes/metas" className="flex items-center justify-center gap-1.5 border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-accent hover:bg-sunk sm:hidden">
        <Settings2 className="size-4" aria-hidden /> Ajustar metas
      </Link>
    </section>
  );
}
