import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Briefcase, ChevronRight, CircleCheck, CircleHelp, CreditCard, FastForward, HandCoins, HandHeart, MoreHorizontal, PiggyBank, Plus, Receipt, Repeat, Wallet } from "lucide-react";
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
import { WishList } from "@/features/wishes/WishList";
import { FirstSteps } from "@/features/help/FirstSteps";
import { QuickEntryDialog } from "@/features/quick/QuickEntryDialog";
import { LoanFormDialog } from "@/features/loans/LoanFormDialog";
import { loanTotals } from "@/features/loans/loan-totals";
import { RecurringFormDialog } from "@/features/recurring/RecurringFormDialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { sumShown } from "@/lib/amounts";
import { monthBills, monthLeftover } from "@/lib/amounts";
import { monthLeft, toReceive } from "@/lib/month-left";
import { ripple } from "@/lib/ripple";
import { currentMonth, isYearMonth, monthLabel, monthShort } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { ItemFormDialog } from "./ItemFormDialog";
import { MonthTabs } from "./MonthTabs";
import { PaidDateDialog } from "./PaidDateDialog";
import { AdvanceDialog } from "./AdvanceDialog";
import { PayDialog } from "./PayDialog";
import { RollingMoney } from "./SheetBits";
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

/**
 * One number of the month summary (Entrou / Saiu / A pagar): a row on
 * phones (label left, amount right), a column from md up.
 */
function MonthStat({ label, cents, tone, hint, hintTone }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 md:flex-col md:items-start md:justify-start md:gap-0 md:px-5 md:py-4">
      <div className="min-w-0 md:contents">
        <p className="text-[14px] text-ink md:order-1 md:text-[12.5px] md:font-[500] md:text-muted">{label}</p>
        {hint && <p className={cn("truncate text-[12px] md:order-3 md:mt-0.5 md:text-[12.5px]", hintTone ?? "text-muted")}>{hint}</p>}
      </div>
      <RollingMoney cents={cents} className={cn("display shrink-0 text-[19px] md:order-2 md:mt-0.5 md:text-[24px]", tone)} />
    </div>
  );
}

/** Bills to pay shown in Resumo before "ver todas". */
const TO_PAY_PREVIEW = 5;

/**
 * Início in three parts, so the page is not one long scroll:
 * Resumo = balances, register buttons, the month in numbers and what is left
 * to pay; Saídas = the full sheet of bills (fixed, cards and loans, one-off);
 * Entradas = salary and one-off income.
 */
const PARTS = [
  { key: "summary", label: "Resumo", hash: "resumo" },
  { key: "out", label: "Saídas", hash: "saidas" },
  { key: "in", label: "Entradas", hash: "entradas" },
];

function PartTabs({ part, onChange, counts }) {
  return (
    <div role="tablist" aria-label="Partes do Início" className="grid grid-cols-3 gap-1 rounded-sm bg-sunk p-1">
      {PARTS.map((p) => (
        <button
          key={p.key}
          type="button"
          role="tab"
          aria-selected={part === p.key}
          onClick={() => onChange(p.key)}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-sm px-2 py-2 text-[13.5px] transition-colors sm:text-[14px]",
            part === p.key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {p.label}
          {counts[p.key] != null && (
            <span className={cn("rounded-full px-1.5 text-[11.5px] tabular-nums", part === p.key ? "bg-sunk text-muted" : "bg-paper/60 text-faint")}>{counts[p.key]}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Newest first: by the line's date, then by when it was registered. */
function newestFirst(list) {
  const day = (i) => i.dueDate ?? i.paidAt ?? "";
  return [...list].sort((a, b) => day(b).localeCompare(day(a)) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

function SectionHead({ title, note, aside }) {
  return (
    <div className="flex items-center justify-between gap-3 section-head px-4 py-1.5 md:pl-[52px]">
      <span className="flex items-baseline gap-2">
        <span className="label text-muted">{title}</span>
        {note && <span className="text-[11.5px] text-faint">{note}</span>}
      </span>
      {aside}
    </div>
  );
}

/** Subtotal of a group of lines (skipped ones out), with how many are paid. */
function GroupTotal({ items, paid, tone }) {
  const active = items.filter((i) => i.status !== "SKIPPED");
  // Same values the rows show (lib/amounts).
  const total = sumShown(active);
  const done = active.filter((i) => i.status === "PAID").length;
  return (
    <span className="flex items-baseline gap-3 tabular-nums">
      {paid && active.length > 0 && (
        <span className="text-[12px] text-muted">
          {done} de {active.length} {done === 1 ? "paga" : "pagas"}
        </span>
      )}
      <span className={cn("num text-[13.5px] font-[650]", tone === "paid" ? "text-paid" : "text-ink")}>{formatBRL(total)}</span>
    </span>
  );
}

/** "+ nova …" at the end of a group. */
function AddLine({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-muted transition-colors hover:bg-sunk hover:text-ink md:pl-[52px]">
      <Plus className="size-3.5" aria-hidden /> {children}
    </button>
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

/** An invoice advance made this month (money already out of the account); opens that invoice's month. */
function AdvanceLine({ advance, account, onOpen }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[22px_1fr_auto] items-center gap-x-3 px-3 py-2.5 text-left transition-colors hover:bg-sunk sm:px-4 md:grid-cols-[28px_22px_1fr_96px_150px_120px_32px]">
        <span className="hidden md:block" aria-hidden />
        <FastForward className="size-[18px] text-paid" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-[14.5px] font-[500] text-ink">
            {advance.isInvoice === false ? `Parte paga · ${advance.invoiceName}` : `Adiantamento · fatura ${advance.invoiceName}`}
          </span>
          <span className="block truncate text-[12px] text-faint">
            {advance.isInvoice === false
              ? `conta de ${advance.invoiceMonth ? monthShort(advance.invoiceMonth) : "outro mês"}`
              : advance.invoiceMonth
                ? `fatura de ${monthShort(advance.invoiceMonth)}`
                : "fatura"}
            {/* the account only when it is not the card itself ("fatura Nubank · de Nubank" repeated) */}
            {account && account.name !== advance.invoiceName ? ` · saiu do ${account.name}` : ""} · {advance.isInvoice === false ? "ver a conta →" : "ver a fatura →"}
          </span>
        </span>
        <span className="hidden text-[13px] text-muted tabular-nums md:block">
          {advance.date.slice(8, 10)}/{advance.date.slice(5, 7)}
        </span>
        <span className="num pr-2 text-right text-[14.5px] text-muted">{formatBRL(advance.amountCents)}</span>
        <span className="hidden text-[12.5px] font-[540] text-paid md:block">{advance.isInvoice === false ? "pago em parte" : "adiantado"}</span>
        <span className="hidden md:block" aria-hidden />
      </button>
    </li>
  );
}

/** A card purchase or subscription charged this month: spent now, paid in the invoice (usually next month's). Only shown; opens that invoice's month. */
function CardPurchaseLine({ purchase, onOpen }) {
  const parts = purchase.installmentCount > 1 ? ` · ${purchase.installmentCount}x` : "";
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[22px_1fr_auto] items-center gap-x-3 px-3 py-2.5 text-left transition-colors hover:bg-sunk sm:px-4 md:grid-cols-[28px_22px_1fr_96px_150px_120px_32px]">
        <span className="hidden md:block" aria-hidden />
        {purchase.type === "subscription" ? <Repeat className="size-[18px] text-muted" aria-hidden /> : <CreditCard className="size-[18px] text-muted" aria-hidden />}
        <span className="min-w-0">
          <span className="block truncate text-[14.5px] font-[500] text-ink">{purchase.description}</span>
          <span className="block truncate text-[12px] text-faint">
            {purchase.type === "subscription" ? "assinatura · " : ""}{purchase.cardName ?? "cartão"}{parts} · fatura de {monthShort(purchase.invoiceMonth)} →
          </span>
        </span>
        <span className="hidden text-[13px] text-muted tabular-nums md:block">
          {purchase.date ? `${purchase.date.slice(8, 10)}/${purchase.date.slice(5, 7)}` : "—"}
        </span>
        <span className="num pr-2 text-right text-[14.5px] text-muted">{formatBRL(purchase.totalCents)}</span>
        <span className="hidden text-[12.5px] font-[540] text-muted md:block">na fatura</span>
        <span className="hidden md:block" aria-hidden />
      </button>
    </li>
  );
}

export function MonthPage({ monthPath = "/mes" }) {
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
  const [advanceItem, setAdvanceItem] = useState(null); // card invoice paid ahead in parts
  const [dateItem, setDateItem] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [purchaseForm, setPurchaseForm] = useState({ open: false, cardId: null });
  const [loanOpen, setLoanOpen] = useState(false);
  const [showAllToPay, setShowAllToPay] = useState(false);
  const [quick, setQuick] = useState(null); // "expense" | "income" | "invest"
  const [debtOpen, setDebtOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // #saidas / #entradas open a part directly; Resumo is the default.
  const [part, setPart] = useState(() => PARTS.find((p) => `#${p.hash}` === window.location.hash)?.key ?? "summary");
  const choosePart = (key) => {
    setPart(key);
    window.history.replaceState(null, "", `#${PARTS.find((p) => p.key === key).hash}`);
  };
  const debts = useApi("/debts");
  const loans = useApi("/loans");

  // Slide direction when changing months (set when navigating).
  const [direction, setDirection] = useState("none");

  if (!isYearMonth(month)) return <Navigate to={monthPath} replace />;

  const refresh = () => {
    reload();
    accounts.reload();
    rules.reload();
    cards.reload();
    debts.reload();
    loans.reload();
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
          toast.success(`Fatura ${item.name}: ${formatBRL(amountCents)}${extra ? ` (${formatBRL(extra)} em avulsos)` : ""}.`);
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
    navigate(ym === currentMonth() ? monthPath : `${monthPath}/${ym}`);
  };
  const timing = data?.timing;
  const items = data?.month === month ? data.items : [];
  const salaries = items.filter((i) => i.kind === "SALARY");
  const bills = items.filter((i) => i.kind === "EXPENSE");
  const fixedBills = bills.filter((i) => i.source === "RECURRING");
  const cardBills = bills.filter((i) => i.source === "CARD_INVOICE");
  const loanBills = bills.filter((i) => i.source === "LOAN");
  const loansInfo = loanTotals(loans.data);
  // One-off lines newest first, so the last one registered is on top (to pick up from the bank history).
  const oneOffBills = newestFirst(bills.filter((i) => i.source !== "RECURRING" && i.source !== "CARD_INVOICE" && i.source !== "LOAN"));
  // Extras and loans received: money in that is not part of "salary − bills".
  const extras = newestFirst(items.filter((i) => i.kind === "EXTRA_INCOME" || i.kind === "LOAN_RECEIVED"));
  const s = data?.summary;
  const advancesOut = data?.month === month ? (data.advancesOut ?? []) : [];
  const cardPurchases = data?.month === month ? (data.cardPurchases ?? []) : [];
  const toPay = [
    ...(data?.carryOver ?? []),
    ...[...bills.filter((i) => i.status === "PENDING")].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
  ];
  const hasAccounts = (accounts.data?.length ?? 0) > 0;
  const primary = accounts.data?.find((a) => a.isPrimary);

  // Month at a glance: received so far, still to receive, bills left.
  const inCents = s ? s.salary.receivedCents + s.extras.receivedCents + (s.loansReceived?.receivedCents ?? 0) : 0;
  const toReceiveCents = s ? toReceive(s) : 0;
  const pendingCount = s ? s.expenses.count - s.expenses.paidCount : 0;
  // Hero: the primary account big; other everyday accounts beside it, never summed into it.
  const otherAccounts = (accounts.data ?? []).filter((a) => a.isActive && !a.isPrimary && (a.group === "available" || a.group === "benefit"));
  const heroAccount = primary ?? otherAccounts[0];

  // This month's sobra = everyday accounts today + salary still to come − bills still to pay.
  // Reserve, investments and benefit money stay out. Past/future months keep "in − bills".
  const byAccount = timing === "current" && hasAccounts;
  const live = s ? monthLeft({ accounts: accounts.data ?? [], summary: s, carryOver: data?.carryOver ?? [] }) : null;
  const { availableCents = 0, toPayCents = 0 } = live ?? {};
  const leftCents = s ? (byAccount ? live.leftCents : monthLeftover(s)) : 0;
  // This month the numbers are already on screen above: no explanation line.
  const leftHint = byAccount ? null : leftCents < 0 ? "este mês sai mais do que entra" : "o que entra cobre o que sai";

  const openRule = (kind) => setRuleForm({ open: true, kind, rule: null });
  const openItem = (kind) => setItemForm({ open: true, kind, item: null });

  const rowHandlers = {
    onToggle: toggle,
    onSaveAmount: saveAmount,
    onPayDetails: setPayItem,
    onPaidDate: setDateItem,
    onAdvance: setAdvanceItem,
    onEdit: (item) => setItemForm({ open: true, kind: item.kind, item }),
    onEditRule: (item) => setRuleForm({ open: true, kind: item.kind, rule: rules.data?.find((r) => r.id === item.recurringItemId) ?? null, fromMonth: item.month }),
    onSkip: (item) => action(item, "skip", "Marcado como “não houve” neste mês."),
    onUnskip: (item) => action(item, "unskip", "Linha restaurada."),
    onDelete: setToDelete,
    onAddPurchase: (cardId) => setPurchaseForm({ open: true, cardId }),
    onOpenSource: (item) => navigate(item.source === "CARD_INVOICE" ? "/configuracoes/cartoes" : "/dinheiro#emprestimos"),
  };

  let rowNumber = 0;
  const row = (item, extra) => {
    rowNumber += 1;
    return <SheetRow key={item.id} item={item} index={rowNumber} timing={timing} busy={busyId === item.id} fresh={freshId === item.id} {...rowHandlers} {...extra} />;
  };

  const [monthName, year] = monthLabel(month).split(" de ");

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {/* Everyday shortcuts: on top of every part, so registering is always one tap away */}
      <div data-tour="actions" className="grid grid-cols-4 divide-x divide-rule overflow-hidden rounded-sm border border-rule bg-paper">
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

      <PartTabs part={part} onChange={choosePart} counts={{ out: bills.length, in: salaries.length + extras.length }} />

      {part === "summary" && (
        <>
          {/* Any month's summary in one tap (December, the next invoice...) */}
          <MonthTabs month={month} onChange={go} variant="pills" />

          {/* Hero: the month and the money in the account today */}
          <section data-tour="balance" className="sheet px-5 py-5 md:px-7 md:py-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="flex flex-wrap items-center gap-x-2 text-[20px] font-[650] tracking-[-0.02em] capitalize md:text-[24px]" key={month}>
                  <span className="inline-block animate-[fade-up_380ms_cubic-bezier(.2,.8,.2,1)]">
                    {monthName} <span className="font-[400] text-muted">{year}</span>
                  </span>
                  {timing === "future" && <span className="rounded-full bg-accent-soft px-2 py-px text-[11.5px] font-[560] tracking-normal text-accent normal-case">previsão</span>}
                  {timing === "past" && <span className="rounded-full bg-sunk px-2 py-px text-[11.5px] font-[560] tracking-normal text-muted normal-case">histórico</span>}
                </h1>
                {timing && timing !== "current" && (
                  <button type="button" onClick={() => go(currentMonth())} className="mt-0.5 text-[13px] text-accent hover:underline">
                    ← voltar para {monthShort(currentMonth())}
                  </button>
                )}
              </div>
            </div>
            {heroAccount ? (
              <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
                <Link to="/dinheiro" className="group block" title="Ver Meu dinheiro">
                  <span className="label block">Saldo no {heroAccount.name}</span>
                  <RollingMoney
                    cents={heroAccount.currentBalanceCents}
                    className={cn("display block text-[38px] leading-[1.05] group-hover:underline md:text-[48px]", heroAccount.currentBalanceCents < 0 && "text-late")}
                  />
                </Link>
                {otherAccounts.filter((a) => a.id !== heroAccount.id && a.currentBalanceCents !== 0).length > 0 && (
                  <ul className="flex flex-wrap gap-x-6 gap-y-2 pb-1">
                    {otherAccounts
                      .filter((a) => a.id !== heroAccount.id && a.currentBalanceCents !== 0)
                      .map((a) => (
                        <li key={a.id}>
                          <Link to="/dinheiro" className="group block">
                            <span className="label block">{a.name}</span>
                            <RollingMoney cents={a.currentBalanceCents} className={cn("display block text-[18px] group-hover:underline md:text-[20px]", a.currentBalanceCents < 0 && "text-late")} />
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ) : (
              hasAccounts === false &&
              accounts.data && (
                <Link to="/configuracoes/contas" className="mt-4 inline-block text-[14px] text-accent hover:underline">
                  Cadastre sua conta para ver o saldo →
                </Link>
              )
            )}
          </section>

          {/* Month: what came in, what went out, what is left to pay */}
          {s && data?.month === month ? (
            <section data-tour="summary" aria-label="Resumo do mês" className="sheet overflow-hidden">
              <div className="divide-y divide-rule md:grid md:grid-cols-3 md:divide-x md:divide-y-0">
                <MonthStat label="Entrou" cents={inCents} tone="text-paid" hint={toReceiveCents > 0 ? `+${formatBRL(toReceiveCents)} a receber` : null} />
                <MonthStat
                  label="Saiu"
                  cents={s.expenses.outCents ?? s.expenses.paidCents}
                  hint={s.expenses.advancedOutCents > 0 ? `inclui ${formatBRL(s.expenses.advancedOutCents)} adiantados de fatura` : null}
                />
                <MonthStat
                  label="A pagar"
                  cents={s.expenses.remainingCents}
                  hint={pendingCount === 0 ? "tudo pago" : s.overdueCount > 0 ? `${s.overdueCount} atrasada${s.overdueCount > 1 ? "s" : ""}` : `${pendingCount} ${pendingCount === 1 ? "conta" : "contas"}`}
                  hintTone={s.overdueCount > 0 ? "font-[600] text-late" : undefined}
                />
              </div>
              <div className={cn("flex items-center gap-3 border-t px-4 py-3 md:px-5", leftCents < 0 ? "border-late/25 bg-late-soft" : "border-paid/20 bg-paid-soft")}>
                {leftCents < 0 ? <AlertTriangle className="size-5 shrink-0 text-late" aria-hidden /> : <CircleCheck className="size-5 shrink-0 text-paid" aria-hidden />}
                <div className="min-w-0 flex-1">
                  <p className={cn("text-[14.5px] font-[620]", leftCents < 0 ? "text-late" : "text-paid")}>{leftCents < 0 ? "Mês no vermelho" : "Mês no azul"}</p>
                  {leftHint && <p className="text-[12px] text-muted">{leftHint}</p>}
                </div>
                <div className="text-right">
                  <p className="text-[12px] text-muted">{leftCents < 0 ? "falta" : "sobra"}</p>
                  <RollingMoney cents={Math.abs(leftCents)} className={cn("display block text-[20px] md:text-[24px]", leftCents < 0 ? "text-late" : "text-paid")} />
                </div>
              </div>
            </section>
          ) : (
            !error && <Skeleton className="h-[150px] rounded-sm md:h-[124px]" />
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

          {loansInfo.active.length > 0 && (
            <Link to="/dinheiro#emprestimos" className="sheet flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk">
              <HandCoins className="size-5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 text-[14px]">
                Empréstimos: faltam <span className="num font-[600]">{formatBRL(loansInfo.remainingCents)}</span> em {loansInfo.active.length} {loansInfo.active.length === 1 ? "contrato" : "contratos"}
                {loansInfo.monthlyCents > 0 && (
                  <span className="text-muted">
                    {" "}
                    · parcela deste mês <span className="num">{formatBRL(loansInfo.monthlyCents)}</span>
                  </span>
                )}
              </span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          )}

          <WishList accounts={accounts.data} cards={cards.data} onExpenseSaved={refresh} />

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

          {/* What is left to pay: earlier months first, then this month */}
          {data?.month === month && (
            <section data-tour="topay" className={cn("sheet overflow-hidden", data.carryOver.length > 0 && "border-late/30")}>
              <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2.5 md:px-5">
                <h2 className="text-[16px] font-[650] tracking-[-0.01em]">Para pagar</h2>
                {toPay.length > 0 && (
                  <span className="text-[13px] text-muted">
                    {toPay.length} {toPay.length === 1 ? "conta" : "contas"} · <span className="num font-[600] text-ink">{formatBRL(sumShown(toPay))}</span>
                  </span>
                )}
              </div>
              {data.carryOver.length > 0 && (
                <p className="flex items-center gap-2 bg-late-soft px-4 py-2 text-[13px] text-late md:px-5">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                  {data.carryOver.length === 1 ? "1 ficou de um mês anterior" : `${data.carryOver.length} ficaram de meses anteriores`}
                </p>
              )}
              {toPay.length ? (
                <ul className="divide-y divide-rule border-t border-rule">
                  {(showAllToPay ? toPay : toPay.slice(0, TO_PAY_PREVIEW)).map((item, i) => (
                    <SheetRow
                      key={item.id}
                      item={item}
                      index={i + 1}
                      timing={item.month < currentMonth() ? "past" : timing}
                      busy={busyId === item.id}
                      fresh={freshId === item.id}
                      monthTag={item.month !== month ? monthShort(item.month) : undefined}
                      {...rowHandlers}
                    />
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 border-t border-rule px-4 py-3 text-[14px] text-paid md:px-5">
                  <CircleCheck className="size-4" aria-hidden /> Tudo pago neste mês.
                </p>
              )}
              {toPay.length > TO_PAY_PREVIEW && (
                <button type="button" onClick={() => setShowAllToPay((v) => !v)} className="w-full border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-accent transition-colors hover:bg-sunk">
                  {showAllToPay ? "Mostrar menos" : `Ver todas (${toPay.length})`}
                </button>
              )}
            </section>
          )}

          {!hasAccounts && accounts.data && user?.onboardingCompletedAt && (
            <Link to="/configuracoes/contas" className="sheet flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:border-accent">
              <Wallet className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <span>
                <span className="font-[600]">Cadastre sua conta principal</span>
                <span className="block text-muted">Assim, cada linha marcada como paga já atualiza o seu saldo.</span>
              </span>
            </Link>
          )}
        </>
      )}

      {part !== "summary" && (
        <>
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
                <div className="hidden grid-cols-[28px_22px_1fr_96px_150px_120px_32px] gap-x-3 px-4 py-2 md:grid">
                  <span className="label text-right">#</span>
                  <span className="label">Ok</span>
                  <span className="label">{part === "out" ? "Saída" : "Entrada"}</span>
                  <span className="label">Data</span>
                  <span className="label pr-2 text-right">Valor</span>
                  <span className="label">Situação</span>
                  <span />
                </div>

                <div key={part} className="animate-[fade-up_200ms_ease-out]">
                  {part === "out" && (
                    <>
                      {/* Everything that goes out: fixed bills, cards and loans, one-off spending */}
                      <SectionHead title="Contas fixas" aside={<GroupTotal items={fixedBills} paid />} />
                      <ul className="divide-y divide-rule stagger">{fixedBills.map((item) => row(item))}</ul>
                      <AddLine onClick={() => openRule("EXPENSE")}>nova conta fixa</AddLine>

                      {cardBills.length > 0 && (
                        <>
                          <SectionHead title="Cartões" aside={<GroupTotal items={cardBills} paid />} />
                          <ul className="divide-y divide-rule stagger">{cardBills.map((item) => row(item))}</ul>
                        </>
                      )}

                      {loanBills.length > 0 && (
                        <>
                          <SectionHead title="Empréstimos" aside={<GroupTotal items={loanBills} paid />} />
                          <ul className="divide-y divide-rule stagger">{loanBills.map((item) => row(item))}</ul>
                        </>
                      )}

                      {advancesOut.length > 0 && (
                        <>
                          <SectionHead
                            title={advancesOut.some((a) => a.isInvoice === false) ? "Pagos em partes" : "Adiantamentos de fatura"}
                            note="saíram da conta neste mês"
                            aside={<span className="num text-[13px] text-muted">{formatBRL(advancesOut.reduce((t, a) => t + a.amountCents, 0))}</span>}
                          />
                          <ul className="divide-y divide-rule">
                            {advancesOut.map((a) => (
                              <AdvanceLine key={a.id} advance={a} account={accounts.data?.find((x) => x.id === a.accountId)} onOpen={() => a.invoiceMonth && go(a.invoiceMonth)} />
                            ))}
                          </ul>
                        </>
                      )}

                      {cardPurchases.length > 0 && (
                        <>
                          <SectionHead
                            title="No cartão neste mês"
                            note="pagos na fatura"
                            aside={<span className="num text-[13px] text-muted">{formatBRL(cardPurchases.reduce((t, p) => t + p.totalCents, 0))}</span>}
                          />
                          <ul className="divide-y divide-rule">
                            {cardPurchases.map((p) => <CardPurchaseLine key={p.id} purchase={p} onOpen={() => go(p.invoiceMonth)} />)}
                          </ul>
                        </>
                      )}

                      <SectionHead title="Saídas avulsas" note={oneOffBills.length > 1 ? "mais recente primeiro" : undefined} aside={oneOffBills.length > 0 && <GroupTotal items={oneOffBills} />} />
                      <AddLine onClick={() => setQuick("expense")}>{oneOffBills.length ? "nova saída" : "nenhuma saída avulsa · registrar saída"}</AddLine>
                      {oneOffBills.length > 0 && <ul className="divide-y divide-rule border-t border-rule stagger">{oneOffBills.map((item) => row(item))}</ul>}
                    </>
                  )}

                  {part === "in" && (
                    <>
                      {salaries.length > 0 && (
                        <>
                          <SectionHead title="Salário" aside={<GroupTotal items={salaries} tone="paid" />} />
                          <ul className="divide-y divide-rule">{salaries.map((item) => row(item))}</ul>
                        </>
                      )}
                      <SectionHead title="Entradas avulsas" note={extras.length > 1 ? "mais recente primeiro" : undefined} aside={extras.length > 0 && <GroupTotal items={extras} tone="paid" />} />
                      <AddLine onClick={() => setQuick("income")}>{extras.length ? "nova entrada" : "nenhuma entrada avulsa · registrar entrada"}</AddLine>
                      {extras.length > 0 && <ul className="divide-y divide-rule border-t border-rule">{extras.map((item) => row(item))}</ul>}
                    </>
                  )}
                </div>

                {/* Totals, accounting style. This month: from the accounts; other months: in − bills. */}
                {byAccount ? (
                  <div className="border-t border-rule-strong bg-sunk py-3">
                    <TotalLine label="Na conta hoje" cents={availableCents} />
                    {toReceiveCents > 0 && <TotalLine label="+ A receber" cents={toReceiveCents} tone="paid" />}
                    <TotalLine label="− A pagar" cents={toPayCents} />
                    <TotalLine label={leftCents < 0 ? "Falta no mês" : "Sobra no mês"} cents={leftCents} strong tone={leftCents < 0 ? "late" : "paid"} />
                    <p className="px-4 pt-1 text-[12px] text-muted md:pl-[52px]">Reserva, investimentos e Caju ficam de fora.</p>
                  </div>
                ) : (
                  <div className="border-t border-rule-strong bg-sunk py-3">
                    <TotalLine label="Salário" cents={s.salary.plannedCents} />
                    {s.extras.plannedCents > 0 && (
                      <TotalLine label={s.extras.plannedCents > s.extras.receivedCents ? "+ Extras (recebidos e a receber)" : "+ Extras recebidos"} cents={s.extras.plannedCents} tone="paid" />
                    )}
                    {s.loansReceived?.receivedCents > 0 && <TotalLine label="+ Empréstimos recebidos" cents={s.loansReceived.receivedCents} tone="paid" />}
                    <TotalLine label="− Contas do mês" cents={monthBills(s)} />
                    <TotalLine label={monthLeftover(s) < 0 ? "Falta no mês" : "Sobra no mês"} cents={monthLeftover(s)} strong tone={monthLeftover(s) < 0 ? "late" : "paid"} />
                    {s.expenses.advancedCents > 0 && (
                      <p className="px-4 pt-1 text-[12px] text-muted md:pl-[52px]">
                        {formatBRL(s.expenses.advancedCents)} já foram pagos antes (em partes ou adiantados), por isso não entram aqui.
                      </p>
                    )}
                    {s.resultCents !== s.balanceCents && (
                      <p className="px-4 pt-1 text-[12px] text-muted md:pl-[52px]">
                        Só salário − contas: {s.resultCents < 0 ? "falta" : "sobra"} {formatBRL(Math.abs(s.resultCents))}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-[12px] text-faint">Dica: clique em qualquer valor para editar, como numa planilha.</p>
        </>
      )}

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
      <QuickEntryDialog
        open={quick === "expense" || quick === "income"}
        mode={quick === "income" ? "income" : "expense"}
        accounts={accounts.data}
        cards={cards.data}
        onClose={() => setQuick(null)}
        onSaved={refresh}
      />
      <TransferDialog open={quick === "invest"} accounts={accounts.data} onClose={() => setQuick(null)} onSaved={refresh} />
      <PaidDateDialog key={dateItem?.id ?? "none"} open={Boolean(dateItem)} item={dateItem} onClose={() => setDateItem(null)} onSaved={refresh} />
      <PayDialog open={Boolean(payItem)} item={payItem} accounts={accounts.data} onClose={() => setPayItem(null)} onSaved={refresh} onAdvance={setAdvanceItem} />
      <AdvanceDialog open={Boolean(advanceItem)} item={advanceItem} accounts={accounts.data} onClose={() => setAdvanceItem(null)} onSaved={refresh} />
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
