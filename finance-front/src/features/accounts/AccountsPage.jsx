import { ArrowLeftRight, History, MoreHorizontal, Pencil, Plus, Power, Scale, Star, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { HelpButton, HelpPanel } from "@/components/ui/Help";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PageHeader } from "@/components/ui/Layout";
import { Menu } from "@/components/ui/Menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { InkBar, RollingMoney } from "@/features/month/SheetBits";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { ItemChip } from "@/components/ui/ItemIcon";
import { formatBRL } from "@/lib/money";
import { coverageText } from "@/lib/score";
import { currentMonth } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { useAuth } from "@/auth/AuthProvider";
import { DebtsTab } from "@/features/debts/DebtsTab";
import { SavingsTab } from "./SavingsTab";
import { AccountFormDialog } from "./AccountFormDialog";
import { GROUPS, accountTypeLabel } from "./account-types";
import { AdjustDialog, EntriesDialog, TransferDialog } from "./MoneyMoveDialogs";

const GROUP_ORDER = ["available", "reserve", "invested", "benefit"];
const GROUP_COLOR = { available: "var(--accent)", reserve: "var(--paid)", invested: "var(--warn)" };

function AccountRow({ account, manage, onEdit, onPrimary, onToggle, onDelete, onAdjust, onEntries, onTransfer }) {
  return (
    <li className={cn("group/row flex flex-wrap items-center gap-3 px-4 py-3", !account.isActive && "opacity-55")}>
      <ItemChip name={account.icon} color={account.color} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-[15px]">
          {account.name}
          {account.isPrimary && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-[600] text-accent">
              <Star className="size-3 fill-current" aria-hidden /> principal
            </span>
          )}
          {!account.isActive && <span className="text-[11px] text-faint">inativa</span>}
        </p>
        <p className="truncate text-[12px] text-faint">
          {accountTypeLabel(account.type)}
          {account.institution ? ` · ${account.institution}` : ""} · desde {formatDate(account.initialBalanceDate)}
        </p>
      </div>
      <span className={cn("num text-[15px]", account.currentBalanceCents < 0 && "text-late")}>{formatBRL(account.currentBalanceCents)}</span>
      <Menu
        items={[
          { label: "Ver movimentações", icon: History, onSelect: onEntries },
          { label: "Transferir daqui", icon: ArrowLeftRight, onSelect: onTransfer, hidden: !account.isActive },
          { label: "Ajustar saldo", icon: Scale, onSelect: onAdjust },
          { label: "Editar", icon: Pencil, onSelect: onEdit, hidden: !manage },
          { label: "Tornar principal", icon: Star, onSelect: onPrimary, hidden: !manage || account.isPrimary || !account.isActive || account.group === "benefit" },
          { label: account.isActive ? "Desativar" : "Reativar", icon: Power, onSelect: onToggle, hidden: !manage },
          { label: "Excluir", icon: Trash2, onSelect: onDelete, danger: true, hidden: !manage },
        ]}
        trigger={(props) => (
          <button type="button" onClick={props.toggle} aria-expanded={props["aria-expanded"]} aria-haspopup="menu" aria-label={`Ações para ${account.name}`} className="grid size-8 place-items-center rounded-full text-faint opacity-70 hover:bg-sunk hover:text-ink group-hover/row:opacity-100">
            <MoreHorizontal className="size-4" />
          </button>
        )}
      />
    </li>
  );
}

/** A group title in the accounts list; what the group is for opens with the "?". */
function GroupHead({ group }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="section-head px-4 py-1">
      <div className="flex items-center gap-1">
        <span className="label text-muted">{GROUPS[group].label}</span>
        <HelpButton open={open} onClick={() => setOpen((v) => !v)} about={GROUPS[group].label} />
      </div>
      {open && <HelpPanel className="mb-1.5">{GROUPS[group].hint}</HelpPanel>}
    </div>
  );
}

/** Benefit accounts (Caju, VR…) under the net worth: name and balance; the why opens with the "?". */
function BenefitAccounts({ accounts }) {
  const [open, setOpen] = useState(false);
  if (accounts.length === 0) return null;
  return (
    <div className="mt-5 border-t border-dashed border-rule pt-3">
      <p className="flex items-center gap-1 text-[13px] text-muted">
        <span className="size-2 rounded-full" style={{ background: "#c77d4f" }} aria-hidden />
        <span className="ml-1">Benefício</span>
        <HelpButton open={open} onClick={() => setOpen((v) => !v)} about="benefício" />
      </p>
      {open && <HelpPanel className="mt-1 mb-2">{GROUPS.benefit.hint}</HelpPanel>}
      <ul className="flex flex-wrap gap-x-8 gap-y-2">
        {accounts.map((a) => (
          <li key={a.id}>
            <span className="block text-[13px] text-ink-2">{a.name}</span>
            <RollingMoney cents={a.currentBalanceCents} className={cn("num block text-[20px]", a.currentBalanceCents < 0 && "text-late")} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Emergency reserve vs. the goal set in Metas (months of the fixed bills): one line, the why behind the "?". */
function ReserveGoal({ reserveCents, monthlyBillsCents, goalMonths }) {
  const [help, setHelp] = useState(false);
  if (!monthlyBillsCents) return <p className="mt-2 text-[12px] text-faint">Cadastre suas contas fixas para ver a meta.</p>;
  const goal = monthlyBillsCents * goalMonths;
  const done = reserveCents >= goal;
  return (
    <div className="mt-3">
      <InkBar ratio={reserveCents / goal} className="h-[7px]" />
      <p className="mt-1.5 flex items-center justify-between gap-x-3 text-[12.5px] text-muted">
        <span>
          cobre <strong className="text-ink">{coverageText(reserveCents / monthlyBillsCents)}</strong>
        </span>
        <span className="flex items-center gap-0.5">
          {done ? "meta batida" : <>meta <strong className="num ml-1 text-ink">{formatBRL(goal)}</strong></>}
          <HelpButton open={help} onClick={() => setHelp((v) => !v)} about="meta da reserva" />
        </span>
      </p>
      {help && (
        <HelpPanel className="mt-1.5">
          A meta é {goalMonths} meses das contas fixas ({formatBRL(monthlyBillsCents)} × {goalMonths}). Dá para mudar em Metas.
        </HelpPanel>
      )}
    </div>
  );
}

/** Configurações → Contas e caixinhas: create, edit, deactivate, delete. */
export function ManageAccountsPage() {
  return <AccountsPage manage />;
}

/**
 * Meu dinheiro: balances and everyday money moves (transfer, adjust, Caju).
 * With `manage`, the set-up version shown under Configurações.
 */
export function AccountsPage({ manage = false }) {
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const { data: accounts, meta, error, loading, reload } = useApi("/accounts", { includeInactive: showInactive });
  const month = useApi(`/months/${currentMonth()}`);
  const [form, setForm] = useState({ open: false, account: null });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [move, setMove] = useState({ type: null, account: null, toId: null }); // transfer | adjust | credit | entries
  const closeMove = () => setMove({ type: null, account: null, toId: null });
  const { user } = useAuth();
  // Meu dinheiro has three tabs; #dividas / #investimentos open one directly.
  const [tab, setTab] = useState(() => (typeof window !== "undefined" && ["#dividas", "#emprestimos"].includes(window.location.hash) ? "debts" : window.location.hash === "#investimentos" ? "savings" : "accounts"));
  const [newType, setNewType] = useState(null);

  async function patch(account, body, message) {
    try {
      await api(`/accounts/${account.id}`, { method: "PATCH", body });
      toast.success(message);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/accounts/${toDelete.id}`, { method: "DELETE" });
      toast.success("Excluída.");
      setToDelete(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDeleting(false);
    }
  }

  const netWorth = meta?.netWorthCents ?? 0;
  const parts = [
    { key: "available", cents: Math.max(0, meta?.totalBalanceCents ?? 0) },
    { key: "reserve", cents: Math.max(0, meta?.reserveCents ?? 0) },
    { key: "invested", cents: Math.max(0, meta?.investedCents ?? 0) },
  ];
  const partsTotal = parts.reduce((t, p) => t + p.cents, 0);
  const groupTotal = { available: meta?.totalBalanceCents ?? 0, reserve: meta?.reserveCents ?? 0, invested: meta?.investedCents ?? 0, benefit: meta?.benefitCents ?? 0 };

  return (
    <div className="flex flex-col gap-8">
      {manage ? (
        <PageHeader
          title="Contas e caixinhas"
          description="Onde seu dinheiro fica: a conta principal (Nubank), reserva, investimentos e benefícios como o Caju."
          actions={
            <Button onClick={() => setForm({ open: true, account: null })}>
              <Plus className="size-4" aria-hidden /> Nova conta
            </Button>
          }
        />
      ) : (
        <PageHeader
          title="Seu dinheiro hoje"
          description="Um saldo para o dia a dia, separado da reserva e dos investimentos. Mover dinheiro entre eles não conta como gasto."
          actions={
            <Button variant="secondary" onClick={() => setMove({ type: "transfer", account: null })} disabled={(accounts?.filter((a) => a.isActive).length ?? 0) < 2}>
              <ArrowLeftRight className="size-4" aria-hidden /> Transferir / investir
            </Button>
          }
        />
      )}

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !accounts ? (
        <Skeleton className="h-72" />
      ) : accounts.length === 0 && !showInactive ? (
        <EmptyState
          icon={Wallet}
          title="Comece pela conta principal"
          description="Cadastre a conta onde seu dinheiro do dia a dia fica (ex.: Nubank) com o saldo de hoje. Depois, se quiser, a reserva de emergência e os investimentos."
          action={
            manage ? (
              <Button onClick={() => setForm({ open: true, account: null })}>
                <Plus className="size-4" aria-hidden /> Cadastrar conta principal
              </Button>
            ) : (
              <Link to="/configuracoes/contas" className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-[560] text-accent-ink hover:brightness-110">
                <Plus className="size-4" aria-hidden /> Cadastrar conta principal
              </Link>
            )
          }
        />
      ) : (
        <>
          {!manage && (
            <div role="tablist" aria-label="Meu dinheiro" className="-mt-2 grid grid-cols-3 gap-1 rounded-sm bg-sunk p-1">
              {[
                ["accounts", "Contas"],
                ["savings", "Reserva e investimentos"],
                ["debts", "Dívidas"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={cn("rounded-sm px-2 py-2 text-[13px] leading-tight transition-colors sm:text-[14px]", tab === key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {!manage && tab === "savings" && (
            <SavingsTab
              accounts={accounts}
              meta={meta}
              monthlyBillsCents={month.data?.summary?.expenses?.bySource?.recurring ?? 0}
              reserveGoalMonths={user?.budget?.reserveGoalMonths ?? 6}
              onTransfer={(account) => setMove({ type: "transfer", account: null, toId: account?.id ?? null })}
              onAdjust={(account) => setMove({ type: "adjust", account })}
              onEntries={(account) => setMove({ type: "entries", account })}
              onNew={() => {
                setNewType("EMERGENCY_RESERVE");
                setForm({ open: true, account: null });
              }}
            />
          )}

          {!manage && tab === "debts" && <DebtsTab accounts={accounts} onChanged={reload} />}

          {(manage || tab === "accounts") && (
          <>
          {/* Net worth */}
          {!manage && <section className="sheet px-5 py-6 sm:px-7">
            <p className="label">Patrimônio</p>
            <RollingMoney cents={netWorth} className={cn("display mt-1 block text-[34px] sm:text-[40px]", netWorth < 0 && "text-late")} />
            {partsTotal > 0 && (
              <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-rule" role="img" aria-label="Divisão do patrimônio">
                {parts.map((p) =>
                  p.cents > 0 ? (
                    <div key={p.key} className="h-full origin-left animate-[ink-fill_700ms_cubic-bezier(.2,.8,.2,1)_both]" style={{ width: `${(p.cents / partsTotal) * 100}%`, background: GROUP_COLOR[p.key] }} />
                  ) : null,
                )}
              </div>
            )}
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {["available", "reserve", "invested"].map((g) => (
                <div key={g}>
                  <p className="flex items-center gap-2 text-[13px] text-muted">
                    <span className="size-2 rounded-full" style={{ background: GROUP_COLOR[g] }} aria-hidden />
                    {GROUPS[g].label}
                  </p>
                  <RollingMoney cents={groupTotal[g]} className={cn("num mt-0.5 block text-[20px]", groupTotal[g] < 0 && "text-late")} />
                  {g === "reserve" && (
                    <ReserveGoal
                      reserveCents={groupTotal.reserve}
                      monthlyBillsCents={month.data?.summary?.expenses?.bySource?.recurring ?? 0}
                      goalMonths={user?.budget?.reserveGoalMonths ?? 6}
                    />
                  )}
                </div>
              ))}
            </div>
            <BenefitAccounts accounts={accounts.filter((a) => a.group === "benefit" && a.isActive)} />
          </section>}

          {/* Accounts by group */}
          <section className="sheet overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              {manage ? (
                <p className="label">Contas e caixinhas</p>
              ) : (
                <Link to="/configuracoes/contas" className="text-[13px] font-[540] text-accent hover:underline">
                  Gerenciar contas <span className="nudge-arrow">→</span>
                </Link>
              )}
              <label className="flex items-center gap-2.5 text-[13px] text-muted">
                Mostrar inativas
                <Switch checked={showInactive} onChange={setShowInactive} label="Mostrar contas inativas" />
              </label>
            </div>
            {GROUP_ORDER.map((g) => {
              const list = accounts.filter((a) => a.group === g);
              if (list.length === 0) return null;
              return (
                <div key={g}>
                  <GroupHead group={g} />
                  <ul className="divide-y divide-rule">
                    {list.map((account) => (
                      <AccountRow
                        key={account.id}
                        account={account}
                        manage={manage}
                        onEdit={() => setForm({ open: true, account })}
                        onPrimary={() => patch(account, { isPrimary: true }, `${account.name} agora é a principal.`)}
                        onToggle={() => patch(account, { isActive: !account.isActive }, account.isActive ? "Desativada." : "Reativada.")}
                        onDelete={() => setToDelete(account)}
                        onAdjust={() => setMove({ type: "adjust", account })}
                        onEntries={() => setMove({ type: "entries", account })}
                        onTransfer={() => setMove({ type: "transfer", account })}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>

          </>
          )}
        </>
      )}

      <TransferDialog open={move.type === "transfer"} accounts={accounts} fromId={move.account?.id} toId={move.toId} onClose={closeMove} onSaved={reload} />
      <AdjustDialog open={move.type === "adjust"} account={move.account} onClose={closeMove} onSaved={reload} />
      <EntriesDialog open={move.type === "entries"} account={move.account} onClose={closeMove} onChanged={reload} />
      <AccountFormDialog
        open={form.open}
        account={form.account}
        defaultType={newType}
        onClose={() => {
          setForm({ open: false, account: null });
          setNewType(null);
        }}
        onSaved={reload}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Excluir?"
        description={`"${toDelete?.name}" será excluída. Se já tiver movimentações, não dá para excluir — desative para manter o histórico.`}
      />
    </div>
  );
}
