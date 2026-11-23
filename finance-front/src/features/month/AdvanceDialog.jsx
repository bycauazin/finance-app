import { Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { formatDate, today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { monthShort } from "@/lib/months";

/**
 * Pays part of a line: a card invoice ahead of time ("adiantar a fatura") or a
 * bill in parts ("paguei 45 dos 90 da professora"). The money leaves the
 * account now, the line keeps its total and, when it is paid, only what is
 * left leaves. Lists the parts already paid, each one undoable while it is open.
 */
export function AdvanceDialog({ open, onClose, onSaved, item, accounts }) {
  const toast = useToast();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [undoing, setUndoing] = useState(null);
  const [errors, setErrors] = useState({});
  const [current, setCurrent] = useState(item);
  const usable = (accounts ?? []).filter((a) => a.isActive);
  const name = (id) => usable.find((a) => a.id === id)?.name ?? (accounts ?? []).find((a) => a.id === id)?.name ?? "conta";

  useEffect(() => {
    if (!open || !item) return;
    setCurrent(item);
    setAmount(0);
    setDate(today());
    setAccountId(usable.find((a) => a.isPrimary)?.id ?? usable[0]?.id ?? "");
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  if (!current) return null;
  const advanced = current.advancedCents ?? 0;
  const left = Math.max(0, current.amountCents - advanced);
  const paid = current.status === "PAID";
  const invoice = current.source === "CARD_INVOICE";
  const what = invoice ? "fatura" : "conta";

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const res = await api(`/month-items/${current.id}/advances`, { method: "POST", body: { amountCents: amount, accountId, date } });
      setCurrent(res.data);
      setAmount(0);
      toast.success(invoice ? `${formatBRL(amount)} adiantados na fatura de ${monthShort(current.month)}.` : `${formatBRL(amount)} pagos de ${current.name}. Falta ${formatBRL(Math.max(0, left - amount))}.`);
      onSaved();
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function undo(advance) {
    setUndoing(advance.id);
    try {
      const res = await api(`/month-items/${current.id}/advances/${advance.id}`, { method: "DELETE" });
      setCurrent(res.data);
      toast.success(`${invoice ? "Adiantamento desfeito" : "Parte desfeita"}: ${formatBRL(advance.amountCents)} voltaram para ${name(advance.accountId)}.`);
      onSaved();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUndoing(null);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={invoice ? `Adiantar fatura ${current.name}` : `Pagar parte de ${current.name}`}
      description={
        invoice
          ? `Fatura de ${monthShort(current.month)}: ${formatBRL(current.amountCents)}. O dinheiro sai da conta agora; a fatura continua com o total e, ao pagar, sai só o que falta.`
          : `${current.name} de ${monthShort(current.month)}: ${formatBRL(current.amountCents)}. O que você pagar agora sai da conta e abate do valor; o resto fica a pagar até você quitar.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Fechar
          </Button>
          {!paid && (
            <Button type="submit" form="advance-form" loading={saving} disabled={amount <= 0 || !accountId || left <= 0}>
              {invoice ? "Adiantar" : "Pagar parte"}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[12px] border border-rule bg-rule text-[13px]">
          {[
            [invoice ? "Fatura" : "Total", current.amountCents, "text-ink"],
            [invoice ? "Adiantado" : "Já pago", advanced, "text-paid"],
            ["Falta", left, "text-ink"],
          ].map(([label, cents, tone]) => (
            <div key={label} className="bg-paper px-3 py-2.5">
              <p className="text-muted">{label}</p>
              <p className={`num text-[15px] font-[620] ${tone}`}>{formatBRL(cents)}</p>
            </div>
          ))}
        </div>

        {current.advances?.length > 0 && (
          <ul className="-my-1 divide-y divide-rule">
            {current.advances.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1 text-[13.5px]">
                  <span className="num font-[560]">{formatBRL(a.amountCents)}</span>
                  <span className="text-muted">
                    {" "}
                    · {formatDate(a.date).slice(0, 5)} · de {name(a.accountId)}
                  </span>
                </div>
                {!paid && (
                  <Button variant="ghost" size="sm" onClick={() => undo(a)} loading={undoing === a.id}>
                    {undoing !== a.id && <Undo2 className="size-4" aria-hidden />} Desfazer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {paid ? (
          <p className="text-[13px] text-muted">Esta {what} já está paga. Para desfazer uma parte, desfaça o pagamento antes.</p>
        ) : left <= 0 ? (
          <p className="text-[13px] text-muted">{invoice ? "Já foi adiantado o total desta fatura." : "Já foi pago o total. Marque como paga para fechar."}</p>
        ) : (
          <form id="advance-form" onSubmit={submit} className="flex flex-col gap-5">
            <Field label={invoice ? "Quanto adiantou" : "Quanto pagou agora"} error={errors.amountCents} hint={`Falta ${formatBRL(left)} nesta ${what}.`}>
              {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} autoFocus />}
            </Field>
            <Field label="Saiu de" error={errors.accountId}>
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
            <Field label="Data" error={errors.date}>
              {(a11y) => <Input {...a11y} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}
            </Field>
          </form>
        )}
      </div>
    </Dialog>
  );
}
