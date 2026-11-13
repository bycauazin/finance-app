import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";
import { monthScore } from "@/lib/score";
import { useCategories } from "@/lib/categories";
import { useApi } from "@/lib/use-api";
import { byAccount, byCategory, cardSubscriptions, cashSoFar, commitmentsEnding, runningBalance, spendingLines, upcomingBills } from "./insights";
import { ForecastList } from "./Forecast";
import { NowCard } from "./NowCard";
import { SpendingWindow } from "./SpendingWindow";
import {
  Balanced,
  ByAccount,
  Commitments,
  CompareMonths,
  DailySpending,
  DebtsOverview,
  Metrics,
  Punctuality,
  SpendingBreakdown,
  Subscriptions,
  TopSpending,
  Upcoming,
} from "./ReportBlocks";
import { ScoreCard } from "./ScoreCard";

function Tile({ label, value, hint, tone }) {
  return (
    <div className="sheet px-4 py-4 sm:px-5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cn("display mt-1 text-[22px] sm:text-[26px]", tone === "late" && "text-late", tone === "paid" && "text-paid")}>{value}</p>
      {hint && <p className="mt-1 text-[13px] leading-snug text-muted">{hint}</p>}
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
  // Forecast = the months after this one (this month is in “Agora”, with the account balance).
  const nextMonths = ahead.filter((r) => r.month > now);
  const negatives = nextMonths.filter((r) => r.summary.salary.plannedCents > 0 && r.summary.balanceCents < 0);
  const worst = nextMonths.reduce((w, r) => (!w || r.summary.balanceCents < w.summary.balanceCents ? r : w), null);
  const avgBills = nextMonths.length ? Math.round(nextMonths.reduce((t, r) => t + r.summary.expenses.plannedCents, 0) / nextMonths.length) : 0;
  const running = runningBalance(nextMonths);

  // Lines of the month on screen (Agora = this month, Mês fechado = the one chosen).
  const detailMonth = view === "now" ? now : view === "closed" ? shownClosed?.month : null;
  const detail = useApi(detailMonth ? `/months/${detailMonth}` : null);
  const items = detailMonth && detail.data?.month === detailMonth ? detail.data.items : null;
  const cards = useApi(view === "future" ? "/cards" : null);
  const loans = useApi(view === "future" ? "/loans" : null);
  const debts = useApi(view === "future" ? "/debts" : null);

  const closedScores = closed.map((r) => scoreOf(r.summary)).filter(Boolean);
  const detailBlocks = (month, isCurrent) => {
    if (!items) return <Skeleton className="h-64" />;
    // Estimated heights (px) so the two columns end together.
    const lines = spendingLines(items);
    const upcoming = upcomingBills(items, detail.data.carryOver, 6).length;
    const groups = byCategory(lines, categories).length;
    const paidFrom = byAccount(items, accounts.data ?? []).length;
    return (
      <Balanced
        blocks={[
          isCurrent && { key: "upcoming", h: 90 + Math.max(upcoming, 1) * 58, node: <Upcoming items={items} carryOver={detail.data.carryOver} /> },
          { key: "where", h: 140 + groups * 52, node: <SpendingBreakdown items={items} summary={(isCurrent ? nowRow : shownClosed).summary} categories={categories} /> },
          { key: "top", h: 90 + Math.min(lines.length, 5) * 58, node: <TopSpending items={items} categories={categories} /> },
          { key: "daily", h: 305, node: <DailySpending items={items} month={month} isCurrent={isCurrent} /> },
          !isCurrent && { key: "punctual", h: 150, node: <Punctuality items={items} /> },
          paidFrom > 0 && { key: "accounts", h: 95 + paidFrom * 48, node: <ByAccount items={items} accounts={accounts.data ?? []} /> },
        ].filter(Boolean)}
      />
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Relatórios"
        title="Como estão as contas"
        description="O mês de agora, para onde vai o dinheiro, a nota dos meses que fecharam e a previsão dos próximos."
      />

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
            className={cn(
              "rounded-[9px] px-2 py-2 text-[13px] transition-colors sm:text-[14px]",
              view === w.key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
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

      <div key={view} className="report-in flex flex-col gap-4">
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
                <p className="px-4 pt-4 pb-3 text-[16px] font-[650] md:px-5">Meses fechados</p>
                <ul className="divide-y divide-rule border-t border-rule">
                  {[...closed].reverse().map((r) => {
                    const sc = scoreOf(r.summary);
                    const index = closed.indexOf(r);
                    return (
                      <li key={r.month}>
                        <button
                          type="button"
                          onClick={() => setClosedIndex(index)}
                          className={cn("flex w-full items-center justify-between px-4 py-3 text-left hover:bg-sunk", index === shownIndex && "bg-accent-soft")}
                        >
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
              <p className="text-[16px] font-[650]">Ainda não tem mês fechado</p>
              <p className="mt-1 text-[13.5px] text-muted">
                A primeira nota sai quando {monthShort(now)} acabar, em 1º de {monthShort(shiftMonth(now, 1))}. Até lá, acompanhe o mês em “Agora”.
              </p>
              <p className="mt-3 text-[13px] text-muted">
                Quando fechar, aqui aparecem: a nota, entrou × saiu, quanto sobrou, para onde foi o dinheiro, os maiores gastos, a pontualidade das contas e a comparação com o mês
                anterior.
              </p>
            </section>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label="Já comprometido" value={formatBRL(committed)} hint="cartões e empréstimos nos próximos meses" />
              <Tile
                label="Meses no vermelho"
                value={String(negatives.length)}
                hint={
                  negatives.length
                    ? negatives
                        .map((r) => monthShort(r.month))
                        .slice(0, 4)
                        .join(", ")
                    : "o que entra cobre as contas"
                }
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

            <ForecastList rows={nextMonths} now={now} running={running} />

            {cards.data && loans.data ? (
              <Balanced
                blocks={[
                  {
                    key: "commitments",
                    h: 95 + commitmentsEnding(cards.data, loans.data, shiftMonth(now, 1)).length * 58,
                    node: commitmentsEnding(cards.data, loans.data, shiftMonth(now, 1)).length > 0 && (
                      <Commitments cards={cards.data} loans={loans.data} from={shiftMonth(now, 1)} />
                    ),
                  },
                  {
                    key: "subs",
                    h: 95 + cardSubscriptions(cards.data).list.length * 58,
                    node: cardSubscriptions(cards.data).list.length > 0 && <Subscriptions cards={cards.data} />,
                  },
                  {
                    key: "debts",
                    h: 95 + (debts.data ?? []).filter((d) => !d.isSettled).length * 58,
                    node: (debts.data ?? []).some((d) => !d.isSettled) && <DebtsOverview debts={debts.data} totals={debts.meta?.totals} />,
                  },
                ]}
              />
            ) : (
              <Skeleton className="h-40" />
            )}
          </>
        )}
      </div>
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
          hint: summary.overdueCount
            ? `${summary.overdueCount} atrasada${summary.overdueCount > 1 ? "s" : ""}`
            : summary.dueSoonCount
              ? `${summary.dueSoonCount} vence${summary.dueSoonCount > 1 ? "m" : ""} em 3 dias`
              : "nada atrasado",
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
