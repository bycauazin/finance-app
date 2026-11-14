import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { monthLabel, monthShort } from "@/lib/months";
import { SERIES, SERIES_VARS } from "./insights";

/**
 * "Previsão dos próximos meses": one line per month — what comes in, what
 * goes out and, in big, what is left (or missing). The bar reads at a glance:
 * gray = bills the income covers, green = what is left, red = what the bills
 * pass the income by. Same scale for every month. Tap a month for what the
 * bills are made of.
 * @param {{ rows: { month: string, summary: object }[], now: string, running: number[] }} props
 */
export function ForecastList({ rows, now, running }) {
  const [open, setOpen] = useState(null);
  const incomeOf = (s) => s.incomeCents ?? s.salary.plannedCents;
  const scale = Math.max(...rows.map((r) => Math.max(r.summary.expenses.plannedCents, incomeOf(r.summary))), 1);
  const share = (cents) => `${Math.min(100, (cents / scale) * 100)}%`;
  const anyLeft = rows.some((r) => r.summary.balanceCents > 0);
  const anyMissing = rows.some((r) => r.summary.balanceCents < 0);

  return (
    <section className={cn("sheet overflow-hidden", SERIES_VARS)}>
      <div className="px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="text-[16px] font-[650] tracking-[-0.01em]">Previsão dos próximos meses</h2>
        <p className="mt-1 text-[13px] text-muted">
          O que já está marcado para cada mês: salário e contas fixas, faturas e empréstimos. Gastos do dia a dia que ainda vão acontecer não entram. Toque no mês para ver o detalhe.
        </p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted" aria-label="Legenda">
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[3px] bg-ink/25" aria-hidden />
            contas que o salário cobre
          </li>
          {anyLeft && (
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px] bg-paid" aria-hidden />
              sobra
            </li>
          )}
          {anyMissing && (
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px] bg-late" aria-hidden />
              falta (contas passam do que entra)
            </li>
          )}
        </ul>
      </div>

      <ul className="mt-3 divide-y divide-rule border-t border-rule">
        {rows.map((r, i) => {
          const s = r.summary;
          const income = incomeOf(s);
          const out = s.expenses.plannedCents;
          const left = s.balanceCents;
          const covered = Math.min(out, income);
          const isNow = r.month === now;
          const isOpen = open === r.month;
          const parts = SERIES.map((x) => ({ ...x, cents: s.expenses.bySource[x.key] })).filter((x) => x.cents > 0);
          return (
            <li key={r.month} className={cn(isNow && "bg-accent-soft/40")}>
              <button type="button" onClick={() => setOpen(isOpen ? null : r.month)} aria-expanded={isOpen} className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-sunk md:px-5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="flex items-baseline gap-2">
                    <span className={cn("text-[15.5px] font-[620] capitalize", isNow && "text-accent")}>{monthShort(r.month)}</span>
                    <ChevronDown className={cn("size-3.5 self-center text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </span>
                  <span className={cn("num text-[16.5px] font-[680]", left < 0 ? "text-late" : "text-paid")}>
                    <span className="mr-1 text-[12.5px] font-[500]">{left < 0 ? "falta" : "sobra"}</span>
                    {formatBRL(Math.abs(left))}
                  </span>
                </span>

                {/* gray = covered bills · green = left · red = missing */}
                <span
                  className="mt-2.5 flex h-[10px] origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] gap-[2px] overflow-hidden rounded-full"
                  style={{ width: share(Math.max(out, income)), animationDelay: `${i * 40}ms` }}
                  aria-hidden
                >
                  {covered > 0 && <span className="bg-ink/25" style={{ flexGrow: covered, flexBasis: 0 }} />}
                  {left > 0 && <span className="bg-paid" style={{ flexGrow: left, flexBasis: 0 }} />}
                  {left < 0 && <span className="bg-late" style={{ flexGrow: -left, flexBasis: 0 }} />}
                </span>

                <span className="mt-2 flex justify-between gap-3 text-[13px] text-muted">
                  <span>
                    entra <span className="num font-[560] text-ink">{formatBRL(income)}</span>
                  </span>
                  <span>
                    contas <span className="num font-[560] text-ink">{formatBRL(out)}</span>
                  </span>
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-dashed border-rule bg-sunk/50 px-4 py-3 animate-[fade-up_200ms_ease-out] md:px-5">
                  <p className="mb-1.5 text-[12.5px] text-muted">De onde vêm as contas</p>
                  <ul className="space-y-1.5">
                    {parts.map((p) => (
                      <li key={p.key} className="flex items-center justify-between gap-3 text-[14px]">
                        <span className="flex items-center gap-2">
                          <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} aria-hidden />
                          {p.label}
                        </span>
                        <span className="num">{formatBRL(p.cents)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 flex items-center justify-between gap-3 border-t border-rule pt-2.5 text-[13px] text-muted">
                    <span>
                      Somando de {monthShort(rows[0].month)} até {monthShort(r.month)}
                    </span>
                    <span className={cn("num font-[600]", running[i] < 0 ? "text-late" : "text-ink")}>
                      {running[i] < 0 ? "falta " : "sobra "}
                      {formatBRL(Math.abs(running[i]))}
                    </span>
                  </p>
                  <Link to={isNow ? "/mes" : `/mes/${r.month}`} className="mt-2 inline-block text-[13px] font-[540] text-accent hover:underline">
                    Abrir {monthLabel(r.month).toLowerCase()} →
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
