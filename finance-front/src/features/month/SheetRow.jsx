import { Ban, CalendarDays, ChevronDown, CircleCheck, ExternalLink, FastForward, MoreHorizontal, Pencil, Plus, Repeat, RotateCcw, Trash2, Undo2, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Menu } from "@/components/ui/Menu";
import { cn } from "@/lib/cn";
import { shownAmount } from "@/lib/amounts";
import { ItemChip, ItemIcon } from "@/components/ui/ItemIcon";
import { digitsToCents, formatBRL, formatCentsInput } from "@/lib/money";
import { daysUntil, monthShort } from "@/lib/months";
import { CheckBox, Stamp } from "./SheetBits";

/** Status column text for an unpaid line. */
function pendingStatus(item, timing) {
  const income = item.kind !== "EXPENSE";
  if (timing === "future") return { text: "previsto", tone: "faint" };
  if (item.dueDate) {
    const days = daysUntil(item.dueDate);
    if (days < 0) return { text: income ? "atrasado" : "atrasada", tone: "late" };
    if (days === 0) return { text: income ? "hoje" : "vence hoje", tone: "warn" };
    if (days <= 3) return { text: `em ${days} dia${days > 1 ? "s" : ""}`, tone: "warn" };
    return { text: income ? "a receber" : "a pagar", tone: "faint" };
  }
  if (timing === "past") return { text: "em aberto", tone: "late" };
  return { text: income ? "a receber" : "a pagar", tone: "faint" };
}

const TONE = { faint: "text-faint", late: "text-late", warn: "text-warn" };

/**
 * The line's date in words, so each group reads right: bills "vence", salary
 * "cai", one-off spending "gasto" (the day of the purchase), one-off income "entrou".
 */
function dateLabel(item) {
  if (!item.dueDate) return null;
  const day = Number(item.dueDate.slice(8));
  if (item.kind === "SALARY") return `cai dia ${day}`;
  if (item.kind !== "EXPENSE") return item.status === "PENDING" ? `cai dia ${day}` : `entrou dia ${day}`;
  if (["RECURRING", "CARD_INVOICE", "LOAN"].includes(item.source)) return `vence dia ${day}`;
  return `gasto dia ${day}`;
}

/** Where a line comes from, in words (short for phones, long for desktop). */
function describeOrigin(item) {
  if (item.source === "CARD_INVOICE") {
    const n = item.invoice?.installments.length ?? 0;
    const parts = n ? `${n} parcela${n > 1 ? "s" : ""}` : "sem parcelas";
    const extra = item.extraCents > 0 ? " + avulsos" : "";
    return { short: "fatura", long: `fatura do cartão · ${parts}${extra}` };
  }
  if (item.source === "LOAN") {
    const label = item.installment?.count ? `parcela ${item.installment.number}/${item.installment.count}` : "parcela";
    return { short: label, long: `empréstimo · ${label}` };
  }
  if (item.source === "RECURRING") return item.isOverridden ? { short: "fixa · editada", long: "fixa · editada neste mês" } : { short: "fixa", long: "fixa" };
  if (item.kind === "LOAN_RECEIVED") return { short: "empréstimo", long: "empréstimo recebido" };
  return item.kind === "EXTRA_INCOME" ? { short: "extra", long: "entrada extra" } : { short: "avulsa", long: "só neste mês" };
}

/** What makes up a card invoice: installments of the month + other spending, and (in green) what was paid ahead. */
function InvoiceBreakdown({ item }) {
  const { installments = [], subscriptions = [], extraCents = 0 } = item.invoice ?? {};
  return (
    <div className="border-t border-dashed border-rule bg-sunk/50 px-4 py-2.5 animate-[fade-up_200ms_ease-out] md:pl-[96px] md:pr-[168px]">
      {installments.length === 0 && subscriptions.length === 0 && extraCents === 0 ? (
        <p className="text-[12.5px] text-muted">Nenhuma parcela nesta fatura. Clique no valor para informar o total da fatura.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {installments.map((i) => (
            <li key={i.prepaymentId ?? i.purchaseId} className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="flex min-w-0 items-center gap-2 text-ink-2">
                <ItemIcon name={i.icon} className="size-3.5 shrink-0" style={{ color: i.color }} aria-hidden />
                <span className="truncate">{i.description}</span>
                <span className="shrink-0 text-faint tabular-nums">
                  {i.toNumber && i.toNumber !== i.number ? `${i.number}–${i.toNumber}` : i.number}/{i.count}
                  {i.prepaymentId && i.discountCents > 0 && <span className="text-warn"> · −{formatBRL(i.discountCents)}</span>}
                </span>
              </span>
              <span className="num shrink-0 text-ink-2">{formatBRL(i.amountCents)}</span>
            </li>
          ))}
          {subscriptions.map((s) => (
            <li key={s.recurringItemId} className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="flex min-w-0 items-center gap-2 text-ink-2">
                <ItemIcon name={s.icon} className="size-3.5 shrink-0" style={{ color: s.color }} aria-hidden />
                <span className="truncate">{s.name}</span>
                <span className="shrink-0 text-faint">assinatura</span>
              </span>
              <span className="num shrink-0 text-ink-2">{formatBRL(s.amountCents)}</span>
            </li>
          ))}
          {extraCents > 0 && (
            <li className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="text-ink-2">Avulsos no cartão</span>
              <span className="num text-ink-2">{formatBRL(extraCents)}</span>
            </li>
          )}
          {item.advances?.length > 0 && (
            <>
              <li className="mt-1 flex items-center justify-between gap-3 border-t border-dashed border-rule pt-1.5 text-[12.5px]">
                <span className="text-muted">Total da fatura</span>
                <span className="num text-ink-2">{formatBRL(item.amountCents)}</span>
              </li>
              {item.advances.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 text-[12.5px] font-[540] text-paid">
                  <span className="flex items-center gap-2">
                    <CircleCheck className="size-3.5 shrink-0" aria-hidden />
                    Adiantado em {a.date.slice(8, 10)}/{a.date.slice(5, 7)}
                  </span>
                  <span className="num">−{formatBRL(a.amountCents)}</span>
                </li>
              ))}
            </>
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * One line of the sheet. Click the amount to edit it like a spreadsheet
 * cell; for fixed bills you then choose "only this month" or "from now on".
 */
export function SheetRow({ item, index, timing, busy, fresh, monthTag, onToggle, onSaveAmount, onPayDetails, onEdit, onEditRule, onSkip, onUnskip, onDelete, onAddPurchase, onOpenSource, onPaidDate, onAdvance }) {
  const [expanded, setExpanded] = useState(false);
  const paid = item.status === "PAID";
  const skipped = item.status === "SKIPPED";
  const income = item.kind !== "EXPENSE";
  const recurring = item.source === "RECURRING" && item.recurringItemId;
  // Bills to pay can be paid in parts (cards have "adiantar a fatura"; loans, "adiantar parcelas").
  const billParts = !income && (item.source === "RECURRING" || item.source === "ONE_OFF");
  const partlyPaid = !paid && !skipped && item.advancedCents > 0;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.amountCents);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function startEdit() {
    if (skipped) return;
    setDraft(item.amountCents);
    setChoosing(false);
    setEditing(true);
  }

  function commit() {
    setEditing(false);
    if (draft === item.amountCents || draft <= 0) {
      setDraft(item.amountCents);
      return;
    }
    if (recurring) setChoosing(true);
    else save("month");
  }

  async function save(scope) {
    setSaving(true);
    const ok = await onSaveAmount(item, draft, scope);
    setSaving(false);
    setChoosing(false);
    if (!ok) setDraft(item.amountCents);
  }

  const status = pendingStatus(item, timing);
  const card = item.source === "CARD_INVOICE";
  const loan = item.source === "LOAN";
  const origin = describeOrigin(item);
  const when = dateLabel(item);
  const sub = [monthTag, when, origin.short].filter(Boolean).join(" · ");

  return (
    <li className="group/row">
      <div
        className={cn(
          "relative grid items-center gap-x-3 px-3 py-2.5 sm:px-4",
          "before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:origin-center before:scale-y-0 before:rounded-r-full before:bg-accent before:transition-transform before:duration-300 group-hover/row:before:scale-y-100",
          "grid-cols-[22px_1fr_auto_28px] md:grid-cols-[28px_22px_1fr_96px_150px_120px_32px]",
          "bg-[linear-gradient(var(--highlight-soft),var(--highlight-soft))] bg-[length:0%_100%] bg-no-repeat transition-[background-size] duration-500 ease-out-soft",
          !skipped && "hover:bg-[length:100%_100%]",
          (editing || choosing) && "bg-[length:100%_100%]",
          fresh && paid && "animate-[paid-flash_1200ms_ease-out]",
        )}
      >
        {/* row number, like a spreadsheet gutter */}
        <span className="hidden text-right text-[11.5px] text-faint tabular-nums transition-colors group-hover/row:text-accent md:block" aria-hidden>
          {index}
        </span>

        {skipped ? (
          <span className="grid size-[22px] place-items-center text-faint" aria-hidden>
            <Ban className="size-4" />
          </span>
        ) : (
          <CheckBox
            checked={paid}
            busy={busy}
            onClick={() => onToggle(item)}
            label={paid ? `Desmarcar ${item.name}` : `Marcar ${item.name} como ${income ? "recebido" : "pago"}`}
          />
        )}

        {/* name */}
        <div className="flex min-w-0 items-center gap-2.5">
          <ItemChip name={item.icon} color={item.color} size="sm" className={cn(skipped && "opacity-50")} />
          <div className="min-w-0">
            {card ? (
              <button type="button" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} className="flex max-w-full items-center gap-1 text-left">
                <span className={cn("truncate text-[14.5px] font-[500] text-ink", skipped && "text-faint line-through", paid && "text-ink-2")}>{item.name}</span>
                <ChevronDown className={cn("size-3.5 shrink-0 text-faint transition-transform", expanded && "rotate-180")} aria-hidden />
              </button>
            ) : (
              <p className={cn("truncate text-[14.5px] font-[500] text-ink transition-colors", skipped && "text-faint line-through", paid && !income && "text-ink-2")}>{item.name}</p>
            )}
            <p className="truncate text-[12px] text-faint md:hidden">{sub}</p>
            <p className="hidden truncate text-[12px] text-faint md:block">
              {origin.long}
              {monthTag ? ` · ${monthTag}` : ""}
            </p>
          </div>
        </div>

        {/* date (desktop): vence / cai / gasto / entrou */}
        <span className="hidden text-[13px] text-muted tabular-nums md:block">{when ?? "—"}</span>

        {/* amount — click to edit */}
        <div className="flex flex-col items-end gap-0.5 md:items-end">
          {editing ? (
            <input
              ref={inputRef}
              inputMode="numeric"
              aria-label={`Valor de ${item.name}`}
              value={formatCentsInput(draft)}
              onChange={(e) => setDraft(digitsToCents(e.target.value))}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  setDraft(item.amountCents);
                  setEditing(false);
                }
              }}
              className="num w-[130px] rounded-sm border-2 border-accent bg-paper-2 px-2 py-1 text-right text-[14.5px] text-ink shadow-[0_0_0_4px_var(--focus-ring)] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startEdit}
              disabled={skipped || saving}
              title={skipped ? undefined : "Clique para editar o valor"}
              className={cn(
                "num rounded-sm px-2 py-1 text-right text-[14.5px] transition-colors",
                !skipped && "cursor-text hover:bg-paper-2 hover:ring-1 hover:ring-rule-strong",
                income && !skipped && "text-paid",
                paid && !income && "text-muted",
                skipped && "text-faint line-through",
                saving && "opacity-50",
              )}
            >
              {item.kind === "EXTRA_INCOME" || item.kind === "LOAN_RECEIVED" ? "+" : ""}
              {/* An invoice paid ahead in parts shows what is left; editing changes its total. */}
              {formatBRL(choosing || saving ? draft : shownAmount(item))}
            </button>
          )}
          {/* paid in parts: what is left above, how much of the total was paid below */}
          {partlyPaid && !card && (
            <span className="text-[11px] font-[540] text-paid tabular-nums">
              pago {formatBRL(item.advancedCents)} de {formatBRL(item.amountCents)}
            </span>
          )}
          {/* status under the amount on phones */}
          <span className="md:hidden">
            {paid ? (
              <Stamp fresh={fresh}>
                {income ? "recebido" : "pago"} {item.paidAt?.slice(8, 10)}/{item.paidAt?.slice(5, 7)}
              </Stamp>
            ) : skipped ? (
              <span className="text-[11px] text-faint">não houve</span>
            ) : (
              <span className={cn("text-[11px]", TONE[status.tone])}>
                {status.tone === "late" && <span className="late-dot" aria-hidden />}
                {status.text}
              </span>
            )}
          </span>
        </div>

        {/* status (desktop) */}
        <div className="hidden md:block">
          {paid ? (
            <Stamp fresh={fresh}>
              {income ? "recebido" : "pago"} {item.paidAt?.slice(8, 10)}/{item.paidAt?.slice(5, 7)}
            </Stamp>
          ) : skipped ? (
            <span className="text-[12.5px] text-faint">não houve</span>
          ) : (
            <span className={cn("text-[12.5px] font-[500]", TONE[status.tone])}>
              {status.tone === "late" && <span className="late-dot" aria-hidden />}
              {status.text}
            </span>
          )}
        </div>

        <Menu
          items={[
            { label: income ? "Receber com detalhes…" : "Pagar com outro valor/data…", icon: Wallet, onSelect: () => onPayDetails(item), hidden: paid || skipped },
            { label: income ? "Mudar a data em que recebi" : "Mudar a data em que paguei", icon: CalendarDays, onSelect: () => onPaidDate?.(item), hidden: !paid || !onPaidDate },
            { label: "Desfazer pagamento", icon: Undo2, onSelect: () => onToggle(item), hidden: !paid },
            { label: "Editar só este mês", icon: Pencil, onSelect: () => onEdit(item), hidden: skipped },
            { label: item.kind === "SALARY" ? "Alterar salário (daqui pra frente)" : "Alterar conta fixa (daqui pra frente)", icon: Repeat, onSelect: () => onEditRule(item), hidden: !recurring },
            { label: "Adiantar parte da fatura", icon: FastForward, onSelect: () => onAdvance?.(item), hidden: !card || skipped || !onAdvance || (paid && !item.advancedCents) },
            {
              label: item.advancedCents > 0 ? "Partes pagas…" : "Pagar uma parte",
              icon: FastForward,
              onSelect: () => onAdvance?.(item),
              hidden: !billParts || skipped || !onAdvance || (paid && !item.advancedCents),
            },
            { label: "Lançar compra parcelada", icon: Plus, onSelect: () => onAddPurchase?.(item.cardId), hidden: !card || !onAddPurchase },
            { label: card ? "Ver cartão" : "Ver empréstimo", icon: ExternalLink, onSelect: () => onOpenSource?.(item), hidden: !(card || loan) || !onOpenSource },
            { label: "Não houve este mês", icon: Ban, onSelect: () => onSkip(item), hidden: paid || skipped || item.source === "ONE_OFF" },
            { label: "Restaurar", icon: RotateCcw, onSelect: () => onUnskip(item), hidden: !skipped },
            { label: "Excluir", icon: Trash2, onSelect: () => onDelete(item), danger: true, hidden: item.source !== "ONE_OFF" },
          ]}
          trigger={(props) => (
            <button
              type="button"
              onClick={props.toggle}
              aria-expanded={props["aria-expanded"]}
              aria-haspopup="menu"
              aria-label={`Mais ações para ${item.name}`}
              className="grid size-8 place-items-center rounded-full text-faint opacity-70 transition hover:bg-paper-2 hover:text-ink group-hover/row:opacity-100"
            >
              <MoreHorizontal className="size-4" />
            </button>
          )}
        />
      </div>

      {card && expanded && <InvoiceBreakdown item={item} />}

      {/* "only this month" or "from now on" — for fixed bills */}
      {choosing && (
        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule bg-highlight-soft px-4 py-2.5 text-[13px] animate-[fade-up_200ms_ease-out] md:pl-[96px]">
          <span className="text-ink-2">
            Mudar para <strong className="num font-[600]">{formatBRL(draft)}</strong>:
          </span>
          <button type="button" disabled={saving} onClick={() => save("month")} className="rounded-full border border-rule-strong bg-paper px-3 py-1 font-[560] transition-colors hover:border-accent hover:text-accent">
            Só em {monthShort(item.month)}
          </button>
          <button type="button" disabled={saving} onClick={() => save("future")} className="rounded-full bg-accent px-3 py-1 font-[560] text-accent-ink transition hover:brightness-110">
            De {monthShort(item.month)} em diante
          </button>
          <button
            type="button"
            onClick={() => {
              setChoosing(false);
              setDraft(item.amountCents);
            }}
            className="px-2 py-1 text-muted hover:text-ink"
          >
            Cancelar
          </button>
        </div>
      )}
    </li>
  );
}
