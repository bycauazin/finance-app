import {
  CreditCard,
  HandCoins,
  Lock,
  Receipt,
  Repeat,
  ShoppingBag,
  TriangleAlert,
  TrendingDown,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { PageHeader } from "@/components/ui/Layout";
import { RailSection } from "@/components/ui/SectionRail";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { monthLeftover } from "@/lib/amounts";
import { useCategories } from "@/lib/categories";
import { formatBRL } from "@/lib/money";
import { monthLeft } from "@/lib/month-left";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";
import { DEFAULT_BUDGET, monthScore } from "@/lib/score";
import { useApi } from "@/lib/use-api";
import { ClosedMonths, LeftChart } from "./ClosedMonths";
import { ForecastList } from "./Forecast";
import {
  byAccount,
  byCategory,
  cardInvoices,
  categoryChange,
  monthSubscriptions,
  repeatedByCategory,
  cardOneOffLines,
  spendingLines,
  upcomingBills,
} from "./insights";
import { NowCard } from "./NowCard";
import {
  Balanced,
  ByAccount,
  Commitments,
  DailySpending,
  Metrics,
  TopSpending,
  Upcoming,
  WhereItGoes,
} from "./ReportBlocks";
import { listH } from "./report-utils";
import {
  CardInvoices,
  RepeatedSpending,
  Subscriptions,
  UncategorizedNotice,
} from "./SpendingBlocks";

function Tile({ icon: Icon, label, value, hint, tone }) {
  return (
    <div className="sheet px-4 py-4 sm:px-5">
      <p className="flex items-center gap-1.5 text-[13px] text-muted">
        {Icon && (
          <Icon
            className={cn(
              "size-[18px] shrink-0",
              tone === "late"
                ? "text-late"
                : tone === "paid"
                  ? "text-paid"
                  : "text-accent",
            )}
            aria-hidden
          />
        )}
        {label}
      </p>
      <p
        className={cn(
          "display mt-1 text-[22px] sm:text-[26px]",
          tone === "late" && "text-late",
          tone === "paid" && "text-paid",
        )}
      >
        {value}
      </p>
      {hint && (
        <p className="mt-1 text-[13px] leading-snug text-muted">{hint}</p>
      )}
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
 * - Mês fechado: score and numbers of the months that ended (one or several summed), punctuality, comparison.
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
  const [view, setView] = useState(
    () =>
      WINDOWS.find((w) => `#${w.hash}` === window.location.hash)?.key ?? "now",
  );
  const now = currentMonth();
  const start =
    user?.startMonth && user.startMonth <= now ? user.startMonth : now;
  const lastShown =
    shiftMonth(now, 11) < shiftMonth(start, 23)
      ? shiftMonth(now, 11)
      : shiftMonth(start, 23);
  const {
    data: rows,
    error,
    loading,
    reload,
  } = useApi("/months", { from: start, to: lastShown });

  const nowRow = rows?.find((r) => r.month === now);
  const closed = (rows ?? []).filter((r) => r.month < now);
  // No month closed yet: "Mês fechado" shows this month so far (until today), so it needs this month's lines.
  const preview = !closed.length && Boolean(nowRow);

  // Forecast = the months after this one (this month is in “Agora”, with the account balance).
  const nextMonths = (rows ?? []).filter((r) => r.month > now);
  // Cards and loans still to pay ahead (what was already paid ahead on an invoice is not "comprometido" anymore).
  const committed = nextMonths.reduce(
    (t, r) =>
      t +
      r.summary.expenses.bySource.cards +
      r.summary.expenses.bySource.loans -
      (r.summary.expenses.advancedCents ?? 0),
    0,
  );
  const negatives = nextMonths.filter(
    (r) => r.summary.salary.plannedCents > 0 && monthLeftover(r.summary) < 0,
  );
  const worst = nextMonths.reduce(
    (w, r) =>
      !w || monthLeftover(r.summary) < monthLeftover(w.summary) ? r : w,
    null,
  );

  // Lines of this month (Agora, or the Mês fechado preview), and of the month before it.
  const detailMonth =
    view === "now" || (view === "closed" && preview) ? now : null;
  const detail = useApi(detailMonth ? `/months/${detailMonth}` : null);
  const items =
    detailMonth && detail.data?.month === detailMonth
      ? detail.data.items
      : null;
  const prevMonth = detailMonth ? shiftMonth(detailMonth, -1) : null;
  const before = useApi(
    prevMonth && prevMonth >= start ? `/months/${prevMonth}` : null,
  );
  const prevItems =
    prevMonth && before.data?.month === prevMonth ? before.data.items : null;
  const cards = useApi("/cards");
  const loans = useApi(view === "future" ? "/loans" : null);

  /**
   * Agora: everything about this month's money out — bills by group with how
   * many are paid, where the money goes, patterns, what is still to pay,
   * subscriptions, which account pays. (Mês fechado only scores how a month went.)
   */
  const monthBlocks = (month, summary) => {
    if (!items) return <Skeleton className="h-64" />;
    const lines = spendingLines(items);
    const rowsByCategory = byCategory(lines, categories);
    const change = prevItems
      ? categoryChange(
          rowsByCategory,
          byCategory(spendingLines(prevItems), categories),
        )
      : null;
    const upcoming = upcomingBills(items, detail.data.carryOver, 50).length;
    const paidFrom = byAccount(items, accounts.data ?? []).length;
    const repeated = repeatedByCategory(
      [...lines, ...cardOneOffLines(cards.data ?? [], month)],
      categories,
    );
    const subs = monthSubscriptions(items, categories);
    const invoices = cardInvoices(items);
    return (
      <>
        <RailSection label="Contas do mês" icon="receipt">
          <OutMetrics summary={summary} />
        </RailSection>
        <UncategorizedNotice lines={lines} month={month} isCurrent />
        <RailSection label="Para onde foi" icon="pie">
          <WhereItGoes
            rows={rowsByCategory}
            change={change}
            total={lines.reduce((t, l) => t + l.amountCents, 0)}
          />
        </RailSection>
        {invoices.length > 0 && (
          <RailSection label="Cartões" icon="card">
            <CardInvoices cards={invoices} lines={lines} />
          </RailSection>
        )}
        <RailSection label="Dia a dia" icon="calendar">
          <DailySpending
            items={items}
            month={month}
            isCurrent
            cards={cards.data ?? []}
          />
        </RailSection>
        {/* Estimated heights (px) so the two columns end together. */}
        <RailSection label="Detalhes do mês" icon="list">
          <Balanced
            blocks={[
              {
                key: "upcoming",
                h: 70 + listH(Math.max(upcoming, 1), 58),
                node: (
                  <Upcoming items={items} carryOver={detail.data.carryOver} />
                ),
              },
              {
                key: "top",
                h: 110 + Math.min(lines.length, 5) * 58,
                node: <TopSpending items={items} categories={categories} />,
              },
              {
                key: "repeated",
                h: 95 + listH(Math.max(repeated.length, 1), 60),
                node: <RepeatedSpending rows={repeated} />,
              },
              {
                key: "subs",
                h: 95 + listH(Math.max(subs.list.length, 1), 58),
                node: <Subscriptions subs={subs} />,
              },
              paidFrom > 0 && {
                key: "accounts",
                h: 95 + paidFrom * 48,
                node: (
                  <ByAccount items={items} accounts={accounts.data ?? []} />
                ),
              },
            ]}
          />
        </RailSection>
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Relatórios"
        title="Como estão as contas"
        description="O mês de agora e para onde vai o dinheiro, a nota dos meses que fecharam e a previsão dos próximos."
      />

      <div
        role="tablist"
        aria-label="Janelas"
        className="-mt-2 grid grid-cols-3 gap-1 rounded-sm bg-sunk p-1"
      >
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
              "rounded-sm px-2 py-2 text-[13px] transition-colors sm:text-[14px]",
              view === w.key
                ? "bg-paper font-[600] text-ink shadow-sm"
                : "text-muted hover:text-ink",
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
              <RailSection label="Agora" icon="wallet">
                <NowCard
                  live={monthLeft({
                    accounts: accounts.data,
                    summary: nowRow.summary,
                    carryOver: detail.data.carryOver,
                  })}
                  income={
                    nowRow.summary.salary.plannedCents +
                    (nowRow.summary.extras.plannedCents ?? nowRow.summary.extras.receivedCents)
                  }
                  budget={budget}
                  toPayCount={
                    upcomingBills(items, detail.data.carryOver, 999).length
                  }
                />
              </RailSection>
              {monthBlocks(now, nowRow.summary)}
            </>
          ) : (
            <Skeleton className="h-96" />
          ))
        ) : view === "closed" ? (
          <ClosedMonths
            closed={closed}
            nowRow={nowRow}
            nowItems={items}
            scoreOf={scoreOf}
          />
        ) : nextMonths.length ? (
          <>
            <RailSection label="Resumo da previsão" icon="gauge">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <div className="col-span-2 lg:col-span-1">
                  <Tile
                    icon={Lock}
                    label="Já comprometido"
                    value={formatBRL(committed)}
                    hint="cartões e empréstimos nos próximos meses"
                  />
                </div>
                <Tile
                  icon={TriangleAlert}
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
                  icon={TrendingDown}
                  label="Mês mais apertado"
                  value={worst ? monthShort(worst.month) : "—"}
                  hint={
                    worst
                      ? `${monthLeftover(worst.summary) < 0 ? "falta" : "sobra"} ${formatBRL(Math.abs(monthLeftover(worst.summary)))}`
                      : undefined
                  }
                  tone={
                    worst && monthLeftover(worst.summary) < 0
                      ? "late"
                      : undefined
                  }
                />
              </div>
            </RailSection>

            <RailSection label="Sobra prevista" icon="chart">
              <LeftChart
                title="Sobra prevista por mês"
                hint="o que já está marcado"
                rows={nowRow ? [nowRow, ...nextMonths] : nextMonths}
              />
            </RailSection>

            <RailSection label="Mês a mês" icon="range">
              <ForecastList rows={nextMonths} now={now} />
            </RailSection>

            <RailSection label="Já comprometido" icon="card">
              {cards.data && loans.data ? (
                <Commitments
                  cards={cards.data}
                  loans={loans.data}
                  from={shiftMonth(now, 1)}
                />
              ) : (
                <Skeleton className="h-40" />
              )}
            </RailSection>
          </>
        ) : (
          <section className="sheet px-5 py-6 text-[13.5px] text-muted">
            Nada marcado para os próximos meses ainda.
          </section>
        )}
      </div>
    </div>
  );
}

/** The month's bills in the same groups as Início: fixed, cards and loans, one-off. */
function OutMetrics({ summary }) {
  const e = summary.expenses;
  const src = e.bySource;
  const share = (v) =>
    e.plannedCents
      ? `${Math.round((v / e.plannedCents) * 100)}% das contas`
      : null;
  return (
    <Metrics
      label="Contas do mês por grupo"
      items={[
        {
          icon: Receipt,
          iconTone: "accent",
          label: "Contas do mês",
          wide: true,
          value: formatBRL(e.plannedCents),
          hint: `${e.paidCount} de ${e.count} pagas`,
          help: "Tudo o que sai no mês: contas fixas, faturas dos cartões, empréstimos e saídas avulsas.",
        },
        {
          icon: Repeat,
          label: "Contas fixas",
          value: formatBRL(src.recurring),
          hint: share(src.recurring),
          help: "Contas que se repetem todo mês, como aluguel, internet e faculdade.",
        },
        {
          icon: CreditCard,
          label: "Cartões",
          value: formatBRL(src.cards),
          hint: share(src.cards),
          help: "O valor das faturas dos cartões que vencem neste mês.",
        },
        {
          icon: HandCoins,
          label: "Empréstimos",
          value: formatBRL(src.loans),
          hint: share(src.loans),
          help: "As parcelas de empréstimos do mês. Empréstimo fica separado do cartão.",
        },
        {
          icon: ShoppingBag,
          label: "Saídas avulsas",
          value: formatBRL(src.oneOff),
          hint: share(src.oneOff),
          help: "Gastos de uma vez só pagos no Pix, débito ou dinheiro. O que foi no cartão entra na fatura.",
        },
      ]}
    />
  );
}
