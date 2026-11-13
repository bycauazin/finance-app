import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { monthLabel, monthShort } from "@/lib/months";
import { SERIES, SERIES_VARS } from "./insights";

/**
 * "Previsão dos próximos meses": one line per month — what comes in, what
 * goes out and, in big, what is left (or missing). The bar shows what the
 * bills are made of, on the same scale for every month, with a mark where
 * the salary reaches. Tap a month for the detail.
 * @param {{ rows: { month: string, summary: object }[], now: string, running: number[] }} props
 */
export function ForecastList({ rows, now, running }) {
  const [open, setOpen] = useState(null);
  const scale = Math.max(...rows.map((r) => Math.max(r.summary.expenses.plannedCents, r.summary.incomeCents ?? r.summary.salary.plannedCents)), 1);
  const at = (cents) => `${Math.min(100, (cents / scale) * 100)}%`;

  return (
    <section className={cn("sheet overflow-hidden", SERIES_VARS)}>
      <div className="px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="text-[16px] font-[650] tracking-[-0.01em]">Previsão dos próximos meses</h2>
        <p className="mt-1 text-[13px] text-muted">Quanto deve entrar, sair e sobrar em cada mês. Toque no mês para ver de onde vêm as contas.</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted" aria-label="Legenda">
          {SERIES.filter((x) => rows.some((r) => r.summary.expenses.bySource[x.key] > 0)).map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
              {s.label}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-[2px] rounded-full bg-ink" aria-hidden />
            até onde o que entra cobre
          </li>
        </ul>
      </div>

      <ul className="mt-3 divide-y divide-rule border-t border-rule">
        {rows.map((r, i) => {
          const s = r.summary;
          const income = s.incomeCents ?? s.salary.plannedCents;
          const out = s.expenses.plannedCents;
          const left = s.balanceCents;
          const isNow = r.month === now;
          const isOpen = open === r.month;
          const parts = SERIES.map((x) => ({ ...x, cents: s.expenses.bySource[x.key] })).filter((x) => x.cents > 0);
          return (
            <li key={r.month} className={cn(isNow && "bg-accent-soft/40")}>
              <button type="button" onClick={() => setOpen(isOpen ? null : r.month)} aria-expanded={isOpen} className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-sunk md:px-5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="flex items-baseline gap-2">
                    <span className={cn("text-[15.5px] font-[620] capitalize", isNow && "text-accent")}>{monthShort(r.month)}</span>
                    {isNow && <span className="rounded-full bg-accent-soft px-1.5 py-px text-[11.5px] font-[560] text-accent">agora</span>}
                    <ChevronDown className={cn("size-3.5 self-center text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </span>
                  <span className={cn("num text-[16.5px] font-[680]", left < 0 ? "text-late" : "text-paid")}>
                    <span className="mr-1 text-[12.5px] font-[500]">{left < 0 ? "falta" : "sobra"}</span>
                    {formatBRL(Math.abs(left))}
                  </span>
                </span>

                {/* What the bills are made of, against what comes in */}
                <span className="relative mt-2.5 block h-[10px]">
                  <span className="absolute inset-0 rounded-full bg-sunk" />
                  <span
                    className="absolute inset-y-0 left-0 flex origin-left animate-[ink-fill_800ms_cubic-bezier(.2,.8,.2,1)_backwards] gap-[2px] overflow-hidden rounded-full"
                    style={{ width: at(out), animationDelay: `${i * 40}ms` }}
                  >
                    {parts.map((p) => (
                      <span key={p.key} style={{ flexGrow: p.cents, flexBasis: 0, background: p.color }} />
                    ))}
                  </span>
                  {income > 0 && <span className="absolute -top-[3px] h-[16px] w-[2px] -translate-x-1/2 rounded-full bg-ink" style={{ left: at(income) }} aria-hidden />}
                </span>

                <span className="mt-2 flex justify-between gap-3 text-[13px] text-muted">
                  <span>
                    entra <span className="num font-[560] text-ink">{formatBRL(income)}</span>
                  </span>
                  <span>
                    sai <span className="num font-[560] text-ink">{formatBRL(out)}</span>
                  </span>
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-dashed border-rule bg-sunk/50 px-4 py-3 animate-[fade-up_200ms_ease-out] md:px-5">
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
