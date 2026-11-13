import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { useNavigate } from "react-router";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { formatBRL, formatBRLCompact } from "@/lib/money";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";
import { monthScore } from "@/lib/score";
import { useApi } from "@/lib/use-api";
import { NowCard } from "./NowCard";
import { ScoreCard } from "./ScoreCard";

/** Bills by origin. Colors validated for CVD separation (light + dark). */
const SERIES = [
  { key: "recurring", label: "Contas fixas", color: "var(--s1)" },
  { key: "cards", label: "Cartões", color: "var(--s2)" },
  { key: "loans", label: "Empréstimos", color: "var(--s3)" },
  { key: "oneOff", label: "Avulsos", color: "var(--s4)" },
];
const SERIES_VARS = "[--s1:#2a78d6] [--s2:#eb6834] [--s3:#1baf7a] [--s4:#eda100] dark:[--s1:#3987e5] dark:[--s2:#d95926] dark:[--s3:#199e70] dark:[--s4:#c98500]";

/** Rounds the axis maximum up to a friendly value. */
function niceMax(cents) {
  if (cents <= 0) return 100_000;
  const magnitude = 10 ** Math.floor(Math.log10(cents));
  // Multiples of 4 so the quarter gridlines land on round values.
  const steps = [1, 2, 4, 6, 8, 10];
  return steps.map((s) => s * magnitude).find((v) => v >= cents) ?? 10 * magnitude;
}

function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="h-[2px] w-3.5 rounded-full bg-ink" aria-hidden />
        Salário
      </li>
    </ul>
  );
}

/** Stacked bars of bills per month with the salary as a tick on the same axis. */
function BillsChart({ rows }) {
  const navigate = useNavigate();
  const [hover, setHover] = useState(null);
  const now = currentMonth();
  const max = niceMax(Math.max(...rows.map((r) => Math.max(r.summary.expenses.plannedCents, r.summary.salary.plannedCents))) * 1.05);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const pct = (cents) => `${(cents / max) * 100}%`;

  return (
    <div className="flex gap-3">
      {/* y axis */}
      <div className="relative h-[240px] w-[58px] shrink-0 text-right text-[11px] whitespace-nowrap text-faint tabular-nums" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: pct(t) }}>
            {formatBRLCompact(t)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-[240px]">
          {ticks.map((t) => (
            <div key={t} className={cn("absolute inset-x-0 border-t", t === 0 ? "border-rule-strong" : "border-dashed border-rule")} style={{ bottom: pct(t) }} aria-hidden />
          ))}
          <div className="absolute inset-0 flex items-end gap-1.5 sm:gap-2.5">
            {rows.map((r, index) => {
              const s = r.summary;
              const future = r.timing === "future";
              const segments = SERIES.map((x) => ({ ...x, cents: s.expenses.bySource[x.key] })).filter((x) => x.cents > 0);
              const isHover = hover === index;
              return (
                <button
                  key={r.month}
                  type="button"
                  onMouseEnter={() => setHover(index)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(index)}
                  onBlur={() => setHover(null)}
                  onClick={() => navigate(r.month === now ? "/mes" : `/mes/${r.month}`)}
                  aria-label={`${monthShort(r.month)}: contas ${formatBRL(s.expenses.plannedCents)}, salário ${formatBRL(s.salary.plannedCents)}`}
                  className={cn("relative flex h-full flex-1 flex-col justify-end rounded-[6px] transition-colors", isHover && "bg-sunk")}
                >
                  {/* stacked segments, 2px surface gap between them */}
                  <div
                    className={cn("mx-auto flex w-full max-w-[34px] origin-bottom animate-[grow-up_600ms_cubic-bezier(.2,.8,.2,1)_both] flex-col-reverse gap-[2px]", future && "opacity-60")}
                    style={{ height: pct(s.expenses.plannedCents), animationDelay: `${index * 30}ms` }}
                  >
                    {segments.map((seg, i) => (
                      <div
                        key={seg.key}
                        className={cn("w-full", i === segments.length - 1 && "rounded-t-[4px]")}
                        style={{ flexGrow: seg.cents, flexBasis: 0, minHeight: 2, background: seg.color }}
                      />
                    ))}
                  </div>
                  {/* salary tick */}
                  {s.salary.plannedCents > 0 && (
                    <span className="pointer-events-none absolute inset-x-0.5 h-[2px] rounded-full bg-ink" style={{ bottom: pct(s.salary.plannedCents) }} aria-hidden />
                  )}
                  {isHover && (
                    <div
                      role="tooltip"
                      className={cn(
                        "pointer-events-none absolute bottom-full z-10 mb-2 w-52 rounded-[10px] border border-rule bg-paper p-3 text-left shadow-lg",
                        index < rows.length / 2 ? "left-0" : "right-0",
                      )}
                    >
                      <p className="mb-1.5 text-[12px] font-[620] text-ink">
                        {monthShort(r.month)} {future && <span className="font-[450] text-faint">· previsão</span>}
                      </p>
                      {SERIES.map((x) => (
                        <p key={x.key} className="flex items-center justify-between gap-3 text-[12px] text-muted">
                          <span className="flex items-center gap-1.5">
                            <span className="size-2 rounded-[2px]" style={{ background: x.color }} aria-hidden />
                            {x.label}
                          </span>
                          <span className="num text-ink">{formatBRL(s.expenses.bySource[x.key])}</span>
                        </p>
                      ))}
                      <div className="mt-1.5 border-t border-rule pt-1.5 text-[12px]">
                        <p className="flex justify-between text-muted">
                          Contas <span className="num text-ink">{formatBRL(s.expenses.plannedCents)}</span>
                        </p>
                        <p className="flex justify-between text-muted">
                          Entrou <span className="num text-ink">{formatBRL(s.incomeCents ?? s.salary.plannedCents)}</span>
                        </p>
                        <p className="flex justify-between font-[560] text-ink">
                          {s.balanceCents < 0 ? "Falta" : "Sobra"} <span className={cn("num", s.balanceCents < 0 ? "text-late" : "text-paid")}>{formatBRL(Math.abs(s.balanceCents))}</span>
                        </p>
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        {/* x axis */}
        <div className="mt-2 flex gap-1.5 sm:gap-2.5" aria-hidden>
          {rows.map((r) => (
            <span key={r.month} className={cn("flex-1 text-center text-[11px] tabular-nums", r.month === now ? "font-[650] text-accent" : "text-faint")}>
              {monthShort(r.month).split("/")[0]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, hint, tone }) {
  return (
    <div className="sheet px-5 py-4">
      <p className="label">{label}</p>
      <p className={cn("display mt-1 text-[24px]", tone === "late" && "text-late", tone === "paid" && "text-paid")}>{value}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
    </div>
  );
}

const WINDOWS = [
  { key: "now", label: "Agora" },
  { key: "closed", label: "Mês fechado" },
  { key: "future", label: "Previsão" },
];

/**
 * Reports in three windows, each with one goal:
 * - Agora: the running month — how much can still be spent (no score).
 * - Mês fechado: final score of a month that ended, with its breakdown.
 * - Próximos meses: forecast of salary and bills (no score).
 * Nothing before the month the user started using the app.
 */
export function ReportsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const accounts = useApi("/accounts");
  const reserveCents = accounts.meta?.reserveCents ?? 0;
  const scoreOf = (summary) => monthScore(summary, user?.budget, reserveCents);
  const [view, setView] = useState("now");
  const now = currentMonth();
  const start = user?.startMonth && user.startMonth <= now ? user.startMonth : now;
  const lastShown = shiftMonth(now, 11) < shiftMonth(start, 23) ? shiftMonth(now, 11) : shiftMonth(start, 23);
  const { data: rows, error, loading, reload } = useApi("/months", { from: start, to: lastShown });

  const nowRow = rows?.find((r) => r.month === now);
  const closed = (rows ?? []).filter((r) => r.month < now);
  const [closedIndex, setClosedIndex] = useState(null); // null = the last closed month
  const shownClosed = closed.length ? closed[closedIndex ?? closed.length - 1] : null;
  const shownIndex = closedIndex ?? closed.length - 1;

  const ahead = (rows ?? []).filter((r) => r.month >= now);
  const committed = ahead.filter((r) => r.month > now).reduce((t, r) => t + r.summary.expenses.bySource.cards + r.summary.expenses.bySource.loans, 0);
  const negatives = ahead.filter((r) => r.summary.salary.plannedCents > 0 && r.summary.balanceCents < 0);
  const worst = ahead.reduce((w, r) => (!w || r.summary.balanceCents < w.summary.balanceCents ? r : w), null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Relatórios" title="Como estão as contas" description="O mês de agora, a nota dos meses que já fecharam e a previsão dos próximos." />

      <div role="tablist" aria-label="Janelas" className="-mt-2 grid grid-cols-3 gap-1 rounded-[12px] bg-sunk p-1">
        {WINDOWS.map((w) => (
          <button
            key={w.key}
            type="button"
            role="tab"
            aria-selected={view === w.key}
            onClick={() => setView(w.key)}
            className={cn("rounded-[9px] px-2 py-2 text-[13px] transition-colors sm:text-[14px]", view === w.key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
          >
            {w.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !rows ? (
        <Skeleton className="h-96" />
      ) : view === "now" ? (
        nowRow && <NowCard summary={nowRow.summary} result={scoreOf(nowRow.summary)} />
      ) : view === "closed" ? (
        shownClosed ? (
          <>
            <ScoreCard
              month={shownClosed.month}
              result={scoreOf(shownClosed.summary)}
              onPrev={shownIndex > 0 ? () => setClosedIndex(shownIndex - 1) : undefined}
              onNext={shownIndex < closed.length - 1 ? () => setClosedIndex(shownIndex + 1) : undefined}
            />
            <section className="sheet overflow-hidden">
              <p className="px-4 py-3 text-[15px] font-[600]">Meses fechados</p>
              <ul className="divide-y divide-rule border-t border-rule">
                {[...closed].reverse().map((r) => {
                  const sc = scoreOf(r.summary);
                  const index = closed.indexOf(r);
                  return (
                    <li key={r.month}>
                      <button type="button" onClick={() => setClosedIndex(index)} className={cn("flex w-full items-center justify-between px-4 py-3 text-left hover:bg-sunk", index === shownIndex && "bg-accent-soft")}>
                        <span className="text-[14px]">{monthShort(r.month)}</span>
                        <span className="flex items-center gap-4">
                          <span className={cn("num text-[13px]", r.summary.balanceCents < 0 ? "text-late" : "text-paid")}>{formatBRL(r.summary.balanceCents)}</span>
                          <span className="num w-10 text-right text-[15px] font-[650]">{sc ? sc.score.toFixed(1).replace(".", ",") : "—"}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        ) : (
          <section className="sheet px-5 py-6">
            <p className="text-[15px] font-[600]">Ainda não tem mês fechado</p>
            <p className="mt-1 text-[13.5px] text-muted">
              A primeira nota sai quando {monthShort(now)} acabar, em 1º de {monthShort(shiftMonth(now, 1))}. Até lá, acompanhe o mês em “Agora”.
            </p>
          </section>
        )
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="Já comprometido" value={formatBRL(committed)} hint="cartões e empréstimos nos próximos meses" />
            <Tile
              label="Meses no vermelho"
              value={String(negatives.length)}
              hint={negatives.length ? negatives.map((r) => monthShort(r.month)).slice(0, 4).join(", ") : "o que entra cobre as contas"}
              tone={negatives.length ? "late" : "paid"}
            />
            <Tile
              label="Mês mais apertado"
              value={worst ? monthShort(worst.month) : "—"}
              hint={worst ? `${worst.summary.balanceCents < 0 ? "falta" : "sobra"} ${formatBRL(Math.abs(worst.summary.balanceCents))}` : undefined}
              tone={worst && worst.summary.balanceCents < 0 ? "late" : undefined}
            />
          </div>

          <section className={cn("sheet px-4 py-5 sm:px-6", SERIES_VARS)}>
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-[15px] font-[620]">Contas previstas × salário</h2>
              <Legend />
            </div>
            <BillsChart rows={ahead} />
            <p className="mt-3 text-[12px] text-faint">Barras mais claras são previsão. Toque em um mês para abrir.</p>
          </section>

          {/* Table view — the same numbers, readable without color */}
          <section className={cn("sheet overflow-hidden", SERIES_VARS)}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-[13.5px]">
                <thead>
                  <tr className="border-b border-rule bg-sunk/50 text-left">
                    <th className="label px-4 py-2 font-[600]">Mês</th>
                    <th className="label px-3 py-2 text-right font-[600]">Salário</th>
                    {SERIES.map((x) => (
                      <th key={x.key} className="label px-3 py-2 text-right font-[600]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2 rounded-[2px]" style={{ background: x.color }} aria-hidden />
                          {x.label}
                        </span>
                      </th>
                    ))}
                    <th className="label px-3 py-2 text-right font-[600]">Contas</th>
                    <th className="label px-4 py-2 text-right font-[600]">Saldo previsto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {ahead.map((r) => {
                    const sm = r.summary;
                    return (
                      <tr
                        key={r.month}
                        onClick={() => navigate(r.month === now ? "/mes" : `/mes/${r.month}`)}
                        className={cn("cursor-pointer transition-colors hover:bg-highlight-soft", r.month === now && "bg-accent-soft/60")}
                      >
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={cn("font-[540]", r.month === now && "text-accent")}>{monthShort(r.month)}</span>
                          {r.month === now && <span className="ml-2 text-[11px] text-faint">agora</span>}
                        </td>
                        <td className="num px-3 py-2.5 text-right">{formatBRL(sm.salary.plannedCents)}</td>
                        {SERIES.map((x) => (
                          <td key={x.key} className={cn("num px-3 py-2.5 text-right", !sm.expenses.bySource[x.key] && "text-faint")}>
                            {formatBRL(sm.expenses.bySource[x.key])}
                          </td>
                        ))}
                        <td className="num px-3 py-2.5 text-right font-[600]">{formatBRL(sm.expenses.plannedCents)}</td>
                        <td className={cn("num px-4 py-2.5 text-right font-[600]", sm.balanceCents < 0 ? "text-late" : "text-paid")}>{formatBRL(sm.balanceCents)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
