import { CheckCircle2, ChevronDown, FastForward, HandCoins, MoreHorizontal, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ItemChip } from "@/components/ui/ItemIcon";
import { Menu } from "@/components/ui/Menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { InkBar, RollingMoney } from "@/features/month/SheetBits";
import { PrepayDialog } from "@/features/prepay/PrepayDialog";
import { endsIn, prepaidRange } from "@/features/prepay/prepay";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { currentMonth, monthShort } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { LoanFormDialog } from "./LoanFormDialog";
import { loanTotals } from "./loan-totals";

function LoanRow({ loan, onEdit, onPayoff, onDelete, onPrepay, onUndoPrepay }) {
  const [open, setOpen] = useState(false);
  const paidInApp = loan.installments.some((i) => i.status === "PAID");
  const prepayments = loan.prepayments ?? [];
  const latest = prepayments.reduce((m, p) => (!m || p.fromNumber < m.fromNumber ? p : m), null);
  const canPrepay = !loan.isFinished && loan.installments.some((i) => i.status === "PENDING");
  return (
    <li className="group/row">
      <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-4 px-4 py-3.5 sm:grid-cols-[auto_1fr_170px_140px_auto] sm:px-5">
        <ItemChip name={loan.icon} color={loan.color} />
        <button type="button" onClick={() => setOpen((o) => !o)} className="min-w-0 text-left" aria-expanded={open}>
          <p className={cn("flex items-center gap-1.5 truncate text-[14.5px] font-[540]", loan.isFinished && "text-muted")}>
            {loan.name}
            {loan.overdueCount > 0 && <span className="rounded-full bg-late-soft px-2 py-0.5 text-[11px] font-[600] text-late">{loan.overdueCount} atrasada{loan.overdueCount > 1 ? "s" : ""}</span>}
            <ChevronDown className={cn("size-3.5 shrink-0 text-faint transition-transform", open && "rotate-180")} aria-hidden />
          </p>
          <p className="truncate text-[12px] text-faint">
            {loan.installmentCount}× {formatBRL(loan.installmentCents)}
            {loan.dueDay ? ` · dia ${loan.dueDay}` : ""} · até {monthShort(endsIn(loan.installments, loan.lastMonth))}
            {loan.next && !loan.isFinished ? ` · próxima ${monthShort(loan.next.month)}` : ""}
          </p>
        </button>
        <div className="hidden sm:block">
          <InkBar ratio={loan.paidCount / loan.installmentCount} />
          <p className="mt-1 text-[12px] text-muted tabular-nums">{loan.isFinished ? "quitado" : `${loan.paidCount} de ${loan.installmentCount} pagas`}</p>
        </div>
        <div className="text-right">
          <p className={cn("num text-[14.5px]", loan.isFinished && "text-faint")}>{formatBRL(loan.remainingCents)}</p>
          <p className="text-[11.5px] text-faint">saldo devedor</p>
          {/* progress on phones (the bar column is hidden there) */}
          {!loan.isFinished && <p className="text-[11.5px] text-muted tabular-nums sm:hidden">{loan.paidCount}/{loan.installmentCount} pagas</p>}
        </div>
        <Menu
          items={[
            { label: "Quitar últimas parcelas", icon: FastForward, onSelect: onPrepay, hidden: !canPrepay },
            { label: "Editar", icon: Pencil, onSelect: onEdit },
            { label: "Encerrar aqui", icon: CheckCircle2, onSelect: onPayoff, hidden: loan.isFinished || !paidInApp || prepayments.length > 0 },
            { label: "Excluir", icon: Trash2, onSelect: onDelete, danger: true, hidden: paidInApp || prepayments.length > 0 },
          ]}
          trigger={(props) => (
            <button
              type="button"
              onClick={props.toggle}
              aria-expanded={props["aria-expanded"]}
              aria-haspopup="menu"
              aria-label={`Ações para ${loan.name}`}
              className="grid size-8 place-items-center rounded-full text-faint opacity-70 transition hover:bg-sunk hover:text-ink group-hover/row:opacity-100"
            >
              <MoreHorizontal className="size-4" />
            </button>
          )}
        />
      </div>

      {/* The installment value and the payoff button, always in sight */}
      {(canPrepay || loan.discountCents > 0) && (
        <div className="-mt-1 flex flex-wrap items-center justify-between gap-2 px-4 pb-3 sm:pl-[72px] sm:pr-5">
          <span className="text-[12px] text-muted">
            {canPrepay && (
              <>
                parcela <span className="num text-ink">{formatBRL(loan.next?.amountCents ?? loan.installmentCents)}</span>
              </>
            )}
            {canPrepay && loan.discountCents > 0 && " · "}
            {loan.discountCents > 0 && (
              <>
                desconto nos juros <span className="num font-[600] text-warn">{formatBRL(loan.discountCents)}</span>
              </>
            )}
          </span>
          {canPrepay && (
            <Button size="sm" variant="secondary" onClick={onPrepay}>
              <FastForward className="size-3.5" aria-hidden /> Quitar últimas parcelas
            </Button>
          )}
        </div>
      )}

      {open && (
        <div className="border-t border-dashed border-rule bg-sunk/50 px-4 py-3 animate-[fade-up_200ms_ease-out] sm:pl-[72px]">
          <div className="flex flex-wrap gap-1.5">
            {loan.installments.map((i) => (
              <span
                key={i.number}
                title={`${i.number}ª parcela · ${monthShort(i.month)} · ${formatBRL(i.amountCents)}`}
                className={cn(
                  "inline-flex rounded-full px-2 py-0.5 text-[11.5px] tabular-nums",
                  i.status === "PAID" ? "bg-paid-soft text-paid" : i.status === "PREPAID" ? "bg-warn-soft text-warn" : i.status === "SKIPPED" ? "bg-sunk text-faint line-through" : i.month < currentMonth() ? "bg-late-soft text-late" : i.month === currentMonth() ? "bg-accent-soft text-accent" : "bg-paper text-muted ring-1 ring-rule",
                )}
              >
                {i.number} · {i.status === "PREPAID" ? "quitada antes" : monthShort(i.month)}
              </span>
            ))}
          </div>
          <p className="mt-2.5 text-[12px] text-muted">
            Total {formatBRL(loan.totalCents)}
            {loan.paidOutsideCount > 0 && ` · ${loan.paidOutsideCount} parcela${loan.paidOutsideCount > 1 ? "s" : ""} paga${loan.paidOutsideCount > 1 ? "s" : ""} antes do app`}
            {loan.interestCents !== null && ` · recebido ${formatBRL(loan.principalCents)} · juros ${formatBRL(loan.interestCents)}`}
          </p>
          {prepayments.length > 0 && (
            <ul className="mt-2 space-y-1">
              {prepayments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px] text-muted">
                  <span>
                    {prepaidRange(p)} quitada{p.count > 1 ? "s" : ""} em {formatDate(p.date)} · pagou <span className="num text-ink">{formatBRL(p.paidCents)}</span>
                    {p.discountCents > 0 && (
                      <>
                        {" "}
                        · desconto <span className="num font-[600] text-warn">{formatBRL(p.discountCents)}</span>
                      </>
                    )}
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

/**
 * The loans list with all its actions (novo, editar, quitar últimas parcelas,
 * encerrar, excluir). `variant="page"` shows the stat cards (Configurações →
 * Empréstimos); `variant="section"` is a compact block (Meu dinheiro → Dívidas).
 *
 * @param {{ variant?: "page" | "section", newOpen?: boolean, onNewClose?: () => void, onChanged?: () => void }} props
 */
export function LoansBoard({ variant = "page", newOpen = false, onNewClose, onChanged }) {
  const toast = useToast();
  const { data: loans, error, loading, reload: reloadLoans } = useApi("/loans");
  const accounts = useApi("/accounts");
  const [prepay, setPrepay] = useState(null); // loan
  const [form, setForm] = useState({ open: false, loan: null });
  const [confirm, setConfirm] = useState(null); // { type: "delete" | "payoff", loan }
  const [busy, setBusy] = useState(false);

  const sectionRef = useRef(null);
  // Coming from the Início shortcut (/dinheiro#emprestimos): scroll here.
  useEffect(() => {
    if (variant === "section" && loans && window.location.hash === "#emprestimos") sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loans, variant]);

  const reload = () => {
    reloadLoans();
    onChanged?.();
  };
  const openNew = () => setForm({ open: true, loan: null });
  const closeForm = () => {
    setForm({ open: false, loan: null });
    onNewClose?.();
  };

  async function undoPrepay(loan, prepayment) {
    try {
      await api(`/loans/${loan.id}/prepayments/${prepayment.id}`, { method: "DELETE" });
      toast.success("Quitação desfeita. As parcelas voltaram para os meses e o valor voltou para a conta.");
      reload();
      accounts.reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function confirmAction() {
    setBusy(true);
    try {
      const { type, loan } = confirm;
      if (type === "delete") {
        await api(`/loans/${loan.id}`, { method: "DELETE" });
        toast.success("Empréstimo excluído.");
      } else {
        const lastPaid = Math.max(...loan.installments.filter((i) => i.status === "PAID").map((i) => i.number));
        await api(`/loans/${loan.id}`, { method: "PATCH", body: { installmentCount: lastPaid } });
        toast.success("Empréstimo encerrado. As parcelas futuras saíram dos meses.");
      }
      setConfirm(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const { active, remainingCents, monthlyCents, discountCents, lastMonth } = loanTotals(loans);
  const finished = (loans ?? []).filter((l) => l.isFinished);

  const rowProps = (loan) => ({
    loan,
    onEdit: () => setForm({ open: true, loan }),
    onPayoff: () => setConfirm({ type: "payoff", loan }),
    onDelete: () => setConfirm({ type: "delete", loan }),
    onPrepay: () => setPrepay(loan),
    onUndoPrepay: (p) => undoPrepay(loan, p),
  });

  const list = (
    <>
      {variant === "page" && (
        <div className="section-head px-5 py-1.5">
          <span className="label text-muted">Em andamento · {active.length}</span>
        </div>
      )}
      {active.length > 0 ? (
        <ul className={cn("divide-y divide-rule stagger", variant === "section" && "border-t border-rule")}>
          {active.map((loan) => (
            <LoanRow key={loan.id} {...rowProps(loan)} />
          ))}
        </ul>
      ) : (
        <p className={cn("py-4 text-[13px] text-muted", variant === "section" ? "border-t border-rule px-4" : "px-5")}>Nenhum em andamento. 🎉</p>
      )}
      {finished.length > 0 && (
        <>
          <div className="section-head px-5 py-1.5">
            <span className="label text-muted">Quitados · {finished.length}</span>
          </div>
          <ul className="divide-y divide-rule">
            {finished.map((loan) => (
              <LoanRow key={loan.id} {...rowProps(loan)} onPayoff={() => {}} onPrepay={() => {}} />
            ))}
          </ul>
        </>
      )}
    </>
  );

  let body;
  if (error) body = <ErrorState error={error} onRetry={reloadLoans} />;
  else if (loading && !loans) body = <Skeleton className={variant === "page" ? "h-64" : "h-28"} />;
  else if (variant === "section")
    body = (
      <section id="emprestimos" ref={sectionRef} className="sheet scroll-mt-20 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[15px] font-[600]">Empréstimos</p>
            <p className="text-[12.5px] text-muted">
              {active.length > 0 ? (
                <>
                  Faltam <span className="num font-[600] text-ink">{formatBRL(remainingCents)}</span> em {active.length} {active.length === 1 ? "contrato" : "contratos"}
                  {monthlyCents > 0 && (
                    <>
                      {" "}
                      · parcelas deste mês <span className="num text-ink">{formatBRL(monthlyCents)}</span>
                    </>
                  )}
                </>
              ) : (
                "Banco, financeira ou consignado. Cada parcela aparece no mês dela."
              )}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={openNew}>
            <Plus className="size-3.5" aria-hidden /> Novo
          </Button>
        </div>
        {loans.length > 0 ? (
          list
        ) : (
          <div className="flex items-center gap-3 border-t border-rule px-4 py-4 text-[13px] text-muted">
            <HandCoins className="size-5 shrink-0" aria-hidden />
            Nenhum empréstimo.
          </div>
        )}
      </section>
    );
  else if (loans.length === 0)
    body = (
      <EmptyState
        icon={HandCoins}
        title="Nenhum empréstimo"
        description="Cadastre o valor da parcela, quantas são e quando começa. Se já pagou algumas, informe quantas."
        action={
          <Button onClick={openNew}>
            <Plus className="size-4" aria-hidden /> Novo empréstimo
          </Button>
        }
      />
    );
  else
    body = (
      <>
        <div className={cn("grid gap-3", discountCents > 0 ? "grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
          <div className="sheet px-5 py-4">
            <p className="label">Saldo devedor</p>
            <RollingMoney cents={remainingCents} className="display mt-1 block text-[24px]" />
          </div>
          <div className="sheet px-5 py-4">
            <p className="label">Parcelas deste mês</p>
            <RollingMoney cents={monthlyCents} className="display mt-1 block text-[24px]" />
          </div>
          <div className="sheet px-5 py-4">
            <p className="label">Livre de empréstimos em</p>
            <p className="display mt-1 text-[24px]">{lastMonth ? monthShort(lastMonth) : "—"}</p>
          </div>
          {discountCents > 0 && (
            <div className="sheet px-5 py-4">
              <p className="label">Desconto nos juros</p>
              <RollingMoney cents={discountCents} className="display mt-1 block text-[24px] text-warn" />
            </div>
          )}
        </div>
        <section className="sheet overflow-hidden">{list}</section>
      </>
    );

  return (
    <>
      {body}
      <PrepayDialog
        open={Boolean(prepay)}
        onClose={() => setPrepay(null)}
        onSaved={() => {
          reload();
          accounts.reload();
        }}
        title={prepay ? `Quitar últimas parcelas · ${prepay.name}` : ""}
        verb="Quitar"
        path={prepay ? `/loans/${prepay.id}/prepay` : ""}
        count={prepay?.installmentCount ?? 0}
        candidates={prepay ? prepay.installments.filter((i) => i.status === "PENDING") : []}
        accounts={accounts.data ?? []}
        note={
          prepay && (
            <>
              <strong className="text-ink">Sai da conta</strong> como uma saída do mês (“Adiantamento {prepay.name}”), e essas parcelas somem dos próximos meses. O
              desconto nos juros fica registrado no empréstimo.
            </>
          )
        }
      />
      <LoanFormDialog open={form.open || newOpen} loan={form.loan} onClose={closeForm} onSaved={reload} />
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmAction}
        loading={busy}
        confirmLabel={confirm?.type === "payoff" ? "Encerrar" : "Excluir"}
        title={confirm?.type === "payoff" ? "Encerrar empréstimo aqui?" : "Excluir empréstimo?"}
        description={
          confirm?.type === "payoff"
            ? `As parcelas de "${confirm?.loan.name}" que ainda não foram pagas saem dos meses. Se você pagou um valor para quitar, use "Quitar últimas parcelas" para registrar quanto pagou e o desconto.`
            : `"${confirm?.loan.name}" e as parcelas dele saem de todos os meses.`
        }
      />
    </>
  );
}
