import {
  ArrowDownLeft,
  CalendarCheck,
  ChartArea,
  ClipboardCheck,
  PiggyBank,
  Receipt,
  Scale,
  Table2,
} from "lucide-react";
import { useState } from "react";
import { AreaChart } from "@/components/charts/charts";
import { RailSection } from "@/components/ui/SectionRail";
import { Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { monthLeftover } from "@/lib/amounts";
import { formatDate, today } from "@/lib/dates";
import { formatBRL, formatBRLCompact } from "@/lib/money";
import { monthShort, shiftMonth } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { combineSummaries, itemsUntil, summarizeItems } from "./insights";
import { CompareMonths, Metrics, Punctuality, Section } from "./ReportBlocks";
import { ScoreCard } from "./ScoreCard";

const scoreText = (r) => (r ? r.score.toFixed(1).replace(".", ",") : "—");

/**
 * "Sobra por mês" as an area chart: up to 12 months on wide screens, the last
 * 6 on phones. `active` is the index highlighted; `onPick(i)` when one is tapped.
 */
export function LeftChart({
  rows,
  title = "Sobra por mês",
  hint,
  active,
  onPick,
}) {
  if (rows.length < 2) return null;
  return (
    <section className="sheet chart-anim overflow-hidden px-4 pt-4 pb-2 md:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-center gap-2 text-[16px] font-[650]">
          <ChartArea className="size-[19px] shrink-0 text-accent" aria-hidden />{" "}
          {title}
        </p>
        {hint && <p className="text-[12.5px] text-muted">{hint}</p>}
      </div>
      {[
        {
          n: 12,
          width: 960,
          height: 190,
          className: "mt-2 hidden w-full sm:block",
        },
        { n: 6, width: 360, height: 200, className: "mt-2 w-full sm:hidden" },
      ].map((v) => {
        const offset = Math.max(rows.length - v.n, 0);
        const shown = rows.slice(offset);
        if (shown.length < 2) return null;
        return (
          <AreaChart
            key={v.n}
            data={shown.map((r) => ({
              m: monthShort(r.month).slice(0, 3),
              left: monthLeftover(r.summary),
            }))}
            valueKey="left"
            width={v.width}
            height={v.height}
            format={formatBRLCompact}
            active={active == null ? undefined : active - offset}
            onPick={onPick && ((i) => onPick(i + offset))}
            className={v.className}
          />
        );
      })}
    </section>
  );
}

/** The month (or period) in four numbers. */
function PeriodMetrics({ summary, result, months }) {
  const extra =
    summary.extras.receivedCents + summary.loansReceived.receivedCents;
  return (
    <Metrics
      label={months > 1 ? `Os ${months} meses somados` : "O mês em números"}
      items={[
        {
          icon: ArrowDownLeft,
          label: "Entrou",
          value: formatBRL(summary.incomeCents),
          hint: extra ? `${formatBRL(extra)} além do salário` : "só salário",
          tone: "paid",
        },
        {
          icon: Receipt,
          iconTone: "accent",
          label: "Saiu (contas)",
          value: formatBRL(summary.expenses.plannedCents),
          hint: `${summary.expenses.count} contas`,
        },
        {
          icon: Scale,
          iconTone: summary.balanceCents < 0 ? "late" : "paid",
          label: summary.balanceCents < 0 ? "Faltou" : "Sobrou",
          value: formatBRL(Math.abs(summary.balanceCents)),
          tone: summary.balanceCents < 0 ? "late" : "paid",
        },
        result
          ? {
              icon: PiggyBank,
              iconTone: "warn",
              label: "Guardou",
              value: `${Math.round(Math.max(result.rates.saved, 0) * 100)}%`,
              hint: `meta: ${result.budget.savingsPct}% do que entrou`,
            }
          : {
              icon: PiggyBank,
              iconTone: "warn",
              label: "Guardou",
              value: "—",
              hint: "sem entradas",
            },
      ]}
    />
  );
}

/** Each picked month on one line, to compare them side by side. */
function MonthByMonth({ rows, scoreOf, onOpen }) {
  const best = rows.reduce(
    (b, r) => (!b || r.summary.balanceCents > b.summary.balanceCents ? r : b),
    null,
  );
  const worst = rows.reduce(
    (w, r) => (!w || r.summary.balanceCents < w.summary.balanceCents ? r : w),
    null,
  );
  return (
    <Section
      icon={Table2}
      title="Mês a mês"
      hint="toque num mês para ver só ele"
    >
      <div className="overflow-x-auto border-t border-rule">
        <table className="w-full min-w-[420px] text-[13.5px]">
          <thead>
            <tr className="text-left text-[12.5px] text-muted">
              <th className="px-4 py-2 font-[500] md:px-5">Mês</th>
              <th className="px-2 py-2 text-right font-[500]">Entrou</th>
              <th className="px-2 py-2 text-right font-[500]">Saiu</th>
              <th className="px-2 py-2 text-right font-[500]">Sobra</th>
              <th className="px-4 py-2 text-right font-[500] md:px-5">Nota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule border-t border-rule">
            {rows.map((r) => {
              const s = r.summary;
              return (
                <tr
                  key={r.month}
                  onClick={() => onOpen(r.month)}
                  className="cursor-pointer hover:bg-sunk"
                >
                  <td className="px-4 py-2.5 md:px-5">
                    {monthShort(r.month)}
                    {rows.length > 2 && r === best && (
                      <span className="ml-2 rounded-full bg-paid/12 px-2 py-0.5 text-[11.5px] text-paid">
                        melhor
                      </span>
                    )}
                    {rows.length > 2 && r === worst && (
                      <span className="ml-2 rounded-full bg-late/12 px-2 py-0.5 text-[11.5px] text-late">
                        mais apertado
                      </span>
                    )}
                  </td>
                  <td className="num px-2 py-2.5 text-right">
                    {formatBRL(s.incomeCents)}
                  </td>
                  <td className="num px-2 py-2.5 text-right">
                    {formatBRL(s.expenses.plannedCents)}
                  </td>
                  <td
                    className={cn(
                      "num px-2 py-2.5 text-right",
                      s.balanceCents < 0 ? "text-late" : "text-paid",
                    )}
                  >
                    {formatBRL(s.balanceCents)}
                  </td>
                  <td className="num px-4 py-2.5 text-right font-[620] md:px-5">
                    {scoreText(scoreOf(s))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/**
 * "Mês fechado": how the months that ended went — the score, what came in,
 * what went out, what was left, how much was saved and the punctuality. Pick
 * one month or several (August + September, the last 3…) and the numbers add
 * up. Where the money went day to day lives in "Agora", not here.
 * While no month has closed yet, the running month shows up to today.
 */
export function ClosedMonths({ closed, nowRow, nowItems, scoreOf }) {
  const day = today();
  const preview = !closed.length && nowRow;
  const soFar = preview && nowItems ? itemsUntil(nowItems, day) : null;
  const list = closed.length
    ? closed
    : soFar
      ? [
          {
            month: nowRow.month,
            summary: summarizeItems(soFar, day),
            partial: true,
          },
        ]
      : [];
  const last = list.at(-1)?.month;
  const [picked, setPicked] = useState(null); // null = only the last month
  const chosen = new Set(picked ?? (last ? [last] : []));
  const rows = list.filter((r) => chosen.has(r.month));
  const single = rows.length === 1 ? rows[0] : null;
  const detail = useApi(
    single && !single.partial ? `/months/${single.month}` : null,
  );
  const singleItems = single?.partial
    ? nowItems
    : detail.data?.month === single?.month
      ? detail.data.items
      : null;

  if (preview && !nowItems) return <Skeleton className="h-96" />;
  if (!list.length) {
    return (
      <section className="sheet px-5 py-6">
        <p className="text-[16px] font-[650]">Ainda não tem mês fechado</p>
        <p className="mt-1 text-[13.5px] text-muted">
          A primeira nota sai quando este mês acabar. Até lá, acompanhe o mês em
          “Agora”.
        </p>
      </section>
    );
  }

  const set = (months) => setPicked(months.length ? months : [last]);
  const toggle = (m) =>
    set(chosen.has(m) ? [...chosen].filter((x) => x !== m) : [...chosen, m]);
  const lastN = (n) => list.slice(-n).map((r) => r.month);
  const presets = [
    { label: "Último mês", months: lastN(1) },
    list.length >= 3 && { label: "Últimos 3", months: lastN(3) },
    list.length >= 6 && { label: "Últimos 6", months: lastN(6) },
    list.length >= 2 && { label: "Todos", months: list.map((r) => r.month) },
  ].filter(Boolean);
  const same = (months) =>
    months.length === chosen.size && months.every((m) => chosen.has(m));

  const period = single
    ? single.summary
    : combineSummaries(rows.map((r) => r.summary));
  const result = scoreOf(period);
  const index = single ? list.indexOf(single) : -1;
  const previous = index > 0 ? list[index - 1] : null;

  return (
    <>
      {/* Month filter: tap months to add or remove them; presets for the usual periods. */}
      {list.length > 1 && (
        <section
          className="sheet px-4 py-3.5 md:px-5"
          aria-label="Escolher meses"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[13px] text-muted">
              <CalendarCheck
                className="size-4 shrink-0 text-accent"
                aria-hidden
              />{" "}
              Meses na análise · toque para somar ou tirar
            </p>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => set(p.months)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[12.5px] transition-colors",
                    same(p.months)
                      ? "bg-ink text-paper"
                      : "text-muted hover:bg-sunk hover:text-ink",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {list.map((r) => {
              const on = chosen.has(r.month);
              return (
                <button
                  key={r.month}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(r.month)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[13.5px] transition-colors",
                    on
                      ? "border-accent bg-accent-soft font-[600] text-ink"
                      : "border-rule text-muted hover:border-ink/40 hover:text-ink",
                  )}
                >
                  {monthShort(r.month)}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {single?.partial && (
        <section className="sheet border-l-4 border-l-accent px-4 py-3 md:px-5">
          <p className="text-[14px] font-[620]">
            Prévia de {monthShort(single.month)} · até hoje,{" "}
            {formatDate(day).slice(0, 5)}
          </p>
          <p className="mt-0.5 text-[13px] text-muted">
            Nenhum mês fechou ainda, então aqui vai o mês de agora contando só o
            que já entrou e saiu até hoje. A nota final sai em 1º de{" "}
            {monthShort(shiftMonth(single.month, 1))}.
          </p>
        </section>
      )}

      <RailSection label="Nota" icon="gauge">
        {single ? (
          <ScoreCard
            month={single.month}
            result={result}
            partialUntil={
              single.partial ? formatDate(day).slice(0, 5) : undefined
            }
          />
        ) : (
          <PeriodScore rows={rows} result={result} />
        )}
      </RailSection>
      <RailSection label="Números do período" icon="receipt">
        <PeriodMetrics summary={period} result={result} months={rows.length} />
      </RailSection>

      {single ? (
        <>
          <RailSection label="Sobra por mês" icon="chart">
            <LeftChart
              rows={list}
              hint="toque num mês para abrir"
              active={index}
              onPick={(i) => set([list[i].month])}
            />
          </RailSection>
          <RailSection label="Pontualidade" icon="clock">
            {singleItems ? (
              <Punctuality items={singleItems} />
            ) : (
              <Skeleton className="h-28" />
            )}
          </RailSection>
          {previous && (
            <RailSection label="Comparação" icon="scale">
              <CompareMonths
                current={single}
                previous={previous}
                scoreOf={scoreOf}
              />
            </RailSection>
          )}
        </>
      ) : (
        <>
          <RailSection label="Sobra por mês" icon="chart">
            <LeftChart rows={rows} hint={`${rows.length} meses`} />
          </RailSection>
          <RailSection label="Mês a mês" icon="range">
            <MonthByMonth
              rows={rows}
              scoreOf={scoreOf}
              onOpen={(m) => set([m])}
            />
          </RailSection>
        </>
      )}
    </>
  );
}

/** Score of a period of several months, with the range it covers. */
function PeriodScore({ rows, result }) {
  // A few months: name them (ago + set). Many: the span they cover.
  const range =
    rows.length <= 3
      ? rows.map((r) => monthShort(r.month)).join(" + ")
      : `${monthShort(rows[0].month)} a ${monthShort(rows.at(-1).month)}`;
  return (
    <section className="sheet flex items-center gap-5 px-5 py-5 md:px-6">
      <div className="text-center">
        <p className="display text-[44px] leading-none md:text-[52px]">
          {scoreText(result)}
        </p>
        <p className="mt-1 text-[13px] text-muted">de 10</p>
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <ClipboardCheck className="size-4 shrink-0 text-accent" aria-hidden />{" "}
          Nota do período · {rows.length} meses
        </p>
        <p className="text-[18px] font-[650]">{range}</p>
        <p className="mt-1 text-[13px] text-muted">
          Os meses escolhidos somados, como se fossem um só.
        </p>
      </div>
    </section>
  );
}
