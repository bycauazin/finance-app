import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ItemChip } from "@/components/ui/ItemIcon";
import { cn } from "@/lib/cn";
import { formatDate, today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { daysUntil, monthShort } from "@/lib/months";
import { byAccount, byCategory, cardSubscriptions, commitmentsEnding, dailySpending, punctuality, SERIES, SERIES_VARS, spendingLines, topLines, upcomingBills } from "./insights";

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

/** Horizontal bars, each with its value and share. */
function BarList({ rows, shareLabel }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(...rows.map((r) => r.cents), 1);
  return (
    <ul className="divide-y divide-rule border-t border-rule">
      {rows.map((r) => (
        <li key={r.key} className="px-4 py-2.5 md:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-[14.5px]">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} aria-hidden />
              {r.children?.length > 0 ? (
                <button type="button" onClick={() => setOpen(open === r.key ? null : r.key)} aria-expanded={open === r.key} className="flex min-w-0 items-center gap-1 hover:text-accent">
                  <span className="truncate">{r.label}</span>
                  <ChevronDown className={cn("size-3.5 shrink-0 text-muted transition-transform", open === r.key && "rotate-180")} aria-hidden />
                </button>
              ) : (
                <span className="truncate">{r.label}</span>
              )}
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
          {open === r.key && r.children?.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 pl-[18px] animate-[fade-up_160ms_ease-out]">
              {r.children.map((c) => (
                <li key={c.key} className="flex items-baseline justify-between gap-3 text-[12.5px] text-muted">
                  <span className="truncate">{c.label}</span>
                  <span className="num shrink-0">{formatBRL(c.cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
      {shareLabel && <li className="px-4 py-2 text-[12.5px] text-muted md:px-5">{shareLabel}</li>}
    </ul>
  );
}

/** Where the month's money went: by category (icon theme) or by origin. */
export function SpendingBreakdown({ items, summary, categories }) {
  const [mode, setMode] = useState("category");
  const lines = spendingLines(items);
  const total = summary.expenses.plannedCents;
  const rows =
    mode === "category"
      ? byCategory(lines, categories).map((r) => ({ key: r.key, label: r.label, color: r.color, cents: r.cents, share: r.share, sub: plural(r.count, "item", "itens"), children: r.children }))
      : SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color, cents: summary.expenses.bySource[s.key], share: total ? summary.expenses.bySource[s.key] / total : 0 })).filter(
          (r) => r.cents > 0,
        );
  const toggle = (
    <div role="tablist" aria-label="Agrupar por" className="flex rounded-[9px] bg-sunk p-0.5 text-[12.5px]">
      {[
        ["category", "Categoria"],
        ["origin", "Origem"],
      ].map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={mode === key}
          onClick={() => setMode(key)}
          className={cn("rounded-[7px] px-2.5 py-1", mode === key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <Section title="Para onde foi" hint={`${formatBRL(total)} em contas no mês`} action={toggle} className={SERIES_VARS}>
      {rows.length ? (
        <BarList rows={rows} shareLabel={mode === "category" ? "As faturas são abertas em parcelas e assinaturas, cada uma na sua categoria." : "% do total de contas do mês."} />
      ) : (
        <p className="border-t border-rule px-4 py-4 text-[13px] text-muted md:px-5">Nenhuma conta neste mês.</p>
      )}
    </Section>
  );
}

/** The biggest lines of the month (card invoices opened). */
export function TopSpending({ items, categories = [], n = 5 }) {
  const lines = spendingLines(items);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const what = (l) => byId.get(l.categoryId)?.name ?? (l.group?.key === "card-lump" ? "Cartão sem detalhe" : "Sem categoria");
  const top = topLines(lines, n);
  const total = lines.reduce((t, l) => t + l.amountCents, 0);
  if (!top.length) return null;
  return (
    <Section title="Maiores gastos" hint={`Os ${top.length} maiores somam ${pct(top.reduce((t, l) => t + l.amountCents, 0) / (total || 1))} das contas`}>
      <ul className="divide-y divide-rule border-t border-rule">
        {top.map((l, i) => (
          <li key={`${l.name}-${i}`} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <ItemChip name={l.icon} color={l.color} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{l.name}</span>
              <span className="block text-[13px] text-muted">{what(l)}</span>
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
  const list = upcomingBills(items, carryOver, 6);
  return (
    <Section title="Próximos vencimentos" action={<Link to="/mes" className="text-[13px] font-[540] text-accent hover:underline">Ver o mês</Link>}>
      {list.length ? (
        <ul className="divide-y divide-rule border-t border-rule">
          {list.map((i) => {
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
          })}
        </ul>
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
  const max = Math.max(...days, 1);
  const busiest = elapsed.reduce((b, c, i) => (c > (elapsed[b] ?? 0) ? i : b), 0);
  return (
    <Section title="Dia a dia" hint="Gastos avulsos (Pix, débito, dinheiro) pelo dia em que saíram. Cartão e contas fixas ficam fora.">
      <div className="px-4 md:px-5">
        <div className="flex h-[88px] items-end gap-[2px]" role="img" aria-label={`Gastos avulsos por dia em ${monthShort(month)}`}>
          {days.map((c, i) => (
            <div
              key={i}
              title={`Dia ${i + 1}: ${formatBRL(c)}`}
              className={cn("flex-1 rounded-t-[2px]", i >= upTo ? "bg-sunk" : c > 0 ? "bg-ink/70" : "bg-rule", isCurrent && i === upTo - 1 && "outline outline-1 outline-offset-1 outline-accent")}
              style={{ height: i >= upTo || c === 0 ? 3 : `${Math.max(4, (c / max) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted tabular-nums" aria-hidden>
          <span>1</span>
          <span>{Math.ceil(days.length / 2)}</span>
          <span>{days.length}</span>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-px border-t border-rule bg-rule text-[12.5px]">
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">{isCurrent ? "Até hoje" : "No mês"}</dt>
          <dd className="num text-[15px] font-[600]">{formatBRL(total)}</dd>
        </div>
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">Média por dia</dt>
          <dd className="num text-[15px] font-[600]">{formatBRL(Math.round(total / Math.max(upTo, 1)))}</dd>
        </div>
        <div className="bg-paper px-4 py-2.5 md:px-5">
          <dt className="text-muted">Dias sem gasto</dt>
          <dd className="num text-[15px] font-[600]">
            {elapsed.filter((c) => c === 0).length}
            <span className="text-[13px] font-[450] text-muted"> de {upTo}</span>
          </dd>
        </div>
      </dl>
      {total > 0 && (
        <p className="border-t border-rule px-4 py-2 text-[13px] text-muted md:px-5">
          Dia com mais gasto: <span className="text-ink">dia {busiest + 1}</span>, <span className="num text-ink">{formatBRL(elapsed[busiest])}</span>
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

/** Card installments and loans still running, the ones ending first on top. */
export function Commitments({ cards, loans, from }) {
  const rows = commitmentsEnding(cards, loans, from);
  if (!rows.length) return null;
  const monthly = rows.reduce((t, r) => t + r.monthlyCents, 0);
  return (
    <Section title="Parcelas que ainda correm" hint={`${plural(rows.length, "compromisso", "compromissos")} · ${formatBRL(monthly)} por mês hoje · ${formatBRL(rows.reduce((t, r) => t + r.leftCents, 0))} no total`}>
      <ul className="divide-y divide-rule border-t border-rule">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <ItemChip name={r.icon} color={r.color} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{r.name}</span>
              <span className="block text-[13px] text-muted">
                {r.where} · {plural(r.leftCount, "parcela", "parcelas")} · última em {monthShort(r.lastMonth)}
              </span>
            </span>
            <span className="text-right">
              <span className="num block text-[14px]">{formatBRL(r.monthlyCents)}</span>
              <span className="num block text-[12.5px] text-muted">falta {formatBRL(r.leftCents)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Subscriptions charged on cards: per month and per year. */
export function Subscriptions({ cards }) {
  const { list, monthlyCents } = cardSubscriptions(cards);
  if (!list.length) return null;
  return (
    <Section title="Assinaturas no cartão" hint={`${formatBRL(monthlyCents)} por mês · ${formatBRL(monthlyCents * 12)} em 12 meses`}>
      <ul className="divide-y divide-rule border-t border-rule">
        {list.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <ItemChip name={s.icon} color={s.color} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{s.name}</span>
              <span className="block text-[13px] text-muted">
                {s.cardName}
                {s.endMonth ? ` · até ${monthShort(s.endMonth)}` : ""}
              </span>
            </span>
            <span className="num text-[14px]">{formatBRL(s.amountCents)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Open debts to people: these are outside the month sheet until paid. */
export function DebtsOverview({ debts, totals }) {
  const open = (debts ?? []).filter((d) => !d.isSettled).sort((a, b) => (a.dueDate ?? "9999") < (b.dueDate ?? "9999") ? -1 : 1);
  if (!open.length) return null;
  return (
    <Section
      title="Dívidas com pessoas"
      hint={`${formatBRL(totals?.owedCents ?? 0)} em aberto · ficam fora das contas do mês até você pagar`}
      action={<Link to="/dinheiro#dividas" className="text-[13px] font-[540] text-accent hover:underline">Abrir</Link>}
    >
      <ul className="divide-y divide-rule border-t border-rule">
        {open.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
            <span className="min-w-0">
              <span className="block truncate text-[14px]">
                {d.person}
                {d.description ? <span className="text-muted"> · {d.description}</span> : null}
              </span>
              <span className={cn("block text-[13px]", d.isOverdue ? "font-[560] text-late" : "text-muted")}>
                {d.dueDate ? `${d.isOverdue ? "venceu" : "até"} ${formatDate(d.dueDate)}` : "sem data"}
              </span>
            </span>
            <span className="num text-[14px]">{formatBRL(d.remainingCents)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Two columns that end at about the same height: each block goes to the
 * shorter column, using an estimate of its height (`h`, in px). On phones the
 * blocks stay in their original order, one under the other.
 * @param {{ blocks: { key: string, node: React.ReactNode, h: number }[] }} props
 */
export function Balanced({ blocks }) {
  const shown = blocks.filter((b) => b.node);
  // Few blocks (≤ 8): try every split, keep the most even one; the first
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
