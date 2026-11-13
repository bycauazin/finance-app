import { AlertTriangle, Settings2 } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";

/**
 * "Agora": the month still running — no score, just how much can still be
 * spent this month (limit from the goals minus this month's bills) and an
 * alert when the bills already go over it.
 * @param {{ summary: object, result: ReturnType<import("@/lib/score").monthScore> }} props
 */
export function NowCard({ summary, result }) {
  const t = today();
  const [y, m, d] = t.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const daysLeft = daysInMonth - d + 1;

  if (!result) {
    return (
      <section className="sheet px-5 py-5">
        <p className="text-[15px] font-[600]">Situação de agora</p>
        <p className="mt-1 text-[13px] text-muted">Cadastre o salário ou registre as entradas do mês para ver quanto ainda pode gastar.</p>
      </section>
    );
  }

  const remaining = result.spendLimitCents - result.spentCents;
  const over = remaining < 0;
  const ratio = result.spendLimitCents > 0 ? Math.min(1, result.spentCents / result.spendLimitCents) : 1;
  const toReceive = Math.max(0, summary.salary.plannedCents - summary.salary.receivedCents);

  return (
    <section className="sheet overflow-hidden" aria-label="Situação de agora">
      <div className="px-5 py-5 md:px-6">
        <p className="text-[13px] text-muted">
          Hoje, dia {d} · faltam {daysLeft} {daysLeft === 1 ? "dia" : "dias"} para o mês acabar
        </p>
        {over ? (
          <div className="mt-2 flex items-start gap-3">
            <AlertTriangle className="mt-1 size-6 shrink-0 text-late" aria-hidden />
            <div>
              <p className="text-[15px] font-[620] text-late">As contas do mês já passam do limite</p>
              <p className="display text-[34px] text-late md:text-[40px]">{formatBRL(-remaining)}</p>
              <p className="text-[13px] text-muted">acima do que dá para gastar sem deixar de guardar {result.budget.savingsPct}%</p>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 text-[15px] font-[600]">Ainda pode gastar este mês</p>
            <p className="display text-[38px] text-paid md:text-[44px]">{formatBRL(remaining)}</p>
            <p className="text-[13.5px] text-muted">
              ≈ <span className="num font-[600] text-ink">{formatBRL(Math.floor(remaining / daysLeft))}</span> por dia até o fim do mês
            </p>
          </>
        )}
        <div className="mt-4 h-[7px] overflow-hidden rounded-full bg-sunk">
          <div
            className={cn("h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", over ? "bg-late" : ratio > 0.85 ? "bg-warn" : "bg-paid")}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
        <p className="mt-1.5 flex justify-between text-[12.5px] text-muted">
          <span>
            contas do mês <span className="num text-ink">{formatBRL(result.spentCents)}</span>
          </span>
          <span>
            limite <span className="num text-ink">{formatBRL(result.spendLimitCents)}</span>
          </span>
        </p>
      </div>
      <dl className="grid grid-cols-2 border-t border-rule text-[13px]">
        <div className="border-r border-rule px-5 py-3">
          <dt className="text-muted">Entra no mês</dt>
          <dd className="num mt-0.5 text-[16px] font-[600]">{formatBRL(result.income)}</dd>
          {toReceive > 0 && <dd className="text-[13px] text-muted">{formatBRL(toReceive)} ainda a receber</dd>}
        </div>
        <div className="px-5 py-3">
          <dt className="text-muted">Limite ({100 - result.budget.savingsPct}% do que entra)</dt>
          <dd className="num mt-0.5 text-[16px] font-[600]">{formatBRL(result.spendLimitCents)}</dd>
          <dd className="text-[13px] text-muted">guardando {result.budget.savingsPct}%</dd>
        </div>
      </dl>
      <Link to="/configuracoes/metas" className="flex items-center justify-center gap-1.5 border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-accent hover:bg-sunk">
        <Settings2 className="size-4" aria-hidden /> Ajustar metas
      </Link>
    </section>
  );
}
