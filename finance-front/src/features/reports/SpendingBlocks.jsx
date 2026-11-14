import { ChevronDown, Tag } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ItemChip } from "@/components/ui/ItemIcon";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { LimitedList, LineRow, Section } from "./ReportBlocks";

/**
 * Spending patterns of a month (what used to be the "Gastos" window): what
 * repeats, subscriptions and what each card invoice is made of. Shown in
 * Agora and in Mês fechado.
 */

const pct = (v) => `${Math.round(v * 100)}%`;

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

/**
 * What was bought more than once in the month, paid on the spot, per
 * category: "Lanches e delivery · 6 compras · R$ 98,50". Opens to each one.
 * `rows` from repeatedByCategory.
 */
export function RepeatedSpending({ rows }) {
  const [open, setOpen] = useState(null);
  return (
    <Section title="O que mais se repete" hint="Compras no Pix, débito ou dinheiro feitas mais de uma vez no mês. Toque para ver cada uma.">
      {rows.length ? (
        <LimitedList items={rows}>
          {(r) => {
            const isOpen = open === r.key;
            return (
              <li key={r.key}>
                <button type="button" onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-sunk md:px-5">
                  <ItemChip name={r.icon} color={r.color} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[14px]">
                      <span className="truncate">{r.label}</span>
                      <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                    </span>
                    <span className="block text-[13px] text-muted">{r.count} compras no mês</span>
                  </span>
                  <span className="num text-[14px] font-[600]">{formatBRL(r.cents)}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-dashed border-rule bg-sunk/50 px-4 pt-1 pb-1 animate-[fade-up_160ms_ease-out] md:px-5">
                    <LimitedList items={r.lines} limit={6} plain>
                      {(l, i) => <LineRow key={`${l.name}-${i}`} line={{ ...l, source: null }} />}
                    </LimitedList>
                  </div>
                )}
              </li>
            );
          }}
        </LimitedList>
      ) : (
        <p className="border-t border-rule px-4 py-3 text-[13px] text-muted md:px-5">Nenhuma compra se repetiu neste mês.</p>
      )}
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

/** Each invoice of the month split into installments, subscriptions and "avulsos no cartão"; opens to its lines. */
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
                    [c.lumpCents, "bg-[#8a93a6]"],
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
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#8a93a6]" aria-hidden />
                      avulsos <span className="num text-ink">{formatBRL(c.lumpCents)}</span>
                      {c.totalCents > 0 && <span>({pct(c.lumpCents / c.totalCents)})</span>}
                    </span>
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-dashed border-rule bg-sunk/50 px-4 pt-1 pb-1 animate-[fade-up_160ms_ease-out] md:px-5">
                  <LimitedList items={own} limit={6} plain>
                    {(l, i) => <LineRow key={`${l.name}-${i}`} line={{ ...l, card: l.subscription ? "assinatura" : l.group?.key === "card-lump" ? "avulso" : "parcela" }} />}
                  </LimitedList>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {cards.some((c) => c.lumpCents > 0) && (
        <p className="border-t border-rule px-4 py-2 text-[12.5px] text-muted md:px-5">
          “Avulsos” são os gastos de uma vez só que você jogou no cartão sem lançar a compra no app. Lançando a compra (com a categoria), ela sai daqui e entra na categoria certa.
        </p>
      )}
    </Section>
  );
}
