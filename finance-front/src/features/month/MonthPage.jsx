import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Briefcase, ChevronRight, CircleCheck, CircleHelp, CreditCard, HandCoins, HandHeart, MoreHorizontal, PiggyBank, Receipt, Repeat, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/auth/AuthProvider";
import { PurchaseFormDialog } from "@/features/cards/PurchaseFormDialog";
import { TransferDialog } from "@/features/accounts/MoneyMoveDialogs";
import { DebtFormDialog } from "@/features/debts/DebtDialogs";
import { FirstSteps } from "@/features/help/FirstSteps";
import { QuickEntryDialog } from "@/features/quick/QuickEntryDialog";
import { LoanFormDialog } from "@/features/loans/LoanFormDialog";
import { RecurringFormDialog } from "@/features/recurring/RecurringFormDialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { ripple } from "@/lib/ripple";
import { currentMonth, isYearMonth, monthLabel, monthShort } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { ItemFormDialog } from "./ItemFormDialog";
import { MonthTabs } from "./MonthTabs";
import { PaidDateDialog } from "./PaidDateDialog";
import { PayDialog } from "./PayDialog";
import { InkBar, RollingMoney } from "./SheetBits";
import { SheetRow } from "./SheetRow";

const NUDGE = {
  "up-right": "group-hover:-translate-y-0.5 group-hover:translate-x-0.5",
  "down-left": "group-hover:translate-y-0.5 group-hover:-translate-x-0.5",
  up: "group-hover:-translate-y-0.5",
};

/**
 * Everyday shortcut, one cell of the action bar. Same style for all; only the
 * icon (and its meaning color) changes: blue out, green in, amber saving.
 */
function ActionCell({ icon: Icon, tone, nudge, children, onPointerDown, ...props }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        ripple(e);
        onPointerDown?.(e);
      }}
      className={cn(
        "group relative flex min-h-[76px] w-full flex-col items-center justify-center gap-1.5 overflow-hidden px-2 text-[13.5px] font-[560] text-ink transition-colors",
        "hover:bg-sunk disabled:opacity-40 md:min-h-16 md:flex-row md:gap-2.5 md:text-[15px]",
      )}
      {...props}
    >
      <Icon className={cn("size-[22px] transition-transform duration-300", tone, NUDGE[nudge])} strokeWidth={2} aria-hidden />
      <span className="leading-tight">{children}</span>
    </button>
  );
}

/** Bills left open in earlier months shown before "ver todas". */
const CARRY_PREVIEW = 3;

function SectionHead({ title, aside }) {
  return (
    <div className="flex items-center justify-between gap-3 section-head px-4 py-1.5 md:pl-[52px]">
      <span className="label text-muted">{title}</span>
      {aside}
    </div>
  );
}

function TotalLine({ label, cents, strong, tone }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-1.5 md:pl-[52px] md:pr-[168px]">
      <span className={cn("text-[14px]", strong ? "font-[620] text-ink" : "text-muted")}>{label}</span>
      <span className={cn("leaders flex-1 border-b border-dotted border-rule-strong")} aria-hidden />
      <RollingMoney
        cents={cents}
        className={cn("num text-[15px]", strong && "double-rule text-[17px] font-[600]", tone === "late" && "text-late", tone === "paid" && "text-paid")}
      />
    </div>
  );
}

export function MonthPage() {
  const params = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const month = params.month ?? currentMonth();

  const { data, error, reload } = useApi(isYearMonth(month) ? `/months/${month}` : null);
  const accounts = useApi("/accounts");
  const rules = useApi("/recurring", { status: "all" });
  const cards = useApi("/cards");

  const [busyId, setBusyId] = useState(null);
  const [freshId, setFreshId] = useState(null);
  const [itemForm, setItemForm] = useState({ open: false, kind: "EXPENSE", item: null });
  const [ruleForm, setRuleForm] = useState({ open: false, kind: "EXPENSE", rule: null });
  const [payItem, setPayItem] = useState(null);
  const [dateItem, setDateItem] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [purchaseForm, setPurchaseForm] = useState({ open: false, cardId: null });
  const [loanOpen, setLoanOpen] = useState(false);
  const [showAllCarry, setShowAllCarry] = useState(false);
  const [quick, setQuick] = useState(null); // "expense" | "income" | "invest"
  const [debtOpen, setDebtOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const debts = useApi("/debts");

  // Slide direction when changing months (set when navigating).
  const [direction, setDirection] = useState("none");

  if (!isYearMonth(month)) return <Navigate to="/mes" replace />;

  const refresh = () => {
    reload();
    accounts.reload();
    rules.reload();
    cards.reload();
    debts.reload();
  };

  async function action(item, path, message) {
    setBusyId(item.id);
    try {
      await api(`/month-items/${item.id}/${path}`, { method: "POST" });
      if (path === "pay") setFreshId(item.id);
      if (message) toast.success(message);
      reload();
      accounts.reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  }

  const toggle = (item) => (item.status === "PAID" ? action(item, "unpay", "Pagamento desfeito.") : action(item, "pay"));

  /** Inline amount edit: only this month, or the fixed bill from this month on. */
  async function saveAmount(item, amountCents, scope) {
    try {
      if (scope === "future") {
        await api(`/recurring/${item.recurringItemId}`, { method: "PATCH", body: { fromMonth: item.month, amountCents } });
        if (item.status === "PAID") await api(`/month-items/${item.id}`, { method: "PATCH", body: { amountCents } });
        toast.success(`${item.name}: ${formatBRL(amountCents)} de ${monthShort(item.month)} em diante.`);
      } else {
        const res = await api(`/month-items/${item.id}`, { method: "PATCH", body: { amountCents } });
        if (item.source === "CARD_INVOICE") {
          const extra = res.data.extraCents;
          toast.success(`Fatura ${item.name}: ${formatBRL(amountCents)}${extra ? ` (${formatBRL(extra)} em outros gastos)` : ""}.`);
        } else {
          toast.success(`${item.name}: ${formatBRL(amountCents)} só em ${monthShort(item.month)}.`);
        }
      }
      refresh();
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  }

  async function confirmDelete() {
    try {
      await api(`/month-items/${toDelete.id}`, { method: "DELETE" });
      toast.success("Linha excluída.");
      setToDelete(null);
      refresh();
    } catch (e) {
      toast.error(e.message);
    }
  }

  const go = (ym) => {
    setDirection(ym > month ? "right" : ym < month ? "left" : "none");
    navigate(ym === currentMonth() ? "/mes" : `/mes/${ym}`);
  };
  const timing = data?.timing;
  const items = data?.month === month ? data.items : [];
  const salaries = items.filter((i) => i.kind === "SALARY");
  const bills = items.filter((i) => i.kind === "EXPENSE");
  // Extras and loans received: money in that is not part of "salary − bills".
  const extras = items.filter((i) => i.kind === "EXTRA_INCOME" || i.kind === "LOAN_RECEIVED");
  const s = data?.summary;
  const hasAccounts = (accounts.data?.length ?? 0) > 0;
  const primary = accounts.data?.find((a) => a.isPrimary);

  const openRule = (kind) => setRuleForm({ open: true, kind, rule: null });
  const openItem = (kind) => setItemForm({ open: true, kind, item: null });

  const rowHandlers = {
    onToggle: toggle,
    onSaveAmount: saveAmount,
    onPayDetails: setPayItem,
    onPaidDate: setDateItem,
    onEdit: (item) => setItemForm({ open: true, kind: item.kind, item }),
    onEditRule: (item) => setRuleForm({ open: true, kind: item.kind, rule: rules.data?.find((r) => r.id === item.recurringItemId) ?? null, fromMonth: item.month }),
    onSkip: (item) => action(item, "skip", "Marcado como “não houve” neste mês."),
    onUnskip: (item) => action(item, "unskip", "Linha restaurada."),
    onDelete: setToDelete,
    onAddPurchase: (cardId) => setPurchaseForm({ open: true, cardId }),
    onOpenSource: (item) => navigate(item.source === "CARD_INVOICE" ? "/configuracoes/cartoes" : "/configuracoes/emprestimos"),
  };

  let rowNumber = 0;
  const row = (item, extra) => {
    rowNumber += 1;
    return <SheetRow key={item.id} item={item} index={rowNumber} timing={timing} busy={busyId === item.id} fresh={freshId === item.id} {...rowHandlers} {...extra} />;
  };

  const [monthName, year] = monthLabel(month).split(" de ");

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {/* Title: the month and the money available today */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="label flex items-center gap-2">
            Seu mês
            {timing === "future" && <span className="rounded-full bg-accent-soft px-2 py-px text-[11.5px] text-accent">previsão</span>}
            {timing === "past" && <span className="rounded-full bg-sunk px-2 py-px text-[11.5px] text-muted">histórico</span>}
          </p>
          <h1 className="mt-0.5 text-[22px] font-[650] tracking-[-0.02em] capitalize md:text-[28px]" key={month}>
            <span className="inline-block animate-[fade-up_380ms_cubic-bezier(.2,.8,.2,1)]">{monthName}</span> <span className="font-[400] text-muted">{year}</span>
          </h1>
          {timing && timing !== "current" && (
            <button type="button" onClick={() => go(currentMonth())} className="mt-0.5 text-[13px] text-accent hover:underline">
              ← voltar para {monthShort(currentMonth())}
            </button>
          )}
        </div>
        {hasAccounts ? (
          <Link to="/dinheiro" className="group shrink-0 text-right" title="Ver Meu dinheiro">
            <span className="label block">{primary ? `${primary.name} hoje` : "Saldo hoje"}</span>
            <RollingMoney
              cents={accounts.meta?.totalBalanceCents ?? 0}
              className={cn("display block text-[24px] group-hover:underline md:text-[30px]", (accounts.meta?.totalBalanceCents ?? 0) < 0 && "text-late")}
            />
          </Link>
        ) : null}
      </header>

      {/* Everyday shortcuts */}
      <div className="grid grid-cols-4 divide-x divide-rule overflow-hidden rounded-[14px] border border-rule bg-paper">
        <ActionCell icon={ArrowUpRight} tone="text-accent" nudge="up-right" onClick={() => setQuick("expense")}>
          Saída
        </ActionCell>
        <ActionCell icon={ArrowDownLeft} tone="text-paid" nudge="down-left" onClick={() => setQuick("income")}>
          Entrada
        </ActionCell>
        <ActionCell
          icon={PiggyBank}
          tone="text-warn"
          nudge="up"
          title="Guardar na reserva ou investir"
          disabled={(accounts.data?.filter((a) => a.isActive).length ?? 0) < 2}
          onClick={() => setQuick("invest")}
        >
          Guardar
        </ActionCell>
        <Menu
          className="flex"
          items={[
            { label: "Conta a pagar", icon: Receipt, onSelect: () => openItem("EXPENSE") },
            { label: "Nova conta fixa", icon: Repeat, onSelect: () => openRule("EXPENSE") },
            { label: "Compra parcelada", icon: CreditCard, onSelect: () => (cards.data?.length ? setPurchaseForm({ open: true, cardId: null }) : navigate("/configuracoes/cartoes")) },
            { label: "Novo empréstimo", icon: HandCoins, onSelect: () => setLoanOpen(true) },
            { label: "Dívida com alguém", icon: HandHeart, onSelect: () => setDebtOpen(true) },
            { label: "Cadastrar salário", icon: Briefcase, onSelect: () => openRule("SALARY"), hidden: salaries.length > 0 },
            { label: "O que é cada opção?", icon: CircleHelp, onSelect: () => setHelpOpen(true) },
          ]}
          trigger={(props) => (
            <ActionCell icon={MoreHorizontal} tone="text-muted" onClick={props.toggle} aria-expanded={props["aria-expanded"]} aria-haspopup="menu">
              Mais
            </ActionCell>
          )}
        />
      </div>

      {/* Summary: what the month looks like */}
      {s && data?.month === month ? (
        <section aria-label="Resumo do mês" className="grid grid-cols-2 overflow-hidden rounded-[14px] border border-rule bg-paper md:grid-cols-3">
          <div className="border-r border-rule px-4 py-4 md:px-5 md:py-5">
            <p className="label">Salário</p>
            <RollingMoney cents={s.salary.plannedCents} className="display mt-1 block text-[22px] md:text-[28px]" />
            <p className="mt-1 text-[13px] text-muted">
              {salaries.length === 0 ? (
                <button type="button" onClick={() => openRule("SALARY")} className="text-accent hover:underline">
                  cadastrar salário
                </button>
              ) : s.salary.receivedCents >= s.salary.plannedCents ? (
                <span className="inline-flex items-center gap-1 text-paid">
                  <CircleCheck className="size-3.5" aria-hidden /> recebido
                </span>
              ) : (
                `a receber${salaries[0]?.dueDate ? ` dia ${Number(salaries[0].dueDate.slice(8))}` : ""}`
              )}
            </p>
          </div>
          <div className="px-4 py-4 md:border-r md:border-rule md:px-5 md:py-5">
            <p className="label">Contas do mês</p>
            <RollingMoney cents={s.expenses.plannedCents} className="display mt-1 block text-[22px] md:text-[28px]" />
            <InkBar ratio={s.expenses.plannedCents ? s.expenses.paidCents / s.expenses.plannedCents : 0} className="mt-2" />
            <p className="mt-1.5 text-[13px] text-muted">
              falta pagar <span className="num text-ink">{formatBRL(s.expenses.remainingCents)}</span>
            </p>
          </div>
          <div
            className={cn(
              "col-span-2 flex items-center gap-3 border-t border-rule px-4 py-3.5 md:col-span-1 md:flex-col md:items-start md:gap-1 md:border-t-0 md:px-5 md:py-5",
              s.balanceCents < 0 && "bg-late-soft",
            )}
          >
            {s.balanceCents < 0 && <AlertTriangle className="size-5 shrink-0 text-late md:hidden" aria-hidden />}
            <div className="min-w-0 flex-1 md:flex-none">
              <p className={cn("label", s.balanceCents < 0 && "text-late")}>{s.balanceCents < 0 ? "Falta no mês" : "Sobra no mês"}</p>
              <RollingMoney cents={Math.abs(s.balanceCents)} className={cn("display mt-0.5 block text-[22px] md:text-[28px]", s.balanceCents < 0 ? "text-late" : "text-paid")} />
            </div>
            <p className="max-w-[48%] text-right text-[12.5px] leading-snug text-muted md:max-w-none md:text-left md:text-[13px]">
              {s.balanceCents < 0
                ? "o que entrou não cobre as contas do mês"
                : s.resultCents < 0
                  ? `só com o salário faltaria ${formatBRL(-s.resultCents)}`
                  : "tudo que entrou menos as contas"}
            </p>
          </div>
        </section>
      ) : (
        !error && <Skeleton className="h-[150px] rounded-[14px] md:h-[124px]" />
      )}

      {debts.meta?.totals?.owedCents > 0 && (
        <Link to="/dinheiro#dividas" className="sheet flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk">
          <HandHeart className="size-5 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 flex-1 text-[14px]">
            Você deve <span className="num font-[600]">{formatBRL(debts.meta.totals.owedCents)}</span> para {debts.meta.totals.people} {debts.meta.totals.people === 1 ? "pessoa" : "pessoas"}
          </span>
          <ChevronRight className="size-4 text-muted" aria-hidden />
        </Link>
      )}

      {month === currentMonth() && data?.month === month && (
        <FirstSteps
          accounts={accounts.data}
          rules={rules.data}
          cards={cards.data}
          items={data.items}
          onAddSalary={() => openRule("SALARY")}
          onAddBill={() => openRule("EXPENSE")}
          onAddLoan={() => setLoanOpen(true)}
        />
      )}

      {/* Bills left open in earlier months */}
      {data?.carryOver?.length > 0 && (
        <section className="sheet overflow-hidden border-late/30">
          <div className="flex items-center gap-2 bg-late-soft px-4 py-2.5 text-[14px] text-late">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {data.carryOver.length === 1 ? "Ficou 1 conta em aberto de um mês anterior" : `Ficaram ${data.carryOver.length} contas em aberto de meses anteriores`}
          </div>
          <ul className="divide-y divide-rule">
            {(showAllCarry ? data.carryOver : data.carryOver.slice(0, CARRY_PREVIEW)).map((item, i) => (
              <SheetRow key={item.id} item={item} index={i + 1} timing="past" busy={busyId === item.id} fresh={freshId === item.id} monthTag={monthShort(item.month)} {...rowHandlers} />
            ))}
          </ul>
          {data.carryOver.length > CARRY_PREVIEW && (
            <button type="button" onClick={() => setShowAllCarry((v) => !v)} className="w-full border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-late transition-colors hover:bg-late-soft">
              {showAllCarry ? "Mostrar menos" : `Ver todas as ${data.carryOver.length}`}
            </button>
          )}
        </section>
      )}

      {/* The sheet */}
      <div>
        <MonthTabs month={month} onChange={go} />

        {error ? (
          <ErrorState error={error} onRetry={reload} className="mt-4" />
        ) : !data || data.month !== month ? (
          <div className="sheet flex flex-col gap-3 rounded-tl-none p-5">
            <Skeleton className="h-24" />
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : (
          <div
            key={month}
            className={cn(
              "sheet overflow-hidden rounded-tl-none",
              direction === "right" && "animate-[slide-from-right_360ms_cubic-bezier(.2,.8,.2,1)]",
              direction === "left" && "animate-[slide-from-left_360ms_cubic-bezier(.2,.8,.2,1)]",
            )}
          >
            {/* Column headers (desktop) */}
            <div className="hidden grid-cols-[28px_22px_1fr_70px_150px_120px_32px] gap-x-3 px-4 py-2 md:grid">
              <span className="label text-right">#</span>
              <span className="label">Ok</span>
              <span className="label">Conta</span>
              <span className="label">Venc.</span>
              <span className="label pr-2 text-right">Valor</span>
              <span className="label">Situação</span>
              <span />
            </div>

            <SectionHead title="A pagar" aside={<span className="text-[12px] text-muted tabular-nums">{s.expenses.paidCount} de {s.expenses.count} pagas</span>} />
            <ul className="divide-y divide-rule stagger">{bills.map((item) => row(item))}</ul>

            {salaries.length > 0 && (
              <>
                <SectionHead title="A receber" />
                <ul className="divide-y divide-rule">{salaries.map((item) => row(item))}</ul>
              </>
            )}

            {extras.length > 0 && (
              <>
                <SectionHead title="Outras entradas" aside={<span className="text-[12px] text-muted">extras e empréstimos</span>} />
                <ul className="divide-y divide-rule">{extras.map((item) => row(item))}</ul>
              </>
            )}

            {/* Totals, accounting style */}
            <div className="border-t border-rule-strong bg-sunk py-3">
              <TotalLine label="Salário" cents={s.salary.plannedCents} />
              {s.extras.receivedCents > 0 && <TotalLine label="+ Extras recebidos" cents={s.extras.receivedCents} tone="paid" />}
              {s.loansReceived?.receivedCents > 0 && <TotalLine label="+ Empréstimos recebidos" cents={s.loansReceived.receivedCents} tone="paid" />}
              <TotalLine label="− Contas do mês" cents={s.expenses.plannedCents} />
              <TotalLine label={s.balanceCents < 0 ? "Falta no mês" : "Sobra no mês"} cents={s.balanceCents} strong tone={s.balanceCents < 0 ? "late" : "paid"} />
              {s.resultCents !== s.balanceCents && (
                <p className="px-4 pt-1 text-[12px] text-muted md:pl-[52px]">
                  Só salário − contas: {s.resultCents < 0 ? "falta" : "sobra"} {formatBRL(Math.abs(s.resultCents))}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {!hasAccounts && accounts.data && user?.onboardingCompletedAt && (
        <Link to="/configuracoes/contas" className="sheet flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:border-accent">
          <Wallet className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>
            <span className="font-[600]">Cadastre sua conta principal</span>
            <span className="block text-muted">Assim, cada linha marcada como paga já atualiza o seu saldo.</span>
          </span>
        </Link>
      )}

      <p className="text-center text-[12px] text-faint">Dica: clique em qualquer valor para editar, como numa planilha.</p>

      <ItemFormDialog open={itemForm.open} kind={itemForm.kind} item={itemForm.item} month={month} onClose={() => setItemForm((f) => ({ ...f, open: false }))} onSaved={refresh} />
      <RecurringFormDialog
        open={ruleForm.open}
        kind={ruleForm.kind}
        rule={ruleForm.rule}
        startMonth={month}
        fromMonth={ruleForm.fromMonth}
        onClose={() => setRuleForm((f) => ({ ...f, open: false }))}
        onSaved={refresh}
      />
      <PurchaseFormDialog open={purchaseForm.open} cards={cards.data} cardId={purchaseForm.cardId} onClose={() => setPurchaseForm({ open: false, cardId: null })} onSaved={refresh} />
      <LoanFormDialog open={loanOpen} onClose={() => setLoanOpen(false)} onSaved={refresh} />
      <DebtFormDialog key={debtOpen ? "debt-open" : "debt-closed"} open={debtOpen} onClose={() => setDebtOpen(false)} onSaved={debts.reload} />
      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} size="sm" title="Mais opções" description="O que cada uma faz.">
        <dl className="flex flex-col gap-3 text-[13.5px]">
          {[
            ["Conta a pagar", "Uma conta que aparece só neste mês e ainda não foi paga (ex.: conserto que vence dia 20). Fica na lista para marcar quando pagar. Gasto que já foi pago, use Saída."],
            ["Nova conta fixa", "Algo que se repete todo mês (internet, faculdade, assinatura). Cadastra uma vez e aparece sozinho nos meses."],
            ["Compra parcelada", "Compra no cartão com mais detalhes: total ou valor da parcela, fatura de início, compras antigas."],
            ["Novo empréstimo", "Parcelas que aparecem nos próximos meses e o valor que caiu na conta."],
            ["Dívida com alguém", "Dinheiro que você deve para uma pessoa. Data opcional; paga quando der."],
          ].map(([term, text]) => (
            <div key={term}>
              <dt className="font-[600]">{term}</dt>
              <dd className="mt-0.5 text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Dialog>
      <QuickEntryDialog open={quick === "expense" || quick === "income"} mode={quick === "income" ? "income" : "expense"} accounts={accounts.data} cards={cards.data} onClose={() => setQuick(null)} onSaved={refresh} />
      <TransferDialog open={quick === "invest"} accounts={accounts.data} onClose={() => setQuick(null)} onSaved={refresh} />
      <PaidDateDialog key={dateItem?.id ?? "none"} open={Boolean(dateItem)} item={dateItem} onClose={() => setDateItem(null)} onSaved={refresh} />
      <PayDialog open={Boolean(payItem)} item={payItem} accounts={accounts.data} onClose={() => setPayItem(null)} onSaved={refresh} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title="Excluir linha?"
        description={`“${toDelete?.name}” sai deste mês${toDelete?.status === "PAID" ? " e o valor volta para o saldo" : ""}.`}
      />
    </div>
  );
}
