import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Tag } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ItemChip } from "@/components/ui/ItemIcon";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { monthLabel, monthShort, shiftMonth } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { byCategory, cardInvoices, categoryChange, monthSubscriptions, repeatedSpending, smallSpending, spendingLines } from "./insights";
import { Balanced, Metrics, Section } from "./ReportBlocks";

const SMALL_LIMIT = 5000; // R$ 50
const pct = (v) => `${Math.round(v * 100)}%`;
const times = (n) => `${n}×`;

/** "↑ R$ 40 (+25%)" against the month before; neutral colors (no judgment). */
function Change({ deltaCents, previousCents }) {
  if (!deltaCents) return <span className="text-[12.5px] text-muted">igual a antes</span>;
  const up = deltaCents > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 text-[12.5px] text-muted">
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

/** Where the money goes: category groups, open to their subcategories. */
function WhereItGoes({ rows, change, total }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(...rows.map((r) => r.cents), 1);
  return (
    <Section title="Onde mais sai" hint={`${formatBRL(total)} no mês, por categoria`}>
      <ul className="border-t border-rule md:grid md:grid-cols-2">
        {rows.map((r) => {
          const expandable = r.children.length > 0;
          const isOpen = open === r.key;
          return (
            <li key={r.key} className="border-b border-rule last:border-b-0 md:odd:border-r md:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
              <button
                type="button"
                onClick={() => expandable && setOpen(isOpen ? null : r.key)}
                aria-expanded={expandable ? isOpen : undefined}
                className={cn("block w-full px-4 py-2.5 text-left md:px-5", expandable && "hover:bg-sunk")}
              >
                <span className="flex items-center gap-2.5">
                  <ItemChip name={r.icon} color={r.color} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1 truncate text-[14px] font-[540]">
                        {r.label}
                        {expandable && <ChevronDown className={cn("size-3.5 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />}
                      </span>
                      <span className="num shrink-0 text-[14px] font-[560]">{formatBRL(r.cents)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-3 text-[12.5px] text-muted">
                      <span>
                        {pct(r.share)} · {r.count} {r.count === 1 ? "lançamento" : "lançamentos"}
                      </span>
                      {change && change[r.key] && <Change {...change[r.key]} />}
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
                <ul className="border-t border-dashed border-rule bg-sunk/50 py-1.5 pl-[60px] pr-4 animate-[fade-up_160ms_ease-out] md:pr-5">
                  {r.children.map((c) => (
                    <li key={c.key} className="flex items-baseline justify-between gap-3 py-1 text-[13px]">
                      <span className="truncate">{c.label}</span>
                      <span className="flex shrink-0 items-baseline gap-2">
                        <span className="text-[12.5px] text-muted">{times(c.count)}</span>
                        <span className="num">{formatBRL(c.cents)}</span>
                      </span>
                    </li>
                  ))}
                  {r.cents - r.children.reduce((t, c) => t + c.cents, 0) > 0 && (
                    <li className="flex items-baseline justify-between gap-3 py-1 text-[13px] text-muted">
                      <span>{r.label} (outros)</span>
                      <span className="num">{formatBRL(r.cents - r.children.reduce((t, c) => t + c.cents, 0))}</span>
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/**
 * "Gastos": where the money goes in a month — categories (vs the month
 * before), small purchases that add up, what repeats, subscriptions and
 * what each card invoice is made of.
 * @param {{ start: string, now: string, categories: object[] }} props
 */
export function SpendingWindow({ start, now, categories }) {
  const [month, setMonth] = useState(now);
  const prev = shiftMonth(month, -1);
  const cur = useApi(`/months/${month}`);
  const before = useApi(prev >= start ? `/months/${prev}` : null);
  const data = cur.data?.month === month ? cur.data : null;

  if (cur.error) return <ErrorState error={cur.error} onRetry={cur.reload} />;

  const nav = (
    <div className="flex items-center justify-between gap-3 rounded-[12px] border border-rule bg-paper px-2 py-1.5">
      <button
        type="button"
        onClick={() => setMonth(prev)}
        disabled={prev < start}
        aria-label="Mês anterior"
        className="grid size-9 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink disabled:opacity-30"
      >
        <ChevronLeft className="size-4" />
      </button>
      <p className="text-[15px] font-[600]">
        {monthLabel(month)}
        {month === now && <span className="ml-1.5 text-[13px] font-[450] text-muted normal-case">até hoje</span>}
      </p>
      <button
        type="button"
        onClick={() => setMonth(shiftMonth(month, 1))}
        disabled={month >= now}
        aria-label="Próximo mês"
        className="grid size-9 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink disabled:opacity-30"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
  if (!data) {
    return (
      <>
        {nav}
        <Skeleton className="h-96" />
      </>
    );
  }

  const lines = spendingLines(data.items);
  const rows = byCategory(lines, categories);
  const previousRows = before.data?.month === prev ? byCategory(spendingLines(before.data.items), categories) : null;
  const change = previousRows ? categoryChange(rows, previousRows) : null;
  const small = smallSpending(lines, categories, SMALL_LIMIT);
  const smallTotal = small.reduce((t, r) => t + r.cents, 0);
  const repeated = repeatedSpending(lines).slice(0, 8);
  const subs = monthSubscriptions(data.items, categories);
  const cards = cardInvoices(data.items);
  const uncategorized = lines.filter((l) => !l.categoryId && l.group?.key !== "card-lump");
  const s = data.summary;
  const total = lines.reduce((t, l) => t + l.amountCents, 0);

  // Pace for the month still running: what the small purchases reach at this rate.
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const elapsed = month === now ? Number(today().slice(8, 10)) : daysInMonth;
  const projected = (cents) => Math.round((cents / Math.max(elapsed, 1)) * daysInMonth);

  return (
    <>
      {nav}
      <Metrics
        label="Como o dinheiro saiu"
        items={[
          { label: "Saiu no mês", value: formatBRL(s.expenses.plannedCents), hint: `${s.expenses.count} contas e gastos` },
          {
            label: "Pix, débito e dinheiro",
            value: formatBRL(s.expenses.bySource.oneOff),
            hint: s.expenses.plannedCents ? `${pct(s.expenses.bySource.oneOff / s.expenses.plannedCents)} do total` : null,
          },
          {
            label: "Cartões",
            value: formatBRL(s.expenses.bySource.cards),
            hint: s.expenses.plannedCents ? `${pct(s.expenses.bySource.cards / s.expenses.plannedCents)} do total` : null,
          },
          { label: "Contas fixas e parcelas", value: formatBRL(s.expenses.bySource.recurring + s.expenses.bySource.loans) },
        ]}
      />

      {uncategorized.length > 0 && (
        <Link to={month === now ? "/mes" : `/mes/${month}`} className="sheet flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk">
          <Tag className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1 text-[13.5px]">
            <strong className="font-[600]">
              {uncategorized.length} {uncategorized.length === 1 ? "gasto sem categoria" : "gastos sem categoria"}
            </strong>{" "}
            ({formatBRL(uncategorized.reduce((t, l) => t + l.amountCents, 0))}). Abra o mês e edite para escolher a categoria.
          </span>
        </Link>
      )}

      {rows.length > 0 ? (
        <>
          <WhereItGoes rows={rows} change={change} total={total} />
          <Balanced
            blocks={[
              {
                key: "small",
                h: 95 + Math.max(small.length, 1) * 60,
                node: (
                  <Section title="Pequenos gastos que somam" hint={`Pix, débito e dinheiro de até ${formatBRL(SMALL_LIMIT)} cada · ${formatBRL(smallTotal)} no mês`}>
                    {small.length ? (
                      <ul className="divide-y divide-rule border-t border-rule">
                        {small.map((r) => (
                          <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                            <ItemChip name={r.icon} color={r.color} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14px]">{r.label}</span>
                              <span className="block text-[13px] text-muted">
                                {times(r.count)} · média {formatBRL(r.avgCents)}
                                {month === now && r.count > 1 && elapsed < daysInMonth && <> · nesse ritmo, ~{formatBRL(projected(r.cents))} no mês</>}
                              </span>
                            </span>
                            <span className="num text-[14px] font-[560]">{formatBRL(r.cents)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="border-t border-rule px-4 py-3 text-[13px] text-muted md:px-5">Nenhum gasto pequeno no mês.</p>
                    )}
                  </Section>
                ),
              },

              {
                key: "repeated",
                h: 95 + repeated.length * 48,
                node: repeated.length > 0 && (
                  <Section title="Gastos que se repetem" hint="Mesmo nome mais de uma vez no mês">
                    <ul className="divide-y divide-rule border-t border-rule">
                      {repeated.map((r) => (
                        <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                          <ItemChip name={r.icon} color={r.color} size="sm" />
                          <span className="min-w-0 flex-1 truncate text-[14px]">{r.name}</span>
                          <span className="text-[13px] text-muted">{times(r.count)}</span>
                          <span className="num w-24 text-right text-[14px]">{formatBRL(r.cents)}</span>
                        </li>
                      ))}
                    </ul>
                  </Section>
                ),
              },

              {
                key: "subs",
                h: 95 + Math.max(subs.list.length, 1) * 58,
                node: (
                  <Section title="Assinaturas" hint={subs.list.length ? `${formatBRL(subs.monthlyCents)} por mês · ${formatBRL(subs.monthlyCents * 12)} em 12 meses` : undefined}>
                    {subs.list.length ? (
                      <ul className="divide-y divide-rule border-t border-rule">
                        {subs.list.map((x) => (
                          <li key={x.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                            <ItemChip name={x.icon} color={x.color} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14px]">{x.name}</span>
                              <span className="block text-[13px] text-muted">{x.where}</span>
                            </span>
                            <span className="num text-[14px]">{formatBRL(x.amountCents)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="border-t border-rule px-4 py-3 text-[13px] text-muted md:px-5">
                        Nenhuma assinatura no mês. Cadastre em Contas fixas (no cartão, se for cobrada nele) com a categoria Assinaturas.
                      </p>
                    )}
                  </Section>
                ),
              },

              {
                key: "cards",
                h: 120 + cards.length * 86,
                node: cards.length > 0 && (
                  <Section title="Faturas dos cartões" hint="Do que cada fatura é feita">
                    <ul className="divide-y divide-rule border-t border-rule">
                      {cards.map((c) => (
                        <li key={c.id} className="px-4 py-3 md:px-5">
                          <div className="flex items-center gap-3">
                            <ItemChip name={c.icon} color={c.color} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-[14px] font-[540]">{c.name}</span>
                            <span className="num text-[14px] font-[560]">{formatBRL(c.totalCents)}</span>
                          </div>
                          <div className="mt-2 flex h-[6px] gap-[2px] overflow-hidden rounded-full bg-sunk" aria-hidden>
                            {[
                              [c.installmentsCents, "bg-accent"],
                              [c.subscriptionsCents, "bg-[#4fa3a3]"],
                              [c.lumpCents, "bg-warn"],
                            ]
                              .filter(([v]) => v > 0)
                              .map(([v, color]) => (
                                <span key={color} className={color} style={{ flexGrow: v, flexBasis: 0 }} />
                              ))}
                          </div>
                          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="size-2 rounded-full bg-accent" aria-hidden />
                              parcelas <span className="num text-ink">{formatBRL(c.installmentsCents)}</span>
                            </span>
                            {c.subscriptionsCents > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-[#4fa3a3]" aria-hidden />
                                assinaturas <span className="num text-ink">{formatBRL(c.subscriptionsCents)}</span>
                              </span>
                            )}
                            {c.lumpCents > 0 && (
                              <span className="inline-flex items-center gap-1.5 text-warn">
                                <span className="size-2 rounded-full bg-warn" aria-hidden />
                                sem detalhe <span className="num font-[600]">{formatBRL(c.lumpCents)}</span>
                              </span>
                            )}
                          </p>
                        </li>
                      ))}
                    </ul>
                    {cards.some((c) => c.lumpCents > 0) && (
                      <p className="border-t border-rule px-4 py-2 text-[12.5px] text-muted md:px-5">
                        “Sem detalhe” é o valor da fatura que não está lançado como compra no app. Lançando as compras no cartão, elas entram nas categorias.
                      </p>
                    )}
                  </Section>
                ),
              },
            ]}
          />
        </>
      ) : (
        <section className="sheet px-5 py-6 text-[13.5px] text-muted">Nenhum gasto lançado em {monthShort(month)}.</section>
      )}
    </>
  );
}
