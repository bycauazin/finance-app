import { HandHeart, MoreHorizontal, Pencil, Plus, Trash2, Undo2, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { InkBar } from "@/features/month/SheetBits";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import { DebtFormDialog, DebtPayDialog } from "./DebtDialogs";

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function dueText(debt) {
  if (debt.isSettled) return "quitada";
  if (!debt.dueDate) return "pagar quando der";
  return debt.isOverdue ? `venceu em ${formatDate(debt.dueDate)}` : `pagar até ${formatDate(debt.dueDate)}`;
}

function DebtRow({ debt, onPay, onEdit, onDelete, onUndoPayment }) {
  const paid = debt.amountCents - debt.remainingCents;
  return (
    <li className={cn("group/row px-4 py-3", debt.isSettled && "opacity-60")}>
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sunk text-[12.5px] font-[650] text-ink" aria-hidden>
          {initials(debt.person)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px]">{debt.person}</p>
          <p className="truncate text-[12px] text-muted">
            {debt.description ? `${debt.description} · ` : ""}
            <span className={cn(debt.isOverdue && "font-[600] text-late")}>
              {debt.isOverdue && <span className="late-dot" aria-hidden />}
              {dueText(debt)}
            </span>
          </p>
        </div>
        <div className="text-right">
          <p className={cn("num text-[15px]", debt.isSettled ? "text-paid" : "text-ink")}>{formatBRL(debt.remainingCents)}</p>
          <p className="text-[11.5px] text-muted">de {formatBRL(debt.amountCents)}</p>
        </div>
        <Menu
          items={[
            { label: "Paguei uma parte / tudo", icon: Wallet, onSelect: onPay, hidden: debt.isSettled },
            { label: "Editar", icon: Pencil, onSelect: onEdit },
            { label: "Excluir", icon: Trash2, onSelect: onDelete, danger: true, hidden: debt.payments.length > 0 },
          ]}
          trigger={(props) => (
            <button
              type="button"
              onClick={props.toggle}
              aria-expanded={props["aria-expanded"]}
              aria-haspopup="menu"
              aria-label={`Ações para ${debt.person}`}
              className="grid size-8 place-items-center rounded-full text-faint opacity-70 transition hover:bg-sunk hover:text-ink group-hover/row:opacity-100"
            >
              <MoreHorizontal className="size-4" />
            </button>
          )}
        />
      </div>
      {paid > 0 && !debt.isSettled && (
        <div className="mt-2.5 pr-11 pl-12">
          <InkBar ratio={paid / debt.amountCents} />
        </div>
      )}
      {debt.payments.length > 0 && (
        <ul className="mt-2 ml-12 flex flex-col gap-1">
          {debt.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 text-[12px] text-muted">
              <span>
                Pago {p.date ? formatDate(p.date) : ""} <span className="num text-ink">{formatBRL(p.amountCents)}</span>
                {p.status !== "PAID" && " · desfeito no mês"}
              </span>
              <button type="button" onClick={() => onUndoPayment(p)} className="inline-flex items-center gap-1 text-muted hover:text-ink">
                <Undo2 className="size-3" aria-hidden /> desfazer
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * "Dívidas com pessoas": money owed to friends and family, with an optional
 * deadline. Lives in Meu dinheiro. Paying registers an expense in the month.
 */
export function DebtsSection({ accounts, onChanged, newOpen, onNewClose }) {
  const toast = useToast();
  const { data, meta, reload } = useApi("/debts");
  const [showSettled, setShowSettled] = useState(false);
  const [form, setForm] = useState({ open: false, debt: null });
  const [paying, setPaying] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [toUndo, setToUndo] = useState(null);

  const sectionRef = useRef(null);
  // Coming from "Você deve…" on the month page (/dinheiro#dividas): scroll here.
  useEffect(() => {
    if (data && window.location.hash === "#dividas") sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [data]);

  const debts = data ?? [];
  const settled = debts.filter((d) => d.isSettled);
  const list = showSettled ? debts : debts.filter((d) => !d.isSettled);
  const changed = () => {
    reload();
    onChanged?.();
  };
  const formOpen = form.open || Boolean(newOpen);
  const closeForm = () => {
    setForm({ open: false, debt: null });
    onNewClose?.();
  };

  async function remove() {
    try {
      await api(`/debts/${toDelete.id}`, { method: "DELETE" });
      toast.success("Dívida excluída.");
      setToDelete(null);
      changed();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function undo() {
    try {
      await api(`/debt-payments/${toUndo.id}`, { method: "DELETE" });
      toast.success("Pagamento desfeito. O valor voltou para o saldo.");
      setToUndo(null);
      changed();
    } catch (e) {
      toast.error(e.message);
    }
  }

  return (
    <section id="dividas" ref={sectionRef} className="sheet scroll-mt-20 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[15px] font-[600]">Dívidas com pessoas</p>
          <p className="text-[12.5px] text-muted">
            {meta?.totals?.owedCents > 0 ? (
              <>
                Você deve <span className="num font-[600] text-ink">{formatBRL(meta.totals.owedCents)}</span> para {meta.totals.people} {meta.totals.people === 1 ? "pessoa" : "pessoas"}
              </>
            ) : (
              "Amigos e família. A data é opcional."
            )}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setForm({ open: true, debt: null })}>
          <Plus className="size-3.5" aria-hidden /> Nova
        </Button>
      </div>

      {list.length > 0 ? (
        <ul className="divide-y divide-rule border-t border-rule">
          {list.map((d) => (
            <DebtRow
              key={d.id}
              debt={d}
              onPay={() => setPaying(d)}
              onEdit={() => setForm({ open: true, debt: d })}
              onDelete={() => setToDelete(d)}
              onUndoPayment={setToUndo}
            />
          ))}
        </ul>
      ) : (
        data && (
          <div className="flex items-center gap-3 border-t border-rule px-4 py-4 text-[13px] text-muted">
            <HandHeart className="size-5 shrink-0" aria-hidden />
            Nenhuma dívida em aberto.
          </div>
        )
      )}

      {settled.length > 0 && (
        <label className="flex items-center justify-end gap-2 border-t border-rule px-4 py-2.5 text-[12.5px] text-muted">
          Mostrar quitadas ({settled.length})
          <Switch checked={showSettled} onChange={setShowSettled} label="Mostrar dívidas quitadas" />
        </label>
      )}

      <DebtFormDialog key={form.debt?.id ?? (formOpen ? "new" : "closed")} open={formOpen} debt={form.debt} onClose={closeForm} onSaved={changed} />
      <DebtPayDialog key={paying?.id ?? "none"} open={Boolean(paying)} debt={paying} accounts={accounts} onClose={() => setPaying(null)} onSaved={changed} />
      <ConfirmDialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} onConfirm={remove} title="Excluir dívida?" description={`A dívida com ${toDelete?.person} será apagada.`} />
      <ConfirmDialog
        open={Boolean(toUndo)}
        onClose={() => setToUndo(null)}
        onConfirm={undo}
        title="Desfazer pagamento?"
        description="O pagamento sai do mês e o valor volta para o saldo da conta."
      />
    </section>
  );
}
