import { ChevronDown, CreditCard, FastForward, MoreHorizontal, Pencil, Plus, Power, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ItemChip } from "@/components/ui/ItemIcon";
import { PageHeader } from "@/components/ui/Layout";
import { Menu } from "@/components/ui/Menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { InkBar, RollingMoney } from "@/features/month/SheetBits";
import { PrepayDialog } from "@/features/prepay/PrepayDialog";
import { prepaidRange } from "@/features/prepay/prepay";
import { api } from "@/lib/api";
import { invoiceMonthFor } from "@/lib/cards";
import { cn } from "@/lib/cn";
import { formatDate, today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { currentMonth, monthShort } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { CardFormDialog } from "./CardFormDialog";
import { PurchaseFormDialog } from "./PurchaseFormDialog";

function RowMenu({ label, items }) {
  return (
    <Menu
      items={items}
      trigger={(props) => (
        <button
          type="button"
          onClick={props.toggle}
          aria-expanded={props["aria-expanded"]}
          aria-haspopup="menu"
          aria-label={label}
          className="grid size-8 place-items-center rounded-full text-faint opacity-70 transition hover:bg-sunk hover:text-ink group-hover/row:opacity-100"
        >
          <MoreHorizontal className="size-4" />
        </button>
      )}
    />
  );
}

/** Next invoices of a card, as small month tiles linking to the sheet. */
function UpcomingInvoices({ card }) {
  const now = currentMonth();
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {card.upcoming.map((inv) => (
        <Link
          key={inv.month}
          to={inv.month === now ? "/mes" : `/mes/${inv.month}`}
          className={cn(
            "rounded-[10px] border px-3 py-2 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-accent",
            inv.month === now ? "border-accent/40 bg-accent-soft" : "border-rule bg-paper",
          )}
        >
          <span className="flex items-center justify-between text-[11.5px] text-muted">
            {monthShort(inv.month)}
            {inv.status === "PAID" && <span className="font-[600] text-paid">paga</span>}
          </span>
          <span className={cn("num block text-[14px]", inv.amountCents === 0 && "text-faint", inv.status === "PAID" && "text-muted")}>{formatBRL(inv.amountCents)}</span>
          {inv.advancedCents > 0 && <span className="block text-[11px] text-paid">−{formatBRL(inv.advancedCents)} adiantado</span>}
        </Link>
      ))}
    </div>
  );
}

/** Invoice open today: prepaid installments are charged in it. */
function openInvoiceOf(card) {
  return invoiceMonthFor(today(), card.closingDay, card.dueDay);
}

/** Installments that can be paid ahead: open ones in later invoices. */
function prepayCandidates(card, purchase) {
  const open = openInvoiceOf(card);
  return purchase.installments.filter((i) => i.status === "PENDING" && i.month > open);
}

function PurchaseRow({ card, purchase, onEdit, onDelete, onPrepay, onUndoPrepay }) {
  const [open, setOpen] = useState(false);
  const each = purchase.installments[purchase.installments.length - 1]?.amountCents ?? 0;
  const prepayments = purchase.prepayments ?? [];
  const latest = prepayments.reduce((m, p) => (!m || p.fromNumber < m.fromNumber ? p : m), null);
  return (
    <li className="group/row">
      <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-3 px-4 py-3 sm:grid-cols-[auto_1fr_150px_130px_auto]">
        <ItemChip name={purchase.icon} color={purchase.color} size="sm" />
        <button type="button" onClick={() => setOpen((o) => !o)} className="min-w-0 text-left" aria-expanded={open}>
          <p className={cn("flex items-center gap-1.5 truncate text-[14px] font-[520]", purchase.isFinished && "text-muted")}>
            {purchase.description}
            <ChevronDown className={cn("size-3.5 shrink-0 text-faint transition-transform", open && "rotate-180")} aria-hidden />
          </p>
          <p className="truncate text-[12px] text-faint">
            {purchase.installmentCount}× {formatBRL(each)} · {monthShort(purchase.firstMonth)} → {monthShort(purchase.lastMonth)}
            {purchase.discountCents > 0 && <span className="text-warn"> · desconto {formatBRL(purchase.discountCents)}</span>}
          </p>
        </button>
        <div className="hidden sm:block">
          <InkBar ratio={purchase.paidCount / purchase.installmentCount} />
          <p className="mt-1 text-[12px] text-muted tabular-nums">
            {purchase.isFinished ? "quitada" : `${purchase.paidCount} de ${purchase.installmentCount} pagas`}
          </p>
        </div>
        <div className="text-right">
          <p className={cn("num text-[14px]", purchase.isFinished && "text-faint")}>{formatBRL(purchase.remainingCents)}</p>
          <p className="text-[11.5px] text-faint">{purchase.isFinished ? "nada a pagar" : "falta pagar"}</p>
          {/* progress on phones (the bar column is hidden there) */}
          {!purchase.isFinished && <p className="text-[11.5px] text-muted tabular-nums sm:hidden">{purchase.paidCount}/{purchase.installmentCount} pagas</p>}
        </div>
        <RowMenu
          label={`Ações para ${purchase.description}`}
          items={[
            { label: "Adiantar parcelas", icon: FastForward, onSelect: onPrepay, hidden: !card.isActive || prepayCandidates(card, purchase).length === 0 },
            { label: "Editar", icon: Pencil, onSelect: onEdit },
            { label: "Excluir", icon: Trash2, onSelect: onDelete, danger: true, hidden: purchase.isLocked },
          ]}
        />
      </div>
      {open && (
        <div className="flex flex-wrap gap-1.5 border-t border-dashed border-rule bg-sunk/50 px-4 py-3 animate-[fade-up_200ms_ease-out] sm:pl-[60px]">
          {purchase.installments.map((i) => (
            <span
              key={i.number}
              title={`${i.number}ª parcela · ${monthShort(i.month)} · ${formatBRL(i.amountCents)}`}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] tabular-nums",
                i.status === "PAID"
                  ? "bg-paid-soft text-paid"
                  : i.status === "PREPAID"
                    ? "bg-warn-soft text-warn"
                    : i.month === currentMonth()
                      ? "bg-accent-soft text-accent"
                      : "bg-paper text-muted ring-1 ring-rule",
              )}
            >
              {i.number}/{purchase.installmentCount} · {i.status === "PREPAID" ? "adiantada" : monthShort(i.month)}
            </span>
          ))}
          {prepayments.length > 0 && (
            <ul className="mt-1.5 w-full space-y-1">
              {prepayments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px] text-muted">
                  <span>
                    {prepaidRange(p)} adiantada{p.count > 1 ? "s" : ""} em {formatDate(p.date)} · pagou <span className="num text-ink">{formatBRL(p.paidCents)}</span>
                    {p.discountCents > 0 && (
                      <>
                        {" "}
                        · desconto <span className="num font-[600] text-warn">{formatBRL(p.discountCents)}</span>
                      </>
                    )}{" "}
                    · fatura de {monthShort(p.invoiceMonth)}
                  </span>
                  {p.id === latest?.id && (
                    <button type="button" onClick={() => onUndoPrepay(p)} className="inline-flex items-center gap-1 text-[12.5px] font-[540] text-accent hover:underline">
                      <Undo2 className="size-3.5" aria-hidden /> Desfazer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function CardSheet({ card, onEdit, onToggle, onDelete, onAddPurchase, onEditPurchase, onDeletePurchase, onPrepay, onUndoPrepay }) {
  const [showFinished, setShowFinished] = useState(false);
  const active = card.purchases.filter((p) => !p.isFinished);
  const finished = card.purchases.filter((p) => p.isFinished);
  const list = showFinished ? card.purchases : active;
  const current = card.upcoming[0];

  return (
    <section className={cn("sheet overflow-hidden", !card.isActive && "opacity-60")}>
      {/* Header */}
      <div className="group/row flex flex-wrap items-center gap-4 px-5 py-4">
        <ItemChip name={card.icon} color={card.color} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[16px] font-[620]">
            {card.name}
            {!card.isActive && <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-[500] text-muted">inativo</span>}
          </h2>
          <p className="text-[12.5px] text-muted">
            fecha dia {card.closingDay} · vence dia {card.dueDay}
          </p>
        </div>
        <div className="text-right">
          <p className="label">Fatura de {monthShort(current.month)}</p>
          <RollingMoney cents={current.amountCents} className="display block text-[22px]" />
          {current.advancedCents > 0 && <p className="text-[12px] text-paid">já adiantado {formatBRL(current.advancedCents)}</p>}
        </div>
        <RowMenu
          label={`Ações para ${card.name}`}
          items={[
            { label: "Editar cartão", icon: Pencil, onSelect: onEdit },
            { label: card.isActive ? "Desativar" : "Reativar", icon: Power, onSelect: onToggle },
            { label: "Excluir", icon: Trash2, onSelect: onDelete, danger: true },
          ]}
        />
      </div>

      {card.limitCents && (
        <div className="px-5 pb-4">
          <InkBar ratio={card.usedCents / card.limitCents} />
          <p className="mt-1.5 text-[12px] text-muted">
            <span className="num text-ink">{formatBRL(card.usedCents)}</span> comprometido de {formatBRL(card.limitCents)} · livre{" "}
            <span className="num text-ink">{formatBRL(Math.max(0, card.limitCents - card.usedCents))}</span>
          </p>
        </div>
      )}

      <div className="border-t border-rule px-5 py-4">
        <p className="label mb-2">Próximas faturas</p>
        <UpcomingInvoices card={card} />
      </div>

      {/* Subscriptions (fixed bills charged on this card) */}
      {card.subscriptions?.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-3 section-head px-4 py-1.5">
            <span className="label text-muted">Assinaturas · todo mês na fatura</span>
            <span className="text-[12px] text-muted tabular-nums">{formatBRL(card.subscriptions.reduce((t, s) => t + s.amountCents, 0))}/mês</span>
          </div>
          <ul className="divide-y divide-rule">
            {card.subscriptions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                <ItemChip name={s.icon} color={s.color} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[14px]">{s.name}</span>
                <span className="num text-[14px]">{formatBRL(s.amountCents)}</span>
              </li>
            ))}
          </ul>
          <p className="px-4 pb-3 text-[12px] text-faint">Para mudar, edite em Contas fixas.</p>
        </>
      )}

      {/* Purchases */}
      <div className="flex items-center justify-between gap-3 section-head px-4 py-1.5">
        <span className="label text-muted">Compras parceladas · {active.length} em andamento</span>
        {finished.length > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-muted">
            quitadas ({finished.length})
            <Switch checked={showFinished} onChange={setShowFinished} label="Mostrar compras quitadas" />
          </label>
        )}
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-rule stagger">
          {list.map((p) => (
            <PurchaseRow
              key={p.id}
              card={card}
              purchase={p}
              onEdit={() => onEditPurchase(p)}
              onDelete={() => onDeletePurchase(p)}
              onPrepay={() => onPrepay(p)}
              onUndoPrepay={(pre) => onUndoPrepay(p, pre)}
            />
          ))}
        </ul>
      )}
      {card.isActive && (
        <button type="button" onClick={onAddPurchase} className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] text-faint transition-colors hover:bg-highlight-soft hover:text-accent">
          <Plus className="size-3.5" aria-hidden /> nova compra parcelada
        </button>
      )}
    </section>
  );
}

export function CardsPage() {
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const { data: cards, error, loading, reload } = useApi("/cards", { includeInactive: showInactive });
  const [cardForm, setCardForm] = useState({ open: false, card: null });
  const [purchaseForm, setPurchaseForm] = useState({ open: false, cardId: null, purchase: null });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [prepay, setPrepay] = useState(null); // { card, purchase }

  async function undoPrepay(purchase, prepayment) {
    try {
      await api(`/card-purchases/${purchase.id}/prepayments/${prepayment.id}`, { method: "DELETE" });
      toast.success("Adiantamento desfeito. As parcelas voltaram para as faturas.");
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  const activeCards = (cards ?? []).filter((c) => c.isActive);
  const totalCurrent = activeCards.reduce((t, c) => t + c.upcoming[0].amountCents, 0);
  const totalOpen = activeCards.reduce((t, c) => t + c.usedCents, 0);

  async function toggle(card) {
    try {
      await api(`/cards/${card.id}`, { method: "PATCH", body: { isActive: !card.isActive } });
      toast.success(card.isActive ? "Cartão desativado. As faturas futuras saíram dos meses." : "Cartão reativado.");
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      const path = toDelete.type === "card" ? `/cards/${toDelete.item.id}` : `/card-purchases/${toDelete.item.id}`;
      await api(path, { method: "DELETE" });
      toast.success("Excluído.");
      setToDelete(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Cartões"
        title="Faturas e parcelas"
        description="Cada cartão vira uma linha no mês com o total da fatura. As compras parceladas entram sozinhas nas próximas faturas e vão sumindo conforme você paga."
        actions={
          <>
            <Button variant="secondary" onClick={() => setPurchaseForm({ open: true, cardId: null, purchase: null })} disabled={activeCards.length === 0}>
              <Plus className="size-4" aria-hidden /> Compra parcelada
            </Button>
            <Button onClick={() => setCardForm({ open: true, card: null })}>
              <Plus className="size-4" aria-hidden /> Novo cartão
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !cards ? (
        <Skeleton className="h-80" />
      ) : cards.length === 0 && !showInactive ? (
        <EmptyState
          icon={CreditCard}
          title="Cadastre seu primeiro cartão"
          description="Só o nome, o dia que fecha e o dia que vence. A fatura passa a aparecer todo mês na sua lista."
          action={
            <Button onClick={() => setCardForm({ open: true, card: null })}>
              <Plus className="size-4" aria-hidden /> Novo cartão
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sheet px-5 py-4">
              <p className="label">Faturas deste mês</p>
              <RollingMoney cents={totalCurrent} className="display mt-1 block text-[24px]" />
            </div>
            <div className="sheet px-5 py-4">
              <p className="label">Parcelado a pagar</p>
              <RollingMoney cents={totalOpen} className="display mt-1 block text-[24px]" />
            </div>
            <div className="sheet flex items-center justify-between gap-3 px-5 py-4">
              <div>
                <p className="label">Cartões</p>
                <p className="display mt-1 text-[24px]">{activeCards.length}</p>
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-muted">
                inativos
                <Switch checked={showInactive} onChange={setShowInactive} label="Mostrar cartões inativos" />
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {cards.map((card) => (
              <CardSheet
                key={card.id}
                card={card}
                onEdit={() => setCardForm({ open: true, card })}
                onToggle={() => toggle(card)}
                onDelete={() => setToDelete({ type: "card", item: card })}
                onAddPurchase={() => setPurchaseForm({ open: true, cardId: card.id, purchase: null })}
                onEditPurchase={(p) => setPurchaseForm({ open: true, cardId: card.id, purchase: p })}
                onDeletePurchase={(p) => setToDelete({ type: "purchase", item: p })}
                onPrepay={(p) => setPrepay({ card, purchase: p })}
                onUndoPrepay={undoPrepay}
              />
            ))}
          </div>
        </>
      )}

      <PrepayDialog
        open={Boolean(prepay)}
        onClose={() => setPrepay(null)}
        onSaved={reload}
        title={prepay ? `Adiantar parcelas · ${prepay.purchase.description}` : ""}
        path={prepay ? `/card-purchases/${prepay.purchase.id}/prepay` : ""}
        count={prepay?.purchase.installmentCount ?? 0}
        candidates={prepay ? prepayCandidates(prepay.card, prepay.purchase) : []}
        note={
          prepay && (
            <>
              O valor pago entra na <strong className="text-ink">fatura de {monthShort(openInvoiceOf(prepay.card))}</strong> do {prepay.card.name}, e essas parcelas saem das próximas
              faturas.
            </>
          )
        }
      />
      <CardFormDialog open={cardForm.open} card={cardForm.card} onClose={() => setCardForm({ open: false, card: null })} onSaved={reload} />
      <PurchaseFormDialog
        open={purchaseForm.open}
        cards={purchaseForm.purchase ? cards : activeCards}
        cardId={purchaseForm.cardId}
        purchase={purchaseForm.purchase}
        onClose={() => setPurchaseForm({ open: false, cardId: null, purchase: null })}
        onSaved={reload}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={toDelete?.type === "card" ? "Excluir cartão?" : "Excluir compra?"}
        description={
          toDelete?.type === "card"
            ? `"${toDelete?.item.name}" e as compras dele serão excluídos. Se já tiver fatura paga, desative em vez de excluir.`
            : `"${toDelete?.item.description}" sai das faturas que ainda não foram pagas.`
        }
      />
    </div>
  );
}
