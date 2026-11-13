import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { useNavigate } from "react-router";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { formatBRL, formatBRLCompact } from "@/lib/money";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";
import { monthScore } from "@/lib/score";
import { useCategories } from "@/lib/categories";
import { useApi } from "@/lib/use-api";
import { cashSoFar, runningBalance, SERIES, SERIES_VARS } from "./insights";
import { NowCard } from "./NowCard";
import { SpendingWindow } from "./SpendingWindow";
import { ByAccount, Commitments, CompareMonths, DailySpending, DebtsOverview, Metrics, Punctuality, SpendingBreakdown, Subscriptions, TopSpending, Upcoming } from "./ReportBlocks";
import { ScoreCard } from "./ScoreCard";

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
    <div className="sheet px-4 py-4 sm:px-5">
      <p className="label">{label}</p>
      <p className={cn("display mt-1 text-[20px] sm:text-[24px]", tone === "late" && "text-late", tone === "paid" && "text-paid")}>{value}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
    </div>
  );
}

const WINDOWS = [
  { key: "now", label: "Agora", hash: "agora" },
  { key: "spending", label: "Gastos", hash: "gastos" },
  { key: "closed", label: "Mês fechado", short: "Fechado", hash: "fechado" },
  { key: "future", label: "Previsão", hash: "previsao" },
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
  const { list: categories } = useCategories("EXPENSE");
  const reserveCents = accounts.meta?.reserveCents ?? 0;
  const scoreOf = (summary) => monthScore(summary, user?.budget, reserveCents);
  // #fechado / #previsao open a window directly.
  const [view, setView] = useState(() => WINDOWS.find((w) => `#${w.hash}` === window.location.hash)?.key ?? "now");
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
  const nextMonths = ahead.filter((r) => r.month > now);
  const avgBills = nextMonths.length ? Math.round(nextMonths.reduce((t, r) => t + r.summary.expenses.plannedCents, 0) / nextMonths.length) : 0;
  const running = runningBalance(ahead);

  // Lines of the month on screen (Agora = this month, Mês fechado = the one chosen).
  const detailMonth = view === "now" ? now : view === "closed" ? shownClosed?.month : null;
  const detail = useApi(detailMonth ? `/months/${detailMonth}` : null);
  const items = detailMonth && detail.data?.month === detailMonth ? detail.data.items : null;
  const cards = useApi(view === "future" ? "/cards" : null);
  const loans = useApi(view === "future" ? "/loans" : null);
  const debts = useApi(view === "future" ? "/debts" : null);

  const closedScores = closed.map((r) => scoreOf(r.summary)).filter(Boolean);
  const detailBlocks = (month, isCurrent) =>
    items ? (
      <div className="grid items-start gap-4 md:grid-cols-2">
        {isCurrent && <Upcoming items={items} carryOver={detail.data.carryOver} />}
        <SpendingBreakdown items={items} summary={(isCurrent ? nowRow : shownClosed).summary} categories={categories} />
        <TopSpending items={items} />
        <DailySpending items={items} month={month} isCurrent={isCurrent} />
        {!isCurrent && <Punctuality items={items} />}
        <ByAccount items={items} accounts={accounts.data ?? []} />
      </div>
    ) : (
      <Skeleton className="h-64" />
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Relatórios" title="Como estão as contas" description="O mês de agora, para onde vai o dinheiro, a nota dos meses que fecharam e a previsão dos próximos." />

      <div role="tablist" aria-label="Janelas" className="-mt-2 grid grid-cols-4 gap-1 rounded-[12px] bg-sunk p-1">
        {WINDOWS.map((w) => (
          <button
            key={w.key}
            type="button"
            role="tab"
            aria-selected={view === w.key}
            onClick={() => {
              setView(w.key);
              window.history.replaceState(null, "", `#${w.hash}`);
            }}
            className={cn("rounded-[9px] px-2 py-2 text-[13px] transition-colors sm:text-[14px]", view === w.key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
          >
            {w.short ? (
              <>
                <span className="sm:hidden">{w.short}</span>
                <span className="hidden sm:inline">{w.label}</span>
              </>
            ) : (
              w.label
            )}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !rows ? (
        <Skeleton className="h-96" />
      ) : view === "spending" ? (
        <SpendingWindow start={start} now={now} categories={categories} />
      ) : view === "now" ? (
        nowRow && (
          <>
            <NowCard summary={nowRow.summary} result={scoreOf(nowRow.summary)} />
            <NowMetrics summary={nowRow.summary} />
            {detailBlocks(now, true)}
          </>
        )
      ) : view === "closed" ? (
        shownClosed ? (
          <>
            <ScoreCard
              month={shownClosed.month}
              result={scoreOf(shownClosed.summary)}
              onPrev={shownIndex > 0 ? () => setClosedIndex(shownIndex - 1) : undefined}
              onNext={shownIndex < closed.length - 1 ? () => setClosedIndex(shownIndex + 1) : undefined}
            />
            <ClosedMetrics summary={shownClosed.summary} result={scoreOf(shownClosed.summary)} />
            {shownIndex > 0 && <CompareMonths current={shownClosed} previous={closed[shownIndex - 1]} scoreOf={scoreOf} />}
            {detailBlocks(shownClosed.month, false)}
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
              {closed.length > 1 && (
                <div className="flex items-center justify-between border-t border-rule bg-sunk px-4 py-3 text-[13px]">
                  <span className="text-muted">Média de {closed.length} meses</span>
                  <span className="flex items-center gap-4">
                    <span className="num">{formatBRL(Math.round(closed.reduce((t, r) => t + r.summary.balanceCents, 0) / closed.length))}</span>
                    <span className="num w-10 text-right text-[15px] font-[650]">
                      {closedScores.length ? (closedScores.reduce((t, x) => t + x.score, 0) / closedScores.length).toFixed(1).replace(".", ",") : "—"}
                    </span>
                  </span>
                </div>
              )}
            </section>
          </>
        ) : (
          <section className="sheet px-5 py-6">
            <p className="text-[15px] font-[600]">Ainda não tem mês fechado</p>
            <p className="mt-1 text-[13.5px] text-muted">
              A primeira nota sai quando {monthShort(now)} acabar, em 1º de {monthShort(shiftMonth(now, 1))}. Até lá, acompanhe o mês em “Agora”.
            </p>
            <p className="mt-3 text-[13px] text-muted">Quando fechar, aqui aparecem: a nota, entrou × saiu, quanto sobrou, para onde foi o dinheiro, os maiores gastos, a pontualidade das contas e a comparação com o mês anterior.</p>
          </section>
        )
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
            <Tile label="Contas por mês" value={formatBRL(avgBills)} hint={`média de ${nextMonths.length} meses à frente`} />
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
              <table className="w-full min-w-[820px] text-[13.5px] whitespace-nowrap">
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
                    <th className="label px-3 py-2 text-right font-[600]">Saldo previsto</th>
                    <th className="label px-4 py-2 text-right font-[600]">Acumulado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {ahead.map((r, i) => {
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
                        <td className={cn("num px-3 py-2.5 text-right font-[600]", sm.balanceCents < 0 ? "text-late" : "text-paid")}>{formatBRL(sm.balanceCents)}</td>
                        <td className={cn("num px-4 py-2.5 text-right", running[i] < 0 ? "text-late" : "text-muted")}>{formatBRL(running[i])}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-rule px-4 py-2 text-[11.5px] text-faint">Acumulado: soma do saldo previsto mês a mês, a partir de {monthShort(now)}.</p>
          </section>

          <div className="grid items-start gap-4 md:grid-cols-2">
            {cards.data && loans.data ? <Commitments cards={cards.data} loans={loans.data} from={shiftMonth(now, 1)} /> : <Skeleton className="h-40" />}
            {cards.data && <Subscriptions cards={cards.data} />}
            {debts.data && <DebtsOverview debts={debts.data} totals={debts.meta?.totals} />}
          </div>
        </>
      )}
    </div>
  );
}

/** Agora: what already came in and went out, and what is still open. */
function NowMetrics({ summary }) {
  const cash = cashSoFar(summary);
  const e = summary.expenses;
  return (
    <Metrics
      label="O mês até hoje"
      items={[
        { label: "Entrou até hoje", value: formatBRL(cash.inCents), hint: `de ${formatBRL(summary.incomeCents)} no mês`, tone: "paid" },
        { label: "Já saiu", value: formatBRL(cash.outCents), hint: `${e.paidCount} de ${e.count} contas pagas` },
        {
          label: "Falta pagar",
          value: formatBRL(e.remainingCents),
          hint: summary.overdueCount ? `${summary.overdueCount} atrasada${summary.overdueCount > 1 ? "s" : ""}` : summary.dueSoonCount ? `${summary.dueSoonCount} vence${summary.dueSoonCount > 1 ? "m" : ""} em 3 dias` : "nada atrasado",
          hintTone: summary.overdueCount ? "late" : undefined,
        },
        { label: "Entrou − saiu", value: formatBRL(cash.netCents), hint: "só o que já foi marcado", tone: cash.netCents < 0 ? "late" : undefined },
      ]}
    />
  );
}

/** Mês fechado: the month in four numbers. */
function ClosedMetrics({ summary, result }) {
  const extra = summary.extras.receivedCents + summary.loansReceived.receivedCents;
  return (
    <Metrics
      label="O mês em números"
      items={[
        { label: "Entrou", value: formatBRL(summary.incomeCents), hint: extra ? `${formatBRL(extra)} além do salário` : "só salário", tone: "paid" },
        { label: "Contas", value: formatBRL(summary.expenses.plannedCents), hint: `${summary.expenses.count} contas` },
        { label: summary.balanceCents < 0 ? "Faltou" : "Sobrou", value: formatBRL(Math.abs(summary.balanceCents)), tone: summary.balanceCents < 0 ? "late" : "paid" },
        result
          ? { label: "Guardou", value: `${Math.round(Math.max(result.rates.saved, 0) * 100)}%`, hint: `meta: ${result.budget.savingsPct}% do que entrou` }
          : { label: "Guardou", value: "—", hint: "sem entradas no mês" },
      ]}
    />
  );
}
