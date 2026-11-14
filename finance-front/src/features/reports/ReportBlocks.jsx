import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ItemChip } from "@/components/ui/ItemIcon";
import { cn } from "@/lib/cn";
import { formatDate, today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { daysUntil, monthShort } from "@/lib/months";
import { byAccount, CARD_LUMP, commitmentsEnding, dailySpending, punctuality, sortCommitments, spendingLines, topLines, upcomingBills } from "./insights";
import { LIST_LIMIT, lineWhere } from "./report-utils";

const TONE = { paid: "text-paid", late: "text-late", warn: "text-warn", accent: "text-accent" };
const pct = (v) => `${Math.round(v * 100)}%`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;


export function Section({ title, hint, action, children, className }) {
  return (
    <section className={cn("sheet overflow-hidden", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="text-[16px] font-[650] tracking-[-0.01em]">{title}</h2>
        {action}
      </div>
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

/** A row of numbers: 2 per line on the phone, 4 on larger screens. */
export function Metrics({ items, label }) {
  return (
    <section className="sheet overflow-hidden" aria-label={label}>
      <dl className="grid grid-cols-2 gap-px bg-rule sm:grid-cols-4">
        {items.map((m) => (
          <div key={m.label} className="bg-paper px-4 py-3 md:px-5">
            <dt className="text-[13px] text-muted">{m.label}</dt>
            <dd className={cn("num mt-1 text-[20px] font-[650] leading-tight md:text-[22px]", TONE[m.tone])}>{m.value}</dd>
            {m.hint && <dd className={cn("text-[13px]", m.hintTone ? TONE[m.hintTone] : "text-muted")}>{m.hint}</dd>}
          </div>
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
  const max = Math.max(...rows.map((r) => r.cents), 1);
  return (
    <Section title="Para onde foi o dinheiro" hint={`${formatBRL(total)} no mês, por categoria. Toque numa categoria para ver o que tem dentro.`}>
      {rows.length ? (
        <ul className="-mb-px border-t border-rule md:grid md:grid-cols-2 md:items-start">
          {rows.map((r) => {
            const isOpen = open === r.key;
            const childSum = r.children.reduce((t, c) => t + c.cents, 0);
            return (
              <li key={r.key} className="border-b border-rule md:odd:border-r">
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
                        Gastos de uma vez só que foram para o cartão sem a compra lançada no app (o valor da fatura menos as parcelas e assinaturas cadastradas). Lançando a
                        compra no cartão, ela vai para a sua categoria.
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
  const total = lines.reduce((t, l) => t + l.amountCents, 0);
  if (!top.length) return null;
  return (
    <Section
      title="Maiores gastos, um a um"
      hint={`Cada compra, parcela ou conta sozinha (faturas abertas em compras). Os ${top.length} maiores são ${pct(top.reduce((t, l) => t + l.amountCents, 0) / (total || 1))} do mês.`}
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
    <Section title="Saiu de cada conta" hint={`${formatBRL(total)} já pagos`}>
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
    <Section title="Próximos vencimentos" action={<Link to="/mes" className="text-[13px] font-[540] text-accent hover:underline">Ver o mês</Link>}>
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
                <span className="num text-[14px]">{formatBRL(i.amountCents)}</span>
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

/** Day-to-day (one-off) spending per day, with average and days without spending. */
export function DailySpending({ items, month, isCurrent }) {
  const days = dailySpending(items, month);
  const upTo = isCurrent ? Number(today().slice(8, 10)) : days.length;
  const elapsed = days.slice(0, upTo);
  const total = elapsed.reduce((t, c) => t + c, 0);
  const busiest = elapsed.reduce((b, c, i) => (c > (elapsed[b] ?? 0) ? i : b), 0);
  const avg = Math.round(total / Math.max(upTo, 1));
  // One very big day would flatten all the others: cut its bar (marked) and scale by the next one.
  const sorted = [...elapsed].filter((c) => c > 0).sort((a, b) => b - a);
  const top = sorted[0] ?? 0;
  const scale = sorted.length >= 3 && top > sorted[1] * 2.5 ? sorted[1] * 1.6 : Math.max(top, 1);
  const pctOf = (c) => Math.min(100, (c / scale) * 100);
  const ticks = [1, 5, 10, 15, 20, 25, days.length];
  const at = (day) => `${((day - 0.5) / days.length) * 100}%`;
  const labelPos = (day) => (day <= 3 ? "left-0" : day >= days.length - 2 ? "right-0" : "left-1/2 -translate-x-1/2");

  return (
    <Section title="Dia a dia" hint="Pix, débito e dinheiro, pelo dia em que saiu. Cartão e contas fixas ficam fora.">
      <dl className="grid grid-cols-3 gap-px border-y border-rule bg-rule text-[12.5px]">
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">{isCurrent ? "Até hoje" : "No mês"}</dt>
          <dd className="num text-[17px] font-[650]">{formatBRL(total)}</dd>
        </div>
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">Média por dia</dt>
          <dd className="num text-[17px] font-[650]">{formatBRL(avg)}</dd>
        </div>
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">Dias sem gasto</dt>
          <dd className="num text-[17px] font-[650]">
            {elapsed.filter((c) => c === 0).length}
            <span className="text-[13px] font-[450] text-muted"> de {upTo}</span>
          </dd>
        </div>
      </dl>

      <div className="px-4 pt-7 pb-3 md:px-5">
        <div className="relative h-[150px]" role="img" aria-label={`Gastos no Pix, débito e dinheiro por dia em ${monthShort(month)}`}>
          {/* Average line */}
          {avg > 0 && (
            <div className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-ink/40" style={{ bottom: `${pctOf(avg)}%` }}>
              <span className="absolute -top-[18px] right-0 rounded bg-paper px-1 text-[11.5px] text-muted">média {formatBRL(avg)}</span>
            </div>
          )}
          <div className="flex h-full items-end gap-[3px] border-b border-rule-strong">
            {days.map((c, i) => {
              const day = i + 1;
              const future = i >= upTo;
              const cut = !future && c > scale;
              const isTop = !future && c > 0 && i === busiest;
              return (
                <div key={i} className="relative flex h-full flex-1 items-end" title={future ? `Dia ${day}` : `Dia ${day}: ${formatBRL(c)}`}>
                  {isTop && (
                    <span className={cn("absolute -top-[22px] z-10 text-[11.5px] font-[650] whitespace-nowrap tabular-nums", labelPos(day))}>{formatBRL(c)}</span>
                  )}
                  {future ? (
                    <span className="mb-[1px] block h-[2px] w-full rounded-full bg-rule" />
                  ) : c === 0 ? (
                    <span className="block h-[3px] w-full rounded-full bg-rule-strong" />
                  ) : (
                    <span
                      className={cn("relative block w-full origin-bottom animate-[grow-up_600ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-t-[4px]", isTop ? "bg-ink" : "bg-ink/55")}
                      style={{ height: `${Math.max(4, pctOf(c))}%`, animationDelay: `${i * 12}ms` }}
                    >
                      {cut && <span className="absolute inset-x-0 top-[14px] h-[3px] -skew-y-12 bg-paper" aria-hidden />}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {/* Days axis, with today marked */}
        <div className="relative mt-1.5 h-4 text-[11.5px] text-muted tabular-nums" aria-hidden>
          {ticks.map((d) => (
            <span key={d} className={cn("absolute -translate-x-1/2", isCurrent && Math.abs(d - upTo) <= 2 && "hidden")} style={{ left: at(d) }}>
              {d}
            </span>
          ))}
          {isCurrent && (
            <span className="absolute -translate-x-1/2 font-[650] text-accent" style={{ left: at(upTo) }}>
              hoje
            </span>
          )}
        </div>
      </div>

      {total > 0 && (
        <p className="border-t border-rule px-4 py-2.5 text-[13px] text-muted md:px-5">
          Dia que mais saiu: <span className="font-[600] text-ink">dia {busiest + 1}</span>, <span className="num font-[600] text-ink">{formatBRL(elapsed[busiest])}</span>
          {elapsed[busiest] > scale && <span> (barra cortada para caber)</span>}
        </p>
      )}
    </Section>
  );
}

/** Bills paid on time, late, and left open — for a closed month. */
export function Punctuality({ items }) {
  const p = punctuality(items);
  if (!p.total) return null;
  const cells = [
    { label: "Pagas no prazo", value: p.onTime, tone: "paid" },
    { label: "Pagas com atraso", value: p.late, tone: p.late ? "warn" : undefined },
    { label: "Ficaram em aberto", value: p.unpaid, tone: p.unpaid ? "late" : undefined },
  ];
  return (
    <Section title="Pontualidade" hint={`${p.total} contas com vencimento no mês`}>
      <dl className="grid grid-cols-3 gap-px border-t border-rule bg-rule">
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
    <Section title={`Comparado com ${monthShort(previous.month)}`}>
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
  const rows = sortCommitments(commitmentsEnding(cards, loans, from), mode);
  if (!rows.length) return null;
  const monthly = rows.reduce((t, r) => t + r.monthlyCents, 0);
  return (
    <section className="sheet overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 md:px-5 md:pt-5">
        <h2 className="text-[16px] font-[650] tracking-[-0.01em]">Parcelas que ainda correm</h2>
        <div role="tablist" aria-label="Ordenar por" className="flex rounded-[9px] bg-sunk p-0.5 text-[12.5px]">
          {COMMITMENT_SORTS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={cn("rounded-[7px] px-2.5 py-1 whitespace-nowrap", mode === key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 px-4 text-[13px] leading-snug text-muted md:px-5">
        {plural(rows.length, "compromisso", "compromissos")} · {formatBRL(monthly)} por mês hoje · {formatBRL(rows.reduce((t, r) => t + r.leftCents, 0))} no total. O valor à
        direita é o que falta pagar.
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
 * Two columns that end at about the same height: each block goes to the
 * shorter column, using an estimate of its height (`h`, in px). On phones the
 * blocks stay in their original order, one under the other.
 * @param {{ blocks: { key: string, node: React.ReactNode, h: number }[] }} props
 */
export function Balanced({ blocks }) {
  const shown = blocks.filter((b) => b && b.node);
  // Few blocks (≤ 10): try every split, keep the most even one; the first
  // block always starts the left column and each column keeps the order.
  let best = { diff: Infinity, mask: 0 };
  for (let mask = 0; mask < 1 << shown.length; mask += 2) {
    const h = [0, 0];
    shown.forEach((b, i) => (h[(mask >> i) & 1] += b.h + 16));
    const diff = Math.abs(h[0] - h[1]);
    if (diff < best.diff) best = { diff, mask };
  }
  const cols = [[], []];
  shown.forEach((b, i) => cols[(best.mask >> i) & 1].push(b));
  return (
    <>
      <div className="report-in flex flex-col gap-4 md:hidden">
        {shown.map((b) => (
          <div key={b.key}>{b.node}</div>
        ))}
      </div>
      <div className="hidden items-start gap-4 md:grid md:grid-cols-2">
        {cols.map((col, i) => (
          <div key={i} className="report-in flex flex-col gap-4">
            {col.map((b) => (
              <div key={b.key}>{b.node}</div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
