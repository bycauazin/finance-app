import { Briefcase, CalendarX, MoreHorizontal, Pencil, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/Layout";
import { Menu } from "@/components/ui/Menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { RollingMoney } from "@/features/month/SheetBits";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { ItemChip } from "@/components/ui/ItemIcon";
import { digitsToCents, formatBRL, formatCentsInput } from "@/lib/money";
import { currentMonth, monthLabel, monthShort, shiftMonth } from "@/lib/months";
import { useApi } from "@/lib/use-api";
import { RecurringFormDialog } from "./RecurringFormDialog";

function period(rule) {
  if (!rule.endMonth) return `desde ${monthShort(rule.startMonth)}`;
  if (rule.endMonth < rule.startMonth) return "encerrada";
  return `${monthShort(rule.startMonth)} → ${monthShort(rule.endMonth)}`;
}

/** Ask from which month a fixed bill stops. */
function EndDialog({ rule, onClose, onDone }) {
  const toast = useToast();
  const [from, setFrom] = useState(currentMonth());
  const [saving, setSaving] = useState(false);
  if (!rule) return null;

  async function submit() {
    setSaving(true);
    try {
      const res = await api(`/recurring/${rule.id}/end`, { method: "POST", body: { fromMonth: from } });
      toast.success(res.meta?.deleted ? "Conta fixa excluída." : `Encerrada: último mês ${monthLabel(shiftMonth(from, -1)).toLowerCase()}.`);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Encerrar ${rule.name}`}
      description="Os meses já pagos continuam no histórico."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={submit} loading={saving}>
            Encerrar
          </Button>
        </>
      }
    >
      <Field
        label="Deixa de aparecer a partir de"
        hint={from <= rule.startMonth ? "É o primeiro mês: a conta fixa some por completo (se nunca foi paga)." : `Último mês com ela: ${monthLabel(shiftMonth(from, -1)).toLowerCase()}.`}
      >
        {(a11y) => <Input {...a11y} type="month" value={from} min={rule.startMonth} onChange={(e) => setFrom(e.target.value)} />}
      </Field>
    </Dialog>
  );
}

/** Row with inline amount editing — applies from this month on. */
function RuleRow({ rule, index, onSaved, onEdit, onEnd, cardName }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(rule.amountCents);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);
  const now = currentMonth();
  const fromMonth = rule.startMonth > now ? rule.startMonth : now;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commit() {
    setEditing(false);
    if (draft === rule.amountCents || draft <= 0) {
      setDraft(rule.amountCents);
      return;
    }
    setConfirming(true);
  }

  async function save() {
    setSaving(true);
    try {
      await api(`/recurring/${rule.id}`, { method: "PATCH", body: { fromMonth, amountCents: draft } });
      toast.success(`${rule.name}: ${formatBRL(draft)} de ${monthShort(fromMonth)} em diante.`);
      setConfirming(false);
      onSaved();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="group/row">
      <div
        className={cn(
          "grid items-center gap-x-3 px-3 py-3 sm:px-4",
          "grid-cols-[1fr_auto_28px] md:grid-cols-[28px_1fr_90px_120px_150px_32px]",
          "bg-[linear-gradient(var(--highlight-soft),var(--highlight-soft))] bg-[length:0%_100%] bg-no-repeat transition-[background-size] duration-500 ease-out-soft hover:bg-[length:100%_100%]",
          !rule.isActive && "opacity-55",
        )}
      >
        <span className="hidden text-right text-[11.5px] text-faint tabular-nums md:block">{index}</span>
        <div className="flex min-w-0 items-center gap-2.5">
          <ItemChip name={rule.icon} color={rule.color} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[15px]">{rule.name}</p>
            {cardName && <p className="truncate text-[12px] text-accent">na fatura do {cardName}</p>}
            <p className="truncate text-[12px] text-faint md:hidden">
              {rule.dayOfMonth ? `dia ${rule.dayOfMonth} · ` : ""}
              {period(rule)}
            </p>
          </div>
        </div>
        <span className="hidden text-[13px] text-muted tabular-nums md:block">{rule.dayOfMonth ? `dia ${String(rule.dayOfMonth).padStart(2, "0")}` : "—"}</span>
        <span className="hidden text-[12px] text-faint md:block">{period(rule)}</span>
        <div className="text-right">
          {editing ? (
            <input
              ref={inputRef}
              inputMode="numeric"
              aria-label={`Valor de ${rule.name}`}
              value={formatCentsInput(draft)}
              onChange={(e) => setDraft(digitsToCents(e.target.value))}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  setDraft(rule.amountCents);
                  setEditing(false);
                }
              }}
              className="num w-[130px] rounded-[4px] border-2 border-accent bg-paper-2 px-2 py-1 text-right text-[15px] outline-none"
            />
          ) : (
            <button
              type="button"
              disabled={!rule.isActive}
              onClick={() => {
                setDraft(rule.amountCents);
                setEditing(true);
              }}
              title="Clique para editar o valor"
              className={cn("num rounded-[4px] px-2 py-1 text-[15px] transition-colors", rule.isActive && "cursor-text hover:bg-paper-2 hover:ring-1 hover:ring-rule-strong", rule.kind === "SALARY" && "text-paid")}
            >
              {formatBRL(confirming || saving ? draft : rule.amountCents)}
            </button>
          )}
        </div>
        {rule.isActive ? (
          <Menu
            items={[
              { label: "Editar tudo (nome, dia, ícone…)", icon: Pencil, onSelect: onEdit },
              { label: "Encerrar", icon: CalendarX, onSelect: onEnd, danger: true },
            ]}
            trigger={(props) => (
              <button type="button" onClick={props.toggle} aria-expanded={props["aria-expanded"]} aria-haspopup="menu" aria-label={`Ações para ${rule.name}`} className="grid size-8 place-items-center rounded-full text-faint opacity-70 hover:bg-paper-2 hover:text-ink group-hover/row:opacity-100">
                <MoreHorizontal className="size-4" />
              </button>
            )}
          />
        ) : (
          <span />
        )}
      </div>
      {confirming && (
        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule bg-highlight-soft px-4 py-2.5 text-[13px] animate-[fade-up_200ms_ease-out] md:pl-[56px]">
          <span className="text-ink-2">
            {rule.name} passa a ser <strong className="num">{formatBRL(draft)}</strong> a partir de {monthLabel(fromMonth).toLowerCase()}. Os meses anteriores não mudam.
          </span>
          <button type="button" disabled={saving} onClick={save} className="rounded-full bg-ink px-3 py-1 font-[560] text-paper hover:bg-accent hover:text-accent-ink">
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              setDraft(rule.amountCents);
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

export function RecurringPage() {
  const [showEnded, setShowEnded] = useState(false);
  const { data: rules, error, loading, reload } = useApi("/recurring", { status: showEnded ? "all" : "active" });
  const cards = useApi("/cards", { includeInactive: true });
  const cardName = (id) => (id ? cards.data?.find((c) => c.id === id)?.name : undefined);
  const [form, setForm] = useState({ open: false, kind: "EXPENSE", rule: null });
  const [ending, setEnding] = useState(null);

  const now = currentMonth();
  const activeNow = (rules ?? []).filter((r) => r.isActive && r.startMonth <= now);
  const monthlyBills = activeNow.filter((r) => r.kind === "EXPENSE").reduce((t, r) => t + r.amountCents, 0);
  const monthlySalary = activeNow.filter((r) => r.kind === "SALARY").reduce((t, r) => t + r.amountCents, 0);
  const salaries = (rules ?? []).filter((r) => r.kind === "SALARY");
  const bills = (rules ?? []).filter((r) => r.kind === "EXPENSE");
  const edit = (rule) => setForm({ open: true, kind: rule.kind, rule, fromMonth: rule.startMonth > now ? rule.startMonth : now });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Contas fixas"
        title="Todo mês, sozinhas"
        description="Cadastre uma vez e elas aparecem em todos os meses. Clique num valor para mudar a partir deste mês — os meses passados ficam como estavam."
        actions={
          <Button size="lg" onClick={() => setForm({ open: true, kind: "EXPENSE", rule: null })}>
            <Plus className="size-4" aria-hidden /> Nova conta fixa
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !rules ? (
        <Skeleton className="h-80" />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Nada por aqui ainda"
          description="Comece pelo salário e depois pelas contas de todo mês: internet, faculdade, psicólogo…"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setForm({ open: true, kind: "SALARY", rule: null })}>
                <Briefcase className="size-4" aria-hidden /> Cadastrar salário
              </Button>
              <Button variant="secondary" onClick={() => setForm({ open: true, kind: "EXPENSE", rule: null })}>
                <Plus className="size-4" aria-hidden /> Nova conta fixa
              </Button>
            </div>
          }
        />
      ) : (
        <section className="sheet overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="label">{activeNow.length} ativas em {monthShort(now)}</p>
            <label className="flex items-center gap-2.5 text-[13px] text-muted">
              Mostrar encerradas
              <Switch checked={showEnded} onChange={setShowEnded} label="Mostrar contas fixas encerradas" />
            </label>
          </div>

          <div className="hidden grid-cols-[28px_1fr_90px_120px_150px_32px] gap-x-3 border-t border-rule px-4 py-2 md:grid">
            <span className="label text-right">#</span>
            <span className="label">conta</span>
            <span className="label">venc.</span>
            <span className="label">período</span>
            <span className="label pr-2 text-right">valor/mês</span>
            <span />
          </div>

          <div className="section-head px-4 py-1.5 md:pl-[52px]">
            <span className="label text-muted">Salário</span>
          </div>
          {salaries.length === 0 ? (
            <button type="button" onClick={() => setForm({ open: true, kind: "SALARY", rule: null })} className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-faint hover:bg-highlight-soft hover:text-ink md:pl-[52px]">
              <Plus className="size-3.5" aria-hidden /> cadastrar salário
            </button>
          ) : (
            <ul className="divide-y divide-rule">
              {salaries.map((r, i) => (
                <RuleRow key={r.id} rule={r} index={i + 1} onSaved={reload} onEdit={() => edit(r)} onEnd={() => setEnding(r)} />
              ))}
            </ul>
          )}

          <div className="section-head px-4 py-1.5 md:pl-[52px]">
            <span className="label text-muted">Contas</span>
          </div>
          <ul className="divide-y divide-rule stagger">
            {bills.map((r, i) => (
              <RuleRow key={r.id} rule={r} index={salaries.length + i + 1} onSaved={reload} onEdit={() => edit(r)} onEnd={() => setEnding(r)} cardName={cardName(r.cardId)} />
            ))}
          </ul>
          <button type="button" onClick={() => setForm({ open: true, kind: "EXPENSE", rule: null })} className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-faint hover:bg-highlight-soft hover:text-ink md:pl-[52px]">
            <Plus className="size-3.5" aria-hidden /> nova conta fixa
          </button>

          <div className="border-t border-rule-strong bg-sunk/40 px-4 py-3 md:pl-[52px] md:pr-[60px]">
            <div className="flex items-baseline justify-between gap-4 py-1">
              <span className="text-[14px] text-muted">Contas fixas por mês</span>
              <RollingMoney cents={monthlyBills} className="num text-[15px]" />
            </div>
            <div className="flex items-baseline justify-between gap-4 py-1">
              <span className="text-[14px] text-muted">Salário</span>
              <RollingMoney cents={monthlySalary} className="num text-[15px] text-paid" />
            </div>
            <div className="flex items-baseline justify-between gap-4 py-1">
              <span className="text-[14px] font-[620]">{monthlySalary - monthlyBills < 0 ? "Falta" : "Sobra"} antes de faturas e extras</span>
              <RollingMoney cents={monthlySalary - monthlyBills} className={cn("num double-rule text-[17px] font-[600]", monthlySalary - monthlyBills < 0 ? "text-late" : "text-paid")} />
            </div>
          </div>
        </section>
      )}

      <RecurringFormDialog open={form.open} kind={form.kind} rule={form.rule} fromMonth={form.fromMonth} onClose={() => setForm((f) => ({ ...f, open: false }))} onSaved={reload} />
      <EndDialog rule={ending} onClose={() => setEnding(null)} onDone={reload} />
    </div>
  );
}
