import { ArrowRight, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate, today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";

function useFieldErrors() {
  const [errors, setErrors] = useState({});
  const toast = useToast();
  const handle = (error) => {
    if (error.fields && Object.keys(error.fields).length) setErrors(error.fields);
    else toast.error(error.message);
  };
  return [errors, setErrors, handle];
}

/** Moves money between two accounts (e.g. Nubank → emergency reserve). Not a bill nor income. */
export function TransferDialog({ open, onClose, onSaved, accounts, fromId, toId }) {
  const toast = useToast();
  const usable = (accounts ?? []).filter((a) => a.isActive);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [errors, setErrors, handle] = useFieldErrors();

  useEffect(() => {
    if (!open) return;
    const first = fromId ?? usable.find((a) => a.isPrimary && a.id !== toId)?.id ?? usable.find((a) => a.id !== toId)?.id ?? "";
    setFrom(first);
    setTo(toId ?? usable.find((a) => a.id !== first && a.group !== "available")?.id ?? usable.find((a) => a.id !== first)?.id ?? "");
    setAmount(0);
    setDate(today());
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fromId]);

  const source = usable.find((a) => a.id === from);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/accounts/transfer", { method: "POST", body: { fromAccountId: from, toAccountId: to, amountCents: amount, date } });
      toast.success(`${formatBRL(amount)} transferidos.`);
      onSaved();
      onClose();
    } catch (error) {
      handle(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="Transferir"
      description="Guardar na reserva, investir, resgatar… Não conta como gasto nem como entrada."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="transfer-form" loading={saving} disabled={!from || !to || amount <= 0}>
            Transferir
          </Button>
        </>
      }
    >
      <form id="transfer-form" onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <Field label="De" error={errors.fromAccountId}>
            {(a11y) => (
              <Select {...a11y} value={from} onChange={(e) => setFrom(e.target.value)}>
                {usable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <ArrowRight className="mb-3 size-4 text-faint" aria-hidden />
          <Field label="Para" error={errors.toAccountId}>
            {(a11y) => (
              <Select {...a11y} value={to} onChange={(e) => setTo(e.target.value)}>
                {usable
                  .filter((a) => a.id !== from)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Valor" error={errors.amountCents} hint={source ? `Saldo em ${source.name}: ${formatBRL(source.currentBalanceCents)}` : undefined}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} autoFocus />}
        </Field>
        <Field label="Data" error={errors.date}>
          {(a11y) => <Input {...a11y} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}

/** "The real balance is X": the app records the difference as an adjustment. */
export function AdjustDialog({ open, onClose, onSaved, account }) {
  const toast = useToast();
  const [balance, setBalance] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors, handle] = useFieldErrors();

  useEffect(() => {
    if (!open || !account) return;
    setBalance(account.currentBalanceCents);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, account]);

  if (!account) return null;
  const diff = balance - account.currentBalanceCents;

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/accounts/${account.id}/adjust`, { method: "POST", body: { balanceCents: balance } });
      toast.success(`Saldo de ${account.name} ajustado para ${formatBRL(balance)}.`);
      onSaved();
      onClose();
    } catch (error) {
      handle(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={`Ajustar saldo · ${account.name}`}
      description="Abra o app do banco e digite o saldo de hoje. A diferença fica registrada no histórico."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="adjust-form" loading={saving} disabled={diff === 0}>
            Ajustar
          </Button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Saldo real hoje" error={errors.balanceCents ?? errors.date}>
          {(a11y) => <MoneyInput {...a11y} value={balance} onChange={setBalance} allowNegative autoFocus />}
        </Field>
        <div className="rounded-[10px] bg-sunk px-4 py-3 text-[13px]">
          <p className="flex justify-between text-muted">
            No app <span className="num text-ink">{formatBRL(account.currentBalanceCents)}</span>
          </p>
          <p className="flex justify-between text-muted">
            Diferença <span className={cn("num", diff > 0 ? "text-paid" : diff < 0 ? "text-late" : "text-ink")}>{formatBRL(diff, { signed: true })}</span>
          </p>
        </div>
      </form>
    </Dialog>
  );
}

/** Benefit credit (Caju…): the amount that came in, typed by hand. */
export function BenefitCreditDialog({ open, onClose, onSaved, account }) {
  const toast = useToast();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [errors, setErrors, handle] = useFieldErrors();

  useEffect(() => {
    if (!open) return;
    setAmount(0);
    setDate(today());
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!account) return null;

  async function submit(e) {
    e.preventDefault();
    if (amount <= 0) return setErrors({ amountCents: "Informe o valor que caiu." });
    setSaving(true);
    try {
      await api(`/accounts/${account.id}/benefit-credit`, { method: "POST", body: { amountCents: amount, date } });
      toast.success(`${account.name}: ${formatBRL(amount)} lançado.`);
      onSaved();
      onClose();
    } catch (error) {
      handle(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={`Crédito · ${account.name}`}
      description="O valor que caiu no benefício. Fica fora do salário e do patrimônio."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="benefit-form" loading={saving}>
            Lançar crédito
          </Button>
        </>
      }
    >
      <form id="benefit-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Valor" error={errors.amountCents}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} autoFocus />}
        </Field>
        <Field label="Data" error={errors.date}>
          {(a11y) => <Input {...a11y} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}

const KIND_LABEL = { MONTH_ITEM: "pagamento do mês", TRANSFER: "transferência", ADJUSTMENT: "ajuste de saldo", BENEFIT_CREDIT: "crédito do benefício" };

/** Latest movements of an account, with undo for transfers/adjustments/credits. */
export function EntriesDialog({ open, onClose, onChanged, account }) {
  const toast = useToast();
  const { data, loading, reload } = useApi(open && account ? `/accounts/${account.id}/entries` : null, { limit: 100 });
  const [removing, setRemoving] = useState(null);

  async function remove(entry) {
    setRemoving(entry.id);
    try {
      await api(`/account-entries/${entry.id}`, { method: "DELETE" });
      toast.success(entry.kind === "TRANSFER" ? "Transferência desfeita (nas duas contas)." : "Movimentação removida.");
      reload();
      onChanged();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRemoving(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={account ? `Movimentações · ${account.name}` : "Movimentações"} description="Pagamentos marcados no mês, transferências, ajustes e créditos.">
      {loading && !data ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : !data?.length ? (
        <p className="py-6 text-center text-[13px] text-muted">Nenhuma movimentação ainda.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-rule">
          {data.map((e) => (
            <li key={e.id} className="group/row flex items-center gap-3 px-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px]">{e.counterpart ? `${e.amountCents < 0 ? "Para" : "De"} ${e.counterpart.name}` : e.description}</p>
                <p className="text-[12px] text-faint">
                  {formatDate(e.date)} · {KIND_LABEL[e.kind]}
                </p>
              </div>
              <span className={cn("num text-[14px]", e.amountCents > 0 ? "text-paid" : "text-ink")}>{formatBRL(e.amountCents, { signed: true })}</span>
              {e.canRemove ? (
                <Button variant="danger-ghost" size="icon-sm" onClick={() => remove(e)} loading={removing === e.id} aria-label="Desfazer movimentação" title="Desfazer">
                  {removing !== e.id && <Trash2 className="size-4" />}
                </Button>
              ) : (
                <span className="size-8" aria-hidden />
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
