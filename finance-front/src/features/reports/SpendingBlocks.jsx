import { ChevronDown, CreditCard, RefreshCw, Repeat2, Tag } from "lucide-react";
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
    <Section icon={Repeat2} title="O que mais se repete" help="Compras avulsas (Pix, débito, dinheiro ou cartão à vista) feitas mais de uma vez no mês, por categoria. A compra no cartão conta no mês em que foi feita, mesmo sendo paga na fatura seguinte. Toque numa linha para ver cada compra.">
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
                      {(l, i) => <LineRow key={`${l.name}-${i}`} line={{ ...l, source: l.cardOneOff ? "CARD" : null }} />}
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
    <Section icon={RefreshCw} title="Assinaturas" hint={subs.list.length ? `${formatBRL(subs.monthlyCents)} por mês · ${formatBRL(subs.monthlyCents * 12)} em 12 meses` : undefined}>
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

const PARTS = [
  { key: "installmentsCents", label: "Parcelas", color: "#6b8cf0" },
  { key: "subscriptionsCents", label: "Assinaturas", color: "#4fa3a3" },
  { key: "lumpCents", label: "Avulsos", color: "#8a93a6" },
];

/**
 * The month's card invoices, full width: the total of all of them split into
 * installments, subscriptions and "avulsos no cartão", then one tile per card
 * with the same split. A card opens to its lines.
 */
export function CardInvoices({ cards, lines }) {
  const [open, setOpen] = useState(null);
  const total = cards.reduce((t, c) => t + c.totalCents, 0);
  const sums = PARTS.map((p) => ({ ...p, cents: cards.reduce((t, c) => t + c[p.key], 0) })).filter((p) => p.cents > 0);
  const bar = (row, h) => (
    <span className={cn("flex gap-[2px] overflow-hidden rounded-full bg-sunk", h)} aria-hidden>
      {PARTS.filter((p) => row[p.key] > 0).map((p) => (
        <span key={p.key} className="origin-left animate-[ink-fill_700ms_cubic-bezier(.2,.8,.2,1)_backwards]" style={{ background: p.color, flexGrow: row[p.key], flexBasis: 0 }} />
      ))}
    </span>
  );

  return (
    <Section
      icon={CreditCard}
      title="Faturas dos cartões"
      help="Do que cada fatura é feita: parcelas de compras, assinaturas e avulsos. “Avulsos” são gastos de uma vez só no cartão que não foram lançados como compra no app; lançando a compra, ela sai daqui e vai para a categoria certa. Toque no cartão para ver as compras."
      action={<span className="num text-[18px] font-[700]">{formatBRL(total)}</span>}
    >
      {/* All invoices together (with a single card the tile below already says it) */}
      <div className={cn("px-4 pb-4 md:px-5", cards.length < 2 && "hidden")}>
        {bar(Object.fromEntries(sums.map((p) => [p.key, p.cents])), "h-[14px]")}
        <dl className="mt-3 grid grid-cols-3 gap-3">
          {sums.map((p) => (
            <div key={p.key}>
              <dt className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} aria-hidden />
                {p.label}
              </dt>
              <dd className="num text-[17px] font-[650]">{formatBRL(p.cents)}</dd>
              <dd className="text-[12.5px] text-muted">{pct(p.cents / Math.max(total, 1))} do total</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* One tile per card */}
      <ul className="grid gap-px border-t border-rule bg-rule md:grid-cols-2">
        {cards.map((c) => {
          const isOpen = open === c.id;
          const own = lines.filter((l) => l.invoiceId === c.id);
          return (
            <li key={c.id} className="bg-paper md:last:odd:col-span-2">
              <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-sunk md:px-5">
                <span className="flex items-center gap-3">
                  <ItemChip name={c.icon} color={c.color} size="sm" />
                  <span className="flex min-w-0 flex-1 items-center gap-1 text-[15px] font-[600]">
                    <span className="truncate">{c.name}</span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </span>
                  <span className="num text-[16px] font-[680]">{formatBRL(c.totalCents)}</span>
                </span>
                <span className="mt-2.5 block">{bar(c, "h-[10px]")}</span>
                <span className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
                  {PARTS.filter((p) => c[p.key] > 0).map((p) => (
                    <span key={p.key} className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
                      {p.label.toLowerCase()} <span className="num font-[560] text-ink">{formatBRL(c[p.key])}</span>
                    </span>
                  ))}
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
    </Section>
  );
}
