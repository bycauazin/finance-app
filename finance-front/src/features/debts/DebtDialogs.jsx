import { useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";

/**
 * Register or edit money owed to a person. The deadline is optional:
 * without it, it is "pagar quando der". Mounted with a key per debt, so its
 * state starts from the debt being edited.
 */
export function DebtFormDialog({ open, onClose, onSaved, debt }) {
  const toast = useToast();
  const editing = Boolean(debt);
  const [person, setPerson] = useState(debt?.person ?? "");
  const [description, setDescription] = useState(debt?.description ?? "");
  const [amount, setAmount] = useState(debt?.amountCents ?? 0);
  const [paidOutside, setPaidOutside] = useState(debt?.paidOutsideCents ?? 0);
  const [hasDue, setHasDue] = useState(Boolean(debt?.dueDate));
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? "");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const fieldErrors = {};
    if (!person.trim()) fieldErrors.person = "Para quem você deve? Ex.: Pai";
    if (amount <= 0) fieldErrors.amountCents = "Informe o valor.";
    if (paidOutside > amount && amount > 0) fieldErrors.paidOutsideCents = "Não pode ser maior que o valor total.";
    if (hasDue && !dueDate) fieldErrors.dueDate = "Escolha a data.";
    if (Object.keys(fieldErrors).length) return setErrors(fieldErrors);

    const body = {
      person: person.trim(),
      description: description.trim() || null,
      amountCents: amount,
      paidOutsideCents: paidOutside,
      dueDate: hasDue ? dueDate : null,
    };
    setSaving(true);
    try {
      if (editing) await api(`/debts/${debt.id}`, { method: "PATCH", body });
      else await api("/debts", { method: "POST", body });
      toast.success(editing ? "Dívida atualizada." : `Anotado: você deve ${formatBRL(amount - paidOutside)} para ${body.person}.`);
      onSaved();
      onClose();
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={editing ? "Editar dívida" : "Nova dívida"}
      description="Dinheiro que você deve para alguém. A data é opcional."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="debt-form" loading={saving}>
            {editing ? "Salvar" : "Anotar dívida"}
          </Button>
        </>
      }
    >
      <form id="debt-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Para quem" error={errors.person}>
          {(a11y) => <Input {...a11y} value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Ex.: Pai, Irmã, João" maxLength={60} autoFocus />}
        </Field>
        <Field label="Motivo" optional error={errors.description}>
          {(a11y) => <Input {...a11y} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Splitwise da viagem" maxLength={60} />}
        </Field>
        <Field label="Valor total" error={errors.amountCents}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} />}
        </Field>
        <Field label="Já paguei" optional error={errors.paidOutsideCents} hint="O que você já pagou antes. Não mexe no seu saldo.">
          {(a11y) => <MoneyInput {...a11y} value={paidOutside} onChange={setPaidOutside} />}
        </Field>
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-[13.5px] font-[560]">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={hasDue} onChange={(e) => setHasDue(e.target.checked)} />
            Tem data para pagar
          </label>
          {hasDue ? (
            <Field label="Pagar até" error={errors.dueDate}>
              {(a11y) => <Input {...a11y} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}
            </Field>
          ) : (
            <p className="text-[12.5px] text-muted">Sem data: fica como “pagar quando der”.</p>
          )}
        </div>
        {amount > 0 && paidOutside <= amount && (
          <p className="rounded-[10px] bg-sunk px-3.5 py-2.5 text-[13px] text-muted">
            {paidOutside === amount ? (
              "Já está quitada: fica só como registro."
            ) : (
              <>
                Falta pagar <strong className="num text-ink">{formatBRL(amount - paidOutside, { reveal: true })}</strong>
                {person.trim() ? ` para ${person.trim()}` : ""}.
              </>
            )}
          </p>
        )}
      </form>
    </Dialog>
  );
}

/** Pays part or all of a debt: it leaves the account as an expense of that day's month. */
export function DebtPayDialog({ open, onClose, onSaved, debt, accounts }) {
  const toast = useToast();
  const usable = (accounts ?? []).filter((a) => a.isActive && a.group !== "benefit");
  const [amount, setAmount] = useState(debt?.remainingCents ?? 0);
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(usable.find((a) => a.isPrimary)?.id ?? usable[0]?.id ?? "");
  const [when, setWhen] = useState("now"); // "now" = leaves the account | "before" = already paid, balance untouched
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  if (!debt) return null;

  async function submit(e) {
    e.preventDefault();
    if (amount <= 0) return setErrors({ amountCents: "Informe o valor." });
    if (amount > debt.remainingCents) return setErrors({ amountCents: `Falta ${formatBRL(debt.remainingCents)}.` });
    setSaving(true);
    try {
      const res =
        when === "before"
          ? await api(`/debts/${debt.id}`, { method: "PATCH", body: { paidOutsideCents: debt.paidOutsideCents + amount } })
          : await api(`/debts/${debt.id}/payments`, { method: "POST", body: { amountCents: amount, date, accountId: accountId || null } });
      toast.success(res.data.isSettled ? `Dívida com ${debt.person} quitada.` : `${formatBRL(amount)} para ${debt.person}. Falta ${formatBRL(res.data.remainingCents)}.`);
      onSaved();
      onClose();
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={`Pagar ${debt.person}`}
      description={`Falta ${formatBRL(debt.remainingCents)}. Pode ser só uma parte.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="debt-pay-form" loading={saving}>
            Registrar pagamento
          </Button>
        </>
      }
    >
      <form id="debt-pay-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Quando pagou" className="grid grid-cols-2 gap-1 rounded-[10px] bg-sunk p-1">
          {[
            ["now", "Saiu da conta agora"],
            ["before", "Já tinha pago antes"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={when === value}
              onClick={() => setWhen(value)}
              className={cn("rounded-[7px] px-2 py-2 text-[13px] transition-colors", when === value ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
        <Field label="Valor" error={errors.amountCents}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} autoFocus />}
        </Field>
        {when === "now" && (
          <Field label="Data" error={errors.date}>
            {(a11y) => <Input {...a11y} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
        )}
        {when === "now" && usable.length > 1 && (
          <Field label="Saiu de">
            {(a11y) => (
              <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {usable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.isPrimary ? " (principal)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <p className="rounded-[10px] bg-sunk px-3.5 py-2.5 text-[13px] text-muted">
          {when === "now" ? (
            <>
              <strong className="text-ink">Sai do seu saldo</strong> e aparece no mês como “Pago a {debt.person}”.
            </>
          ) : (
            <>
              Só diminui a dívida. <strong className="text-ink">Não mexe no seu saldo</strong> nem no mês.
            </>
          )}
        </p>
      </form>
    </Dialog>
  );
}
