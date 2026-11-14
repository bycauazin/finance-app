import { ChevronDown, Tag } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ItemChip } from "@/components/ui/ItemIcon";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { LimitedList, LineRow, Section } from "./ReportBlocks";
import { SMALL_LIMIT } from "./report-utils";

/**
 * Spending patterns of a month (what used to be the "Gastos" window): small
 * purchases that add up, what repeats, subscriptions and what each card
 * invoice is made of. Shown in Agora and in Mês fechado.
 */

const pct = (v) => `${Math.round(v * 100)}%`;
const times = (n) => `${n}×`;

/** Days of `month` and how many already passed (all of them for a past month). */
function pace(month, isCurrent) {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const elapsed = isCurrent ? Number(today().slice(8, 10)) : daysInMonth;
  return { daysInMonth, elapsed, projected: (cents) => Math.round((cents / Math.max(elapsed, 1)) * daysInMonth) };
}

/** Lines with no category: a shortcut to fix them in the month. */
export function UncategorizedNotice({ lines, month, isCurrent }) {
  const list = lines.filter((l) => !l.categoryId && l.group?.key !== "card-lump");
  if (!list.length) return null;
  return (
    <Link to={isCurrent ? "/mes" : `/mes/${month}`} className="sheet flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk">
      <Tag className="size-5 shrink-0 text-warn" aria-hidden />
      <span className="min-w-0 flex-1 text-[13.5px]">
        <strong className="font-[600]">
          {list.length} {list.length === 1 ? "gasto sem categoria" : "gastos sem categoria"}
        </strong>{" "}
        ({formatBRL(list.reduce((t, l) => t + l.amountCents, 0))}). Abra o mês e edite para escolher a categoria.
      </span>
    </Link>
  );
}

/** Small purchases (Pix/débito/dinheiro up to SMALL_LIMIT) per category. `rows` from smallSpending. */
export function SmallSpending({ rows, month, isCurrent }) {
  const { daysInMonth, elapsed, projected } = pace(month, isCurrent);
  const total = rows.reduce((t, r) => t + r.cents, 0);
  return (
    <Section title="Pequenos gastos que somam" hint={`Pix, débito e dinheiro de até ${formatBRL(SMALL_LIMIT)} cada · ${formatBRL(total)} no mês`}>
      {rows.length ? (
        <LimitedList items={rows}>
          {(r) => (
            <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
              <ItemChip name={r.icon} color={r.color} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{r.label}</span>
                <span className="block text-[13px] text-muted">
                  {times(r.count)} · média {formatBRL(r.avgCents)}
                  {isCurrent && r.count > 1 && elapsed < daysInMonth && <> · nesse ritmo, ~{formatBRL(projected(r.cents))} no mês</>}
                </span>
              </span>
              <span className="num text-[14px] font-[560]">{formatBRL(r.cents)}</span>
            </li>
          )}
        </LimitedList>
      ) : (
        <p className="border-t border-rule px-4 py-3 text-[13px] text-muted md:px-5">Nenhum gasto pequeno no mês.</p>
      )}
    </Section>
  );
}

export function RepeatedSpending({ rows }) {
  return (
    <Section title="Gastos que se repetem" hint="Mesmo nome mais de uma vez no mês">
      <LimitedList items={rows}>
        {(r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
            <ItemChip name={r.icon} color={r.color} size="sm" />
            <span className="min-w-0 flex-1 truncate text-[14px]">{r.name}</span>
            <span className="text-[13px] text-muted">{times(r.count)}</span>
            <span className="num w-24 text-right text-[14px]">{formatBRL(r.cents)}</span>
          </li>
        )}
      </LimitedList>
    </Section>
  );
}

export function Subscriptions({ subs }) {
  return (
    <Section title="Assinaturas" hint={subs.list.length ? `${formatBRL(subs.monthlyCents)} por mês · ${formatBRL(subs.monthlyCents * 12)} em 12 meses` : undefined}>
      {subs.list.length ? (
        <LimitedList items={subs.list}>
          {(x) => (
            <li key={x.key} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
              <ItemChip name={x.icon} color={x.color} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{x.name}</span>
                <span className="block text-[13px] text-muted">{x.where}</span>
              </span>
              <span className="num text-[14px]">{formatBRL(x.amountCents)}</span>
            </li>
          )}
        </LimitedList>
      ) : (
        <p className="border-t border-rule px-4 py-3 text-[13px] text-muted md:px-5">
          Nenhuma assinatura no mês. Cadastre em Contas fixas (no cartão, se for cobrada nele) com a categoria Assinaturas.
        </p>
      )}
    </Section>
  );
}

/** Each invoice of the month split into installments, subscriptions and "sem detalhe"; opens to its lines. */
export function CardInvoices({ cards, lines }) {
  const [open, setOpen] = useState(null);
  return (
    <Section title="Faturas dos cartões" hint="Do que cada fatura é feita. Toque no cartão para ver as compras.">
      <ul className="divide-y divide-rule border-t border-rule">
        {cards.map((c) => {
          const isOpen = open === c.id;
          const own = lines.filter((l) => l.invoiceId === c.id);
          return (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="block w-full px-4 py-3 text-left transition-colors hover:bg-sunk md:px-5">
                <span className="flex items-center gap-3">
                  <ItemChip name={c.icon} color={c.color} size="sm" />
                  <span className="flex min-w-0 flex-1 items-center gap-1 text-[14px] font-[560]">
                    <span className="truncate">{c.name}</span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </span>
                  <span className="num text-[14px] font-[600]">{formatBRL(c.totalCents)}</span>
                </span>
                <span className="mt-2 flex h-[6px] gap-[2px] overflow-hidden rounded-full bg-sunk" aria-hidden>
                  {[
                    [c.installmentsCents, "bg-accent"],
                    [c.subscriptionsCents, "bg-[#4fa3a3]"],
                    [c.lumpCents, "bg-warn"],
                  ]
                    .filter(([v]) => v > 0)
                    .map(([v, color]) => (
                      <span key={color} className={color} style={{ flexGrow: v, flexBasis: 0 }} />
                    ))}
                </span>
                <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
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
                      {c.totalCents > 0 && <span>({pct(c.lumpCents / c.totalCents)})</span>}
                    </span>
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-dashed border-rule bg-sunk/50 px-4 pt-1 pb-1 animate-[fade-up_160ms_ease-out] md:px-5">
                  <LimitedList items={own} limit={6} plain>
                    {(l, i) => <LineRow key={`${l.name}-${i}`} line={{ ...l, card: l.subscription ? "assinatura" : l.group?.key === "card-lump" ? "sem detalhe" : "parcela" }} />}
                  </LimitedList>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {cards.some((c) => c.lumpCents > 0) && (
        <p className="border-t border-rule px-4 py-2 text-[12.5px] text-muted md:px-5">
          “Sem detalhe” é a parte da fatura que não está lançada como compra no app. Lançando as compras no cartão, elas entram nas categorias.
        </p>
      )}
    </Section>
  );
}
