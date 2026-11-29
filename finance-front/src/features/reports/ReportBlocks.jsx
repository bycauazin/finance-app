import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, CalendarClock, CalendarDays, ChartPie, ChevronDown, Clock, Landmark, Layers, Minus, TrendingUp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { RadialTicks } from "@/components/charts/charts";
import { HelpButton, HelpPanel } from "@/components/ui/Help";
import { ItemChip } from "@/components/ui/ItemIcon";
import { cn } from "@/lib/cn";
import { shownAmount } from "@/lib/amounts";
import { formatDate, today } from "@/lib/dates";
import { formatBRL, formatBRLCompact } from "@/lib/money";
import { daysUntil, monthShort } from "@/lib/months";
import { byAccount, CARD_LUMP, commitmentsEnding, dailySpending, punctuality, sortCommitments, spendingLines, topLines, upcomingBills } from "./insights";
import { LIST_LIMIT, lineWhere } from "./report-utils";

export { HelpButton, HelpPanel };

const TONE = { paid: "text-paid", late: "text-late", warn: "text-warn", accent: "text-accent" };
// Icon of a number tile (KPI): just the drawing, no background, in the color of its meaning (green by default).
const ICON_TONE = { paid: "text-paid", late: "text-late", warn: "text-warn", accent: "text-accent" };
const pct = (v) => `${Math.round(v * 100)}%`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;


/** A report block: optional icon (no background, green) before the title. */
export function Section({ icon: Icon, title, hint, help, action, children, className }) {
  const [showHelp, setShowHelp] = useState(false);
  return (
    <section className={cn("sheet overflow-hidden", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="flex items-center gap-1 text-[16px] font-[650] tracking-[-0.01em]">
          {Icon && <Icon className="mr-1 size-[19px] shrink-0 text-accent" aria-hidden />}
          {title}
          {help && <HelpButton open={showHelp} onClick={() => setShowHelp((v) => !v)} about={title} />}
        </h2>
        {action}
      </div>
      {help && showHelp && <HelpPanel className="mx-4 mt-2 md:mx-5">{help}</HelpPanel>}
      {hint && <p className="mt-1 px-4 text-[13px] leading-snug text-muted md:px-5">{hint}</p>}
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

/**
 * A list that shows the first `limit` rows and opens the rest on demand, so
 * every block keeps about the same size. `grid` = two columns from md up.
 * `plain` = no outer border (inside an opened row).
 * @param {{ items: any[], limit?: number, grid?: boolean, plain?: boolean, children: (item: any, i: number) => React.ReactNode }} props
 */
export function LimitedList({ items, limit = LIST_LIMIT, grid = false, plain = false, children }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      <ul
        className={
          plain
            ? "divide-y divide-rule"
            : grid
              ? "-mb-px border-t border-rule md:grid md:grid-cols-2 [&>li]:border-b [&>li]:border-rule md:[&>li:nth-child(odd)]:border-r"
              : "divide-y divide-rule border-t border-rule"
        }
      >
        {shown.map(children)}
      </ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className={cn("flex w-full items-center justify-center gap-1 px-4 py-2.5 text-[13px] font-[560] text-accent transition-colors hover:bg-sunk", !grid && "border-t border-rule")}
        >
          {all ? "Mostrar menos" : `Ver todos (${items.length})`}
          <ChevronDown className={cn("size-3.5 transition-transform", all && "rotate-180")} aria-hidden />
        </button>
      )}
    </>
  );
}

function MetricTile({ m }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("bg-paper px-3 py-3 md:px-5", m.icon && "flex items-start gap-3", m.wide && "max-sm:col-span-2")}>
      {/* Icon on the left of the tile: only the drawing, in the color of its meaning */}
      {m.icon && <m.icon className={cn("mt-0.5 size-[26px] shrink-0 max-sm:size-[22px]", ICON_TONE[m.iconTone ?? m.tone ?? "accent"] ?? "text-accent")} strokeWidth={1.8} aria-hidden />}
      <div className="min-w-0">
      <dt className="-my-1 flex items-center gap-0.5 text-[13px] text-muted">
        {m.label}
        {m.help && <HelpButton open={open} onClick={() => setOpen((v) => !v)} about={m.label} />}
      </dt>
      <dd className={cn("num mt-1 text-[20px] font-[650] leading-tight md:text-[22px]", TONE[m.tone])}>{m.value}</dd>
      {m.hint && <dd className={cn("text-[13px]", m.hintTone ? TONE[m.hintTone] : "text-muted")}>{m.hint}</dd>}
      {m.help && open && <HelpPanel className="mt-2 text-[12.5px]">{m.help}</HelpPanel>}
      </div>
    </div>
  );
}

/** A row of numbers: 2 per line on the phone, 4 (or 5) on larger screens. `wide` spans the phone row. */
export function Metrics({ items, label }) {
  return (
    <section className="sheet overflow-hidden" aria-label={label}>
      <dl className={cn("grid grid-cols-2 gap-px bg-rule", items.length === 5 ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-4")}>
        {items.map((m) => (
          <MetricTile key={m.label} m={m} />
        ))}
      </dl>
    </section>
  );
}

/** One spending line: name, where it was paid (and category), value. */
export function LineRow({ line, showCategory }) {
  const meta = [showCategory && line.subLabel, lineWhere(line), line.date && formatDate(line.date).slice(0, 5)].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3 py-2">
      <ItemChip name={line.icon} color={line.color} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px]">{line.name}</span>
        {meta && <span className="block truncate text-[12.5px] text-muted">{meta}</span>}
      </span>
      <span className="num shrink-0 text-[13.5px]">{formatBRL(line.amountCents)}</span>
    </li>
  );
}

/** "↑ R$ 40 (+25%)" against the month before; neutral colors (no judgment). */
function Change({ deltaCents, previousCents }) {
  if (!deltaCents) return <span className="text-[12.5px] text-muted">igual ao mês anterior</span>;
  const up = deltaCents > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 text-[12.5px] text-muted" title="Comparado com o mês anterior">
      <Icon className="size-3" aria-hidden />
      <span className="num">{formatBRL(Math.abs(deltaCents))}</span>
      {previousCents > 0 && (
        <span>
          ({up ? "+" : "−"}
          {pct(Math.abs(deltaCents) / previousCents)})
        </span>
      )}
    </span>
  );
}

/**
 * Where the money goes, by category group. Every group opens (arrow) to show
 * its subcategories and the very lines inside it.
 * @param {{ rows: object[], change: object | null, total: number }} props
 */
export function WhereItGoes({ rows, change, total }) {
  const [open, setOpen] = useState(null);
  const [ring, setRing] = useState(null); // category pointed at, in the ring or in its legend
  const max = Math.max(...rows.map((r) => r.cents), 1);
  return (
    <Section
      icon={ChartPie}
      title="Para onde foi o dinheiro"
      hint={`${formatBRL(total)} no mês`}
      help="Tudo o que saiu no mês, separado por categoria. Toque numa categoria para ver as compras e contas que estão dentro dela."
    >
      {rows.length > 1 && (
        <div className="chart-anim grid items-center gap-5 border-t border-rule px-4 py-5 md:grid-cols-[210px_minmax(0,1fr)] md:gap-8 md:px-6">
          <RadialTicks
            items={rows}
            total={formatBRLCompact(total)}
            caption={plural(rows.length, "categoria", "categorias")}
            active={ring}
            onActive={setRing}
            formatValue={(c) => formatBRL(c)}
            className="mx-auto w-[200px] touch-none md:w-[210px]"
          />
          {/* Compact key (what each color is); the amounts are in the list below, no repetition */}
          <ul className="mx-auto grid w-full max-w-[520px] grid-cols-2 gap-x-8 gap-y-1">
            {rows.slice(0, 8).map((r, i) => (
              <li
                key={r.key}
                onMouseEnter={() => setRing(i)}
                onMouseLeave={() => setRing(null)}
                className={cn(
                  "flex items-center gap-2 rounded-sm px-2 py-1.5 text-[13.5px] transition-[background,opacity] duration-200",
                  ring === i && "bg-sunk",
                  ring !== null && ring !== i && "opacity-45",
                )}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ink-2">{r.label}</span>
                <span className="num text-muted">{pct(r.share)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {rows.length ? (
        <ul className="-mb-px border-t border-rule md:grid md:grid-cols-2 md:items-start">
          {rows.map((r, idx) => {
            const isOpen = open === r.key;
            const childSum = r.children.reduce((t, c) => t + c.cents, 0);
            return (
              <li
                key={r.key}
                className={cn("border-b border-rule transition-colors md:odd:border-r", ring === idx && "bg-sunk/60")}
                onMouseEnter={() => setRing(idx)}
                onMouseLeave={() => setRing(null)}
              >
                <button type="button" onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen} className="block w-full px-4 py-2.5 text-left transition-colors hover:bg-sunk md:px-5">
                  <span className="flex items-center gap-2.5">
                    <ItemChip name={r.icon} color={r.color} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-1 text-[14px] font-[560]">
                          <span className="truncate">{r.label}</span>
                          <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                        </span>
                        <span className="num shrink-0 text-[14px] font-[600]">{formatBRL(r.cents)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-3 text-[12.5px] text-muted">
                        <span>
                          {pct(r.share)} · {plural(r.count, "item", "itens")}
                        </span>
                        {change?.[r.key] && <Change {...change[r.key]} />}
                      </span>
                      <span className="mt-1 block h-[5px] overflow-hidden rounded-full bg-sunk">
                        <span
                          className="block h-full origin-left animate-[ink-fill_700ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full"
                          style={{ width: `${(r.cents / max) * 100}%`, background: r.color }}
                        />
                      </span>
                    </span>
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-dashed border-rule bg-sunk/50 px-4 pt-2 pb-1 animate-[fade-up_160ms_ease-out] md:px-5">
                    {r.key === CARD_LUMP.key && (
                      <p className="pb-1 text-[12.5px] leading-snug text-muted">
                        Gastos de uma vez só no cartão que não foram lançados como compra no app. Lançando a compra, ela vai para a categoria certa.
                      </p>
                    )}
                    {r.children.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5 pb-1.5">
                        {r.children.map((c) => (
                          <li key={c.key} className="rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[12.5px]">
                            {c.label} <span className="num font-[600]">{formatBRL(c.cents)}</span>
                          </li>
                        ))}
                        {r.cents - childSum > 0 && (
                          <li className="rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[12.5px] text-muted">
                            {r.label} (outros) <span className="num font-[600] text-ink">{formatBRL(r.cents - childSum)}</span>
                          </li>
                        )}
                      </ul>
                    )}
                    <LimitedList items={r.lines} limit={6} plain>
                      {(l, i) => <LineRow key={`${l.name}-${i}`} line={l} showCategory={r.children.length > 0} />}
                    </LimitedList>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-t border-rule px-4 py-4 text-[13px] text-muted md:px-5">Nenhum gasto neste mês.</p>
      )}
    </Section>
  );
}

/** Horizontal bars, each with its value and share. */
function BarList({ rows }) {
  const max = Math.max(...rows.map((r) => r.cents), 1);
  return (
    <ul className="divide-y divide-rule border-t border-rule">
      {rows.map((r) => (
        <li key={r.key} className="px-4 py-2.5 md:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-[14.5px]">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} aria-hidden />
              <span className="truncate">{r.label}</span>
              {r.sub && <span className="shrink-0 text-[13px] text-muted">{r.sub}</span>}
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              <span className="num text-[14px]">{formatBRL(r.cents)}</span>
              {r.share !== undefined && <span className="num w-10 text-right text-[13px] text-muted">{pct(r.share)}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-sunk">
            <div className="h-full origin-left animate-[ink-fill_700ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full" style={{ width: `${(r.cents / max) * 100}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The biggest single spends of the month: each purchase, installment or bill
 * on its own (an invoice is opened into its purchases). The part of an
 * invoice with no purchases typed is not one spend, so it stays out.
 */
export function TopSpending({ items, categories = [], n = 5 }) {
  const lines = spendingLines(items);
  const singles = lines.filter((l) => l.group?.key !== CARD_LUMP.key);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const top = topLines(singles, n);
  if (!top.length) return null;
  return (
    <Section
      icon={TrendingUp}
      title="Maiores saídas do mês"
      help="Do maior para o menor. Parcela conta só o valor do mês, não o preço total."
    >
      <ul className="divide-y divide-rule border-t border-rule">
        {top.map((l, i) => (
          <li key={`${l.name}-${i}`} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <span className="w-4 shrink-0 text-right text-[13px] font-[600] text-muted tabular-nums">{i + 1}</span>
            <ItemChip name={l.icon} color={l.color} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{l.name}</span>
              <span className="block truncate text-[13px] text-muted">{[byId.get(l.categoryId)?.name ?? "Sem categoria", lineWhere(l)].join(" · ")}</span>
            </span>
            <span className="num text-[14px] font-[560]">{formatBRL(l.amountCents)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Paid bills per account the money left from. */
export function ByAccount({ items, accounts }) {
  const rows = byAccount(items, accounts);
  if (!rows.length) return null;
  const total = rows.reduce((t, r) => t + r.cents, 0);
  return (
    <Section icon={Landmark} title="Saiu de cada conta" hint={`${formatBRL(total)} já pagos`}>
      <BarList rows={rows.map((r) => ({ key: r.key, label: r.name, color: r.color, cents: r.cents, share: r.cents / total, sub: plural(r.count, "conta", "contas") }))} />
    </Section>
  );
}

function dueLabel(date) {
  if (!date) return { text: "sem data" };
  const d = daysUntil(date);
  if (d < 0) return { text: `atrasada há ${plural(-d, "dia", "dias")}`, tone: "late" };
  if (d === 0) return { text: "vence hoje", tone: "warn" };
  if (d === 1) return { text: "vence amanhã", tone: "warn" };
  return { text: `${formatDate(date).slice(0, 5)} · em ${d} dias` };
}

/** Bills still open, soonest first. */
export function Upcoming({ items, carryOver }) {
  const list = upcomingBills(items, carryOver, 50);
  return (
    <Section icon={CalendarClock} title="Próximos vencimentos" action={<Link to="/mes" className="text-[13px] font-[540] text-accent hover:underline">Ver o mês</Link>}>
      {list.length ? (
        <LimitedList items={list}>
          {(i) => {
            const due = dueLabel(i.dueDate);
            return (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                <ItemChip name={i.icon} color={i.color} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{i.name}</span>
                  <span className={cn("block text-[13px]", due.tone ? `${TONE[due.tone]} font-[560]` : "text-muted")}>{due.text}</span>
                </span>
                <span className="num text-[14px]">{formatBRL(shownAmount(i))}</span>
              </li>
            );
          }}
        </LimitedList>
      ) : (
        <p className="border-t border-rule px-4 py-4 text-[13px] text-muted md:px-5">Tudo pago por enquanto.</p>
      )}
    </Section>
  );
}

/** Round step for chart gridlines: 1, 2 or 5 × a power of ten. */
function niceStep(x) {
  if (x <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(x));
  const n = x / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
const shortBRL = (cents) => `R$ ${Math.round(cents / 100).toLocaleString("pt-BR")}`;

/**
 * Day-to-day spending, one bar per day, full width: what left the accounts
 * (Pix, débito, dinheiro) and card purchases paid in one go, stacked. Tap a
 * bar to read that day; the busiest day is shown first.
 */
export function DailySpending({ items, month, isCurrent, cards }) {
  const [picked, setPicked] = useState(null);
  const days = dailySpending(items, month, cards);
  const sum = (d) => d.account + d.card;
  const upTo = isCurrent ? Number(today().slice(8, 10)) : days.length;
  const elapsed = days.slice(0, upTo);
  const total = elapsed.reduce((t, d) => t + sum(d), 0);
  const cardTotal = elapsed.reduce((t, d) => t + d.card, 0);
  const busiest = elapsed.reduce((b, d, i) => (sum(d) > sum(elapsed[b]) ? i : b), 0);
  const sel = picked ?? busiest;
  const top = Math.max(...elapsed.map(sum), 0);
  const step = niceStep(top / 4);
  const scale = Math.max(step * Math.ceil(top / step), 1);
  const lines = Array.from({ length: Math.round(scale / step) }, (_, i) => (i + 1) * step);
  const pctOf = (c) => (c / scale) * 100;
  const last = days.length;
  const showTick = (day) => day === 1 || day % 5 === 0 || day === last;
  const selDay = days[sel];

  return (
    <Section
      icon={CalendarDays}
      title="Dia a dia"
      className="[--d1:#21624c] [--d2:var(--cacau)] dark:[--d1:#38845e] dark:[--d2:var(--cacau)]"
      help="Quanto você gastou em cada dia: Pix, débito, dinheiro e compras à vista no cartão. Parcelas, faturas e contas fixas não entram. Toque numa barra para ver o dia."
    >
      <dl className="grid grid-cols-3 gap-px border-y border-rule bg-rule">
        <div className="bg-paper px-3 py-3 md:px-5">
          <dt className="text-[12.5px] text-muted md:text-[13px]">{isCurrent ? "Até hoje" : "No mês"}</dt>
          <dd className="num text-[16px] font-[650] whitespace-nowrap md:text-[20px]">{formatBRL(total)}</dd>
          {cardTotal > 0 && <dd className="text-[12.5px] text-muted">{formatBRL(cardTotal)} no cartão</dd>}
        </div>
        <div className="bg-paper px-3 py-3 md:px-5">
          <dt className="text-[12.5px] text-muted md:text-[13px]">Dia que mais gastou</dt>
          <dd className="num text-[16px] font-[650] whitespace-nowrap md:text-[20px]">{total > 0 ? `dia ${busiest + 1}` : "—"}</dd>
          {total > 0 && <dd className="num text-[12.5px] text-muted">{formatBRL(sum(elapsed[busiest]))}</dd>}
        </div>
        <div className="bg-paper px-3 py-3 md:px-5">
          <dt className="text-[12.5px] text-muted md:text-[13px]">Dias sem gasto</dt>
          <dd className="num text-[16px] font-[650] whitespace-nowrap md:text-[20px]">
            {elapsed.filter((d) => sum(d) === 0).length}
            <span className="text-[13px] font-[450] text-muted"> de {upTo}</span>
          </dd>
        </div>
      </dl>

      <div className="px-4 pt-4 pb-3 md:px-5">
        {/* The day being read: the busiest one, or the bar tapped */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-[14px]">
            <span className="font-[650]">Dia {sel + 1}</span>
            <span className="num ml-2 font-[650]">{formatBRL(sum(selDay))}</span>
            {selDay.account > 0 && selDay.card > 0 && (
              <span className="text-[12.5px] text-muted">
                {" "}
                · {formatBRL(selDay.account)} na conta · {formatBRL(selDay.card)} no cartão
              </span>
            )}
          </p>
          <ul className="flex gap-3 text-[12.5px] text-muted" aria-label="Legenda">
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-[var(--d1)]" aria-hidden />
              Pix, débito ou dinheiro
            </li>
            {cardTotal > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px] bg-[var(--d2)]" aria-hidden />
                cartão à vista
              </li>
            )}
          </ul>
        </div>

        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
          {/* Value scale */}
          <div className="relative h-[200px] w-10 text-right text-[10.5px] text-faint tabular-nums md:h-[240px] md:w-12" aria-hidden>
            {lines.map((v) => (
              <span key={v} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${pctOf(v)}%` }}>
                {shortBRL(v)}
              </span>
            ))}
          </div>

          <div className="relative h-[200px] md:h-[240px]" role="img" aria-label={`Gastos por dia em ${monthShort(month)}`}>
            {lines.map((v) => (
              <span key={v} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-rule" style={{ bottom: `${pctOf(v)}%` }} aria-hidden />
            ))}
            <div className="relative flex h-full items-end gap-[2px] border-b border-rule-strong md:gap-[5px]">
              {days.map((d, i) => {
                const future = i >= upTo;
                const value = sum(d);
                const dim = picked !== null && i !== sel;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={future}
                    onClick={() => setPicked(i === picked ? null : i)}
                    aria-label={`Dia ${i + 1}: ${formatBRL(value)}`}
                    aria-pressed={i === sel}
                    className={cn("flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-[4px] transition-colors", !future && "hover:bg-sunk")}
                  >
                    {future ? (
                      <span className="mb-[1px] block h-[2px] w-full rounded-full bg-rule" />
                    ) : value === 0 ? (
                      <span className="block h-[3px] w-full rounded-full bg-rule-strong" />
                    ) : (
                      <span
                        className={cn(
                          "flex w-full origin-bottom animate-[grow-up_600ms_cubic-bezier(.2,.8,.2,1)_backwards] flex-col overflow-hidden rounded-t-[4px] transition-opacity",
                          dim && "opacity-45",
                        )}
                        style={{ height: `${Math.max(2, pctOf(value))}%`, animationDelay: `${i * 12}ms` }}
                      >
                        {d.card > 0 && <span className="bg-[var(--d2)]" style={{ flexGrow: d.card, flexBasis: 0 }} />}
                        {d.account > 0 && <span className="bg-[var(--d1)]" style={{ flexGrow: d.account, flexBasis: 0 }} />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Days axis: every day on wide screens, 1/5/10… on the phone; today marked */}
          <span aria-hidden />
          <div className="mt-1.5 flex gap-[2px] text-[10.5px] text-muted tabular-nums md:gap-[5px] md:text-[11px]" aria-hidden>
            {days.map((_, i) => {
              const day = i + 1;
              const isToday = isCurrent && day === upTo;
              return (
                <span
                  key={day}
                  className={cn(
                    "min-w-0 flex-1 text-center whitespace-nowrap",
                    !showTick(day) && !isToday && i !== sel && "invisible md:visible",
                    isToday && "font-[700] text-accent",
                    i === sel && !isToday && "font-[650] text-ink",
                  )}
                >
                  {day}
                </span>
              );
            })}
          </div>
        </div>
        {isCurrent && <p className="mt-1 text-right text-[11.5px] text-accent">dia {upTo} = hoje</p>}
      </div>
    </Section>
  );
}

/**
 * Bills paid on time, late, and left open — for a closed month. While the month
 * still runs (the month-so-far preview), bills not due yet get their own cell instead
 * of counting as open.
 */
export function Punctuality({ items }) {
  const p = punctuality(items, today());
  if (!p.total) return null;
  const cells = [
    { label: "Pagas no prazo", value: p.onTime, tone: "paid" },
    { label: "Pagas com atraso", value: p.late, tone: p.late ? "warn" : undefined },
    { label: p.notDue ? "Atrasadas" : "Ficaram em aberto", value: p.unpaid, tone: p.unpaid ? "late" : undefined },
    p.notDue > 0 && { label: "Ainda vão vencer", value: p.notDue },
  ].filter(Boolean);
  return (
    <Section icon={Clock} title="Pontualidade" hint={`${p.total} contas com vencimento no mês`}>
      <dl className={cn("grid gap-px border-t border-rule bg-rule", cells.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
        {cells.map((c) => (
          <div key={c.label} className="bg-paper px-4 py-3 md:px-5">
            <dt className="text-[12.5px] text-muted">{c.label}</dt>
            <dd className={cn("num text-[20px] font-[620]", TONE[c.tone])}>{c.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Delta({ cents, upIsGood }) {
  if (!cents) return <Minus className="size-3.5 text-muted" aria-label="igual" />;
  const up = cents > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5", up === upIsGood ? "text-paid" : "text-muted")}>
      <Icon className="size-3.5" aria-hidden />
      <span className="num">{formatBRL(Math.abs(cents))}</span>
    </span>
  );
}

/** This closed month against the one before it. */
export function CompareMonths({ current, previous, scoreOf }) {
  const a = previous.summary;
  const b = current.summary;
  const sa = scoreOf(a);
  const sb = scoreOf(b);
  const rows = [
    { label: "Entrou", prev: a.incomeCents, now: b.incomeCents, upIsGood: true },
    { label: "Contas", prev: a.expenses.plannedCents, now: b.expenses.plannedCents, upIsGood: false },
    { label: "Sobra", prev: a.balanceCents, now: b.balanceCents, upIsGood: true },
  ];
  return (
    <Section icon={ArrowLeftRight} title={`Comparado com ${monthShort(previous.month)}`}>
      <table className="w-full border-t border-rule text-[13px]">
        <thead>
          <tr className="text-left text-[13px] text-muted">
            <th className="px-4 py-2 font-[500] md:px-5" />
            <th className="px-2 py-2 text-right font-[500]">{monthShort(previous.month)}</th>
            <th className="px-2 py-2 text-right font-[500]">{monthShort(current.month)}</th>
            <th className="px-4 py-2 text-right font-[500] md:px-5">Diferença</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule border-t border-rule">
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="px-4 py-2.5 md:px-5">{r.label}</td>
              <td className="num px-2 py-2.5 text-right text-muted">{formatBRL(r.prev)}</td>
              <td className="num px-2 py-2.5 text-right">{formatBRL(r.now)}</td>
              <td className="px-4 py-2.5 text-right md:px-5">
                <Delta cents={r.now - r.prev} upIsGood={r.upIsGood} />
              </td>
            </tr>
          ))}
          {sa && sb && (
            <tr>
              <td className="px-4 py-2.5 md:px-5">Nota</td>
              <td className="num px-2 py-2.5 text-right text-muted">{sa.score.toFixed(1).replace(".", ",")}</td>
              <td className="num px-2 py-2.5 text-right">{sb.score.toFixed(1).replace(".", ",")}</td>
              <td className={cn("num px-4 py-2.5 text-right md:px-5", sb.score > sa.score ? "text-paid" : "text-muted")}>
                {sb.score === sa.score ? "igual" : `${sb.score > sa.score ? "+" : "−"}${Math.abs(sb.score - sa.score).toFixed(1).replace(".", ",")}`}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Section>
  );
}

const COMMITMENT_SORTS = [
  ["big", "Maior valor"],
  ["small", "Menor valor"],
  ["ending", "Acaba antes"],
];

/** Card installments and loans still running, in the order chosen; a few at a time. */
export function Commitments({ cards, loans, from }) {
  const [mode, setMode] = useState("big");
  const [help, setHelp] = useState(false);
  const rows = sortCommitments(commitmentsEnding(cards, loans, from), mode);
  if (!rows.length) return null;
  const monthly = rows.reduce((t, r) => t + r.monthlyCents, 0);
  return (
    <section className="sheet overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="flex items-center gap-1 text-[16px] font-[650] tracking-[-0.01em]">
          <Layers className="mr-1 size-[19px] shrink-0 text-accent" aria-hidden />
          Parcelas que ainda correm
          <HelpButton open={help} onClick={() => setHelp((v) => !v)} about="Parcelas que ainda correm" />
        </h2>
        <div role="tablist" aria-label="Ordenar por" className="flex rounded-sm bg-sunk p-0.5 text-[12.5px]">
          {COMMITMENT_SORTS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={cn("rounded-sm px-2.5 py-1 whitespace-nowrap", mode === key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {help && (
        <HelpPanel className="mx-4 mt-2 md:mx-5">
          Compras parceladas no cartão e empréstimos que ainda têm parcelas para pagar. O valor à direita é o que falta pagar até acabar.
        </HelpPanel>
      )}
      <p className="mt-1 px-4 text-[13px] leading-snug text-muted md:px-5">
        {plural(rows.length, "compromisso", "compromissos")} · {formatBRL(monthly)} por mês hoje
      </p>
      <div className="mt-3.5">
        <LimitedList key={mode} items={rows} limit={6} grid>
          {(r) => (
            <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
              <ItemChip name={r.icon} color={r.color} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{r.name}</span>
                <span className="block text-[13px] leading-snug text-muted">
                  {r.where} · {plural(r.leftCount, "parcela", "parcelas")} de {formatBRL(r.monthlyCents)} · até {monthShort(r.lastMonth)}
                </span>
              </span>
              <span className="num shrink-0 text-[14px] font-[600]">{formatBRL(r.leftCents)}</span>
            </li>
          )}
        </LimitedList>
      </div>
    </section>
  );
}

/**
 * Most even split of blocks of `heights` (px) into two columns. Few blocks
 * (≤ 10): try every split. The first block always starts the left column and
 * each column keeps the original order. Returns a bit mask: bit i = column of block i.
 */
function bestSplit(heights) {
  let best = { diff: Infinity, mask: 0 };
  for (let mask = 0; mask < 1 << heights.length; mask += 2) {
    const h = [0, 0];
    heights.forEach((x, i) => (h[(mask >> i) & 1] += x + 16));
    const diff = Math.abs(h[0] - h[1]);
    if (diff < best.diff) best = { diff, mask };
  }
  return best.mask;
}

/**
 * Two columns that end on the same line, like one square.
 * 1. First paint uses the height estimates (`h`) to split the blocks.
 * 2. Before the screen shows it, the real heights are measured and the
 *    split is redone with them (so the gap left is as small as possible).
 * 3. The last card of each column stretches to close what is left, so both
 *    columns end together even after a "Ver todos" opens a list.
 * On phones the blocks stay in their order, one under the other.
 * @param {{ blocks: { key: string, node: React.ReactNode, h: number }[] }} props
 */
export function Balanced({ blocks }) {
  const shown = blocks.filter((b) => b && b.node);
  const sig = shown.map((b) => `${b.key}:${b.h}`).join("|");
  const [measured, setMeasured] = useState(null);
  const refs = useRef(new Map());
  const ready = measured?.sig === sig;
  const mask = ready ? measured.mask : bestSplit(shown.map((b) => b.h));

  // When the blocks change: measure their natural height (nothing is
  // stretched yet) and split again, before the screen paints.
  useLayoutEffect(() => {
    if (ready) return;
    const keys = sig.split("|").map((s) => s.slice(0, s.lastIndexOf(":")));
    const heights = keys.map((k) => refs.current.get(k)?.offsetHeight ?? 0);
    if (heights.some((h) => h === 0)) return; // two-column grid hidden (phone)
    setMeasured({ sig, mask: bestSplit(heights) });
  }, [ready, sig]);

  const cols = [[], []];
  shown.forEach((b, i) => cols[(mask >> i) & 1].push(b));
  return (
    <>
      <div className="report-in flex flex-col gap-4 md:hidden">
        {shown.map((b) => (
          <div key={b.key}>{b.node}</div>
        ))}
      </div>
      <div className={cn("hidden gap-4 md:grid md:grid-cols-2", ready ? "items-stretch" : "items-start")}>
        {cols.map((col, i) => (
          <div key={i} className="report-in flex flex-col gap-4">
            {col.map((b, j) => (
              <div
                key={b.key}
                ref={(el) => (el ? refs.current.set(b.key, el) : refs.current.delete(b.key))}
                className={cn(ready && j === col.length - 1 && "flex flex-1 flex-col [&>*]:flex-1")}
              >
                {b.node}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
