import { CheckCircle2, ChevronDown, FastForward, HandCoins, MoreHorizontal, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ItemChip } from "@/components/ui/ItemIcon";
import { PageHeader } from "@/components/ui/Layout";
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

function LoanRow({ loan, onEdit, onPayoff, onDelete, onPrepay, onUndoPrepay }) {
  const [open, setOpen] = useState(false);
  const paidInApp = loan.installments.some((i) => i.status === "PAID");
  const prepayments = loan.prepayments ?? [];
  const latest = prepayments.reduce((m, p) => (!m || p.fromNumber < m.fromNumber ? p : m), null);
  const canPrepay = loan.installments.some((i) => i.status === "PENDING");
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
            {loan.discountCents > 0 && <span className="text-warn"> · desconto {formatBRL(loan.discountCents)}</span>}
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
            { label: "Adiantar parcelas", icon: FastForward, onSelect: onPrepay, hidden: !canPrepay },
            { label: "Editar", icon: Pencil, onSelect: onEdit },
            { label: "Quitar (encerrar aqui)", icon: CheckCircle2, onSelect: onPayoff, hidden: loan.isFinished || !paidInApp || prepayments.length > 0 },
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
                {i.number} · {i.status === "PREPAID" ? "adiantada" : monthShort(i.month)}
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
                    {prepaidRange(p)} adiantada{p.count > 1 ? "s" : ""} em {formatDate(p.date)} · pagou <span className="num text-ink">{formatBRL(p.paidCents)}</span>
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

export function LoansPage() {
  const toast = useToast();
  const { data: loans, error, loading, reload } = useApi("/loans");
  const accounts = useApi("/accounts");
  const [prepay, setPrepay] = useState(null); // loan

  async function undoPrepay(loan, prepayment) {
    try {
      await api(`/loans/${loan.id}/prepayments/${prepayment.id}`, { method: "DELETE" });
      toast.success("Adiantamento desfeito. As parcelas voltaram para os meses e o valor voltou para a conta.");
      reload();
      accounts.reload();
    } catch (e) {
      toast.error(e.message);
    }
  }
  const [form, setForm] = useState({ open: false, loan: null });
  const [confirm, setConfirm] = useState(null); // { type: "delete" | "payoff", loan }
  const [busy, setBusy] = useState(false);

  const active = (loans ?? []).filter((l) => !l.isFinished);
  const finished = (loans ?? []).filter((l) => l.isFinished);
  const remaining = active.reduce((t, l) => t + l.remainingCents, 0);
  const monthly = active.filter((l) => l.next?.month === currentMonth()).reduce((t, l) => t + l.next.amountCents, 0);
  const lastMonth = active.reduce((max, l) => {
    const end = endsIn(l.installments, l.lastMonth);
    return end > max ? end : max;
  }, "");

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
        toast.success("Empréstimo quitado. As parcelas futuras saíram dos meses.");
      }
      setConfirm(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Empréstimos"
        title="Parcelas e saldo devedor"
        description="Cada parcela aparece no mês dela. Quando você marca como paga, o saldo devedor diminui."
        actions={
          <Button onClick={() => setForm({ open: true, loan: null })}>
            <Plus className="size-4" aria-hidden /> Novo empréstimo
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !loans ? (
        <Skeleton className="h-64" />
      ) : loans.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Nenhum empréstimo"
          description="Cadastre o valor da parcela, quantas são e quando começa. Se já pagou algumas, informe quantas."
          action={
            <Button onClick={() => setForm({ open: true, loan: null })}>
              <Plus className="size-4" aria-hidden /> Novo empréstimo
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sheet px-5 py-4">
              <p className="label">Saldo devedor</p>
              <RollingMoney cents={remaining} className="display mt-1 block text-[24px]" />
            </div>
            <div className="sheet px-5 py-4">
              <p className="label">Parcelas deste mês</p>
              <RollingMoney cents={monthly} className="display mt-1 block text-[24px]" />
            </div>
            <div className="sheet px-5 py-4">
              <p className="label">Livre de empréstimos em</p>
              <p className="display mt-1 text-[24px]">{lastMonth ? monthShort(lastMonth) : "—"}</p>
            </div>
          </div>

          <section className="sheet overflow-hidden">
            <div className="section-head px-5 py-1.5">
              <span className="label text-muted">Em andamento · {active.length}</span>
            </div>
            {active.length > 0 ? (
              <ul className="divide-y divide-rule stagger">
                {active.map((loan) => (
                  <LoanRow
                    key={loan.id}
                    loan={loan}
                    onEdit={() => setForm({ open: true, loan })}
                    onPayoff={() => setConfirm({ type: "payoff", loan })}
                    onDelete={() => setConfirm({ type: "delete", loan })}
                    onPrepay={() => setPrepay(loan)}
                    onUndoPrepay={(p) => undoPrepay(loan, p)}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-[13px] text-muted">Nenhum em andamento. 🎉</p>
            )}
            {finished.length > 0 && (
              <>
                <div className="section-head px-5 py-1.5">
                  <span className="label text-muted">Quitados · {finished.length}</span>
                </div>
                <ul className="divide-y divide-rule">
                  {finished.map((loan) => (
                    <LoanRow
                      key={loan.id}
                      loan={loan}
                      onEdit={() => setForm({ open: true, loan })}
                      onPayoff={() => {}}
                      onDelete={() => setConfirm({ type: "delete", loan })}
                      onPrepay={() => {}}
                      onUndoPrepay={(p) => undoPrepay(loan, p)}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}

      <PrepayDialog
        open={Boolean(prepay)}
        onClose={() => setPrepay(null)}
        onSaved={() => {
          reload();
          accounts.reload();
        }}
        title={prepay ? `Adiantar parcelas · ${prepay.name}` : ""}
        path={prepay ? `/loans/${prepay.id}/prepay` : ""}
        count={prepay?.installmentCount ?? 0}
        candidates={prepay ? prepay.installments.filter((i) => i.status === "PENDING") : []}
        accounts={accounts.data ?? []}
        note={
          prepay && (
            <>
              <strong className="text-ink">Sai da conta</strong> como uma saída do mês (“Adiantamento {prepay.name}”), e essas parcelas somem dos próximos meses. O
              desconto fica guardado no empréstimo.
            </>
          )
        }
      />
      <LoanFormDialog open={form.open} loan={form.loan} onClose={() => setForm({ open: false, loan: null })} onSaved={reload} />
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmAction}
        loading={busy}
        confirmLabel={confirm?.type === "payoff" ? "Quitar" : "Excluir"}
        title={confirm?.type === "payoff" ? "Quitar empréstimo?" : "Excluir empréstimo?"}
        description={
          confirm?.type === "payoff"
            ? `As parcelas de "${confirm?.loan.name}" que ainda não foram pagas saem dos meses. Se pagou um valor para quitar, lance como gasto do mês.`
            : `"${confirm?.loan.name}" e as parcelas dele saem de todos os meses.`
        }
      />
    </div>
  );
}
