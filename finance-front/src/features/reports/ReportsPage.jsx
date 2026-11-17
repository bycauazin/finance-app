import { ArrowDownLeft, CreditCard, PiggyBank, Receipt, Repeat, Scale, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { AreaChart } from "@/components/charts/charts";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { useCategories } from "@/lib/categories";
import { formatBRL, formatBRLCompact } from "@/lib/money";
import { monthLeft } from "@/lib/month-left";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";
import { DEFAULT_BUDGET, monthScore } from "@/lib/score";
import { useApi } from "@/lib/use-api";
import { ForecastList } from "./Forecast";
import { byAccount, byCategory, cardInvoices, categoryChange, monthSubscriptions, repeatedByCategory, spendingLines, upcomingBills } from "./insights";
import { NowCard } from "./NowCard";
import { Balanced, ByAccount, Commitments, CompareMonths, DailySpending, Metrics, Punctuality, TopSpending, Upcoming, WhereItGoes } from "./ReportBlocks";
import { listH } from "./report-utils";
import { ScoreCard } from "./ScoreCard";
import { CardInvoices, RepeatedSpending, Subscriptions, UncategorizedNotice } from "./SpendingBlocks";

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
  { key: "closed", label: "Mês fechado", short: "Fechado", hash: "fechado" },
  { key: "future", label: "Previsão", hash: "previsao" },
];

/**
 * Reports in three windows, each with one goal:
 * - Agora: the running month — how much can still be spent, where the money
 *   goes and the spending patterns (no score).
 * - Mês fechado: final score of a month that ended, with the same breakdown.
 * - Previsão: what is already scheduled for the coming months.
 * Nothing before the month the user started using the app.
 */
export function ReportsPage() {
  const { user } = useAuth();
  const accounts = useApi("/accounts");
  const { list: categories } = useCategories("EXPENSE");
  const reserveCents = accounts.meta?.reserveCents ?? 0;
  const budget = { ...DEFAULT_BUDGET, ...user?.budget };
  const scoreOf = (summary) => monthScore(summary, user?.budget, reserveCents);
  // #fechado / #previsao open a window directly (the old #gastos lives in Agora now).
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

  // Forecast = the months after this one (this month is in “Agora”, with the account balance).
  const nextMonths = (rows ?? []).filter((r) => r.month > now);
  const committed = nextMonths.reduce((t, r) => t + r.summary.expenses.bySource.cards + r.summary.expenses.bySource.loans, 0);
  const negatives = nextMonths.filter((r) => r.summary.salary.plannedCents > 0 && r.summary.balanceCents < 0);
  const worst = nextMonths.reduce((w, r) => (!w || r.summary.balanceCents < w.summary.balanceCents ? r : w), null);

  // Lines of the month on screen (Agora = this month, Mês fechado = the one chosen), and of the month before it.
  const detailMonth = view === "now" ? now : view === "closed" ? shownClosed?.month : null;
  const detail = useApi(detailMonth ? `/months/${detailMonth}` : null);
  const items = detailMonth && detail.data?.month === detailMonth ? detail.data.items : null;
  const prevMonth = detailMonth ? shiftMonth(detailMonth, -1) : null;
  const before = useApi(prevMonth && prevMonth >= start ? `/months/${prevMonth}` : null);
  const prevItems = prevMonth && before.data?.month === prevMonth ? before.data.items : null;
  const cards = useApi("/cards");
  const loans = useApi(view === "future" ? "/loans" : null);

  /**
   * Everything about one month's money out: groups, categories, patterns.
   * Agora (isCurrent) also shows what is about the present: bills by group with
   * how many are paid, what is still to pay, subscriptions running, which
   * account pays. Mês fechado keeps only how that month went.
   */
  const monthBlocks = (month, summary, isCurrent) => {
    if (!items) return <Skeleton className="h-64" />;
    const lines = spendingLines(items);
    const rowsByCategory = byCategory(lines, categories);
    const change = prevItems ? categoryChange(rowsByCategory, byCategory(spendingLines(prevItems), categories)) : null;
    const upcoming = upcomingBills(items, detail.data.carryOver, 50).length;
    const paidFrom = byAccount(items, accounts.data ?? []).length;
    const repeated = repeatedByCategory(lines, categories);
    const subs = monthSubscriptions(items, categories);
    const invoices = cardInvoices(items);
    return (
      <>
        {isCurrent && <OutMetrics summary={summary} />}
        {/* Closed month: full width, so the two lists below sit side by side with no gap */}
        {!isCurrent && <Punctuality items={items} />}
        <UncategorizedNotice lines={lines} month={month} isCurrent={isCurrent} />
        <WhereItGoes rows={rowsByCategory} change={change} total={lines.reduce((t, l) => t + l.amountCents, 0)} />
        {invoices.length > 0 && <CardInvoices cards={invoices} lines={lines} />}
        <DailySpending items={items} month={month} isCurrent={isCurrent} cards={cards.data ?? []} />
        {/* Estimated heights (px) so the two columns end together. */}
        <Balanced
          blocks={[
            isCurrent && { key: "upcoming", h: 70 + listH(Math.max(upcoming, 1), 58), node: <Upcoming items={items} carryOver={detail.data.carryOver} /> },
            { key: "top", h: 110 + Math.min(lines.length, 5) * 58, node: <TopSpending items={items} categories={categories} /> },
            { key: "repeated", h: 95 + listH(Math.max(repeated.length, 1), 60), node: <RepeatedSpending rows={repeated} /> },
            isCurrent && { key: "subs", h: 95 + listH(Math.max(subs.list.length, 1), 58), node: <Subscriptions subs={subs} /> },
            isCurrent && paidFrom > 0 && { key: "accounts", h: 95 + paidFrom * 48, node: <ByAccount items={items} accounts={accounts.data ?? []} /> },
          ]}
        />
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Relatórios" title="Como estão as contas" description="O mês de agora e para onde vai o dinheiro, a nota dos meses que fecharam e a previsão dos próximos." />

      <div role="tablist" aria-label="Janelas" className="-mt-2 grid grid-cols-3 gap-1 rounded-[12px] bg-sunk p-1">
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
        ) : view === "now" ? (
          nowRow &&
          (items && accounts.data ? (
            <>
              <NowCard
                live={monthLeft({ accounts: accounts.data, summary: nowRow.summary, carryOver: detail.data.carryOver })}
                income={nowRow.summary.salary.plannedCents + nowRow.summary.extras.receivedCents}
                budget={budget}
                toPayCount={upcomingBills(items, detail.data.carryOver, 999).length}
              />
              {monthBlocks(now, nowRow.summary, true)}
            </>
          ) : (
            <Skeleton className="h-96" />
          ))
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
              {closed.length > 1 && (
                <section className="sheet chart-anim overflow-hidden px-4 pt-4 pb-2 md:px-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[16px] font-[650]">Sobra por mês</p>
                    <p className="text-[12.5px] text-muted">toque num mês para abrir</p>
                  </div>
                  {/* Wide screens: up to 12 months; phones: the last 6 at a size that stays readable. */}
                  {[
                    { n: 12, width: 960, height: 190, className: "mt-2 hidden w-full sm:block" },
                    { n: 6, width: 360, height: 200, className: "mt-2 w-full sm:hidden" },
                  ].map((v) => {
                    const offset = Math.max(closed.length - v.n, 0);
                    return (
                      <AreaChart
                        key={v.n}
                        data={closed.slice(offset).map((r) => ({ m: monthShort(r.month).slice(0, 3), left: r.summary.balanceCents }))}
                        valueKey="left"
                        width={v.width}
                        height={v.height}
                        format={formatBRLCompact}
                        active={shownIndex - offset}
                        onPick={(i) => setClosedIndex(i + offset)}
                        className={v.className}
                      />
                    );
                  })}
                </section>
              )}
              {shownIndex > 0 && <CompareMonths current={shownClosed} previous={closed[shownIndex - 1]} scoreOf={scoreOf} />}
              {monthBlocks(shownClosed.month, shownClosed.summary, false)}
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
        ) : nextMonths.length ? (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="col-span-2 lg:col-span-1">
                <Tile label="Já comprometido" value={formatBRL(committed)} hint="cartões e empréstimos nos próximos meses" />
              </div>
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
            </div>

            <ForecastList rows={nextMonths} now={now} />

            {cards.data && loans.data ? <Commitments cards={cards.data} loans={loans.data} from={shiftMonth(now, 1)} /> : <Skeleton className="h-40" />}
          </>
        ) : (
          <section className="sheet px-5 py-6 text-[13.5px] text-muted">Nada marcado para os próximos meses ainda.</section>
        )}
      </div>
    </div>
  );
}

/** The month's bills in the same groups as Início: fixed, cards and loans, one-off. */
function OutMetrics({ summary }) {
  const e = summary.expenses;
  const src = e.bySource;
  const share = (v) => (e.plannedCents ? `${Math.round((v / e.plannedCents) * 100)}% das contas` : null);
  return (
    <Metrics
      label="Contas do mês por grupo"
      items={[
        { icon: Receipt, iconTone: "accent", label: "Contas do mês", value: formatBRL(e.plannedCents), hint: `${e.paidCount} de ${e.count} pagas`, help: "Tudo o que sai no mês: contas fixas, faturas dos cartões, empréstimos e saídas avulsas." },
        { icon: Repeat, label: "Contas fixas", value: formatBRL(src.recurring), hint: share(src.recurring), help: "Contas que se repetem todo mês, como aluguel, internet e faculdade." },
        {
          icon: CreditCard,
          label: "Cartões e empréstimos",
          value: formatBRL(src.cards + src.loans),
          hint: share(src.cards + src.loans),
          help: "O valor das faturas dos cartões que vencem neste mês, mais as parcelas de empréstimos do mês.",
        },
        { icon: ShoppingBag, label: "Saídas avulsas", value: formatBRL(src.oneOff), hint: share(src.oneOff), help: "Gastos de uma vez só pagos no Pix, débito ou dinheiro. O que foi no cartão entra na fatura." },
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
        { icon: ArrowDownLeft, label: "Entrou", value: formatBRL(summary.incomeCents), hint: extra ? `${formatBRL(extra)} além do salário` : "só salário", tone: "paid" },
        { icon: Receipt, iconTone: "accent", label: "Contas", value: formatBRL(summary.expenses.plannedCents), hint: `${summary.expenses.count} contas` },
        { icon: Scale, label: summary.balanceCents < 0 ? "Faltou" : "Sobrou", value: formatBRL(Math.abs(summary.balanceCents)), tone: summary.balanceCents < 0 ? "late" : "paid" },
        result
          ? { icon: PiggyBank, iconTone: "warn", label: "Guardou", value: `${Math.round(Math.max(result.rates.saved, 0) * 100)}%`, hint: `meta: ${result.budget.savingsPct}% do que entrou` }
          : { icon: PiggyBank, iconTone: "warn", label: "Guardou", value: "—", hint: "sem entradas no mês" },
      ]}
    />
  );
}
