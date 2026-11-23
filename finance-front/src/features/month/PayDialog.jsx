import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";

/**
 * Pay with details: actual amount (e.g. a bill that came different), date and
 * which account the money left. Most of the time the one-click check is enough.
 */
export function PayDialog({ open, onClose, onSaved, item, accounts, onAdvance }) {
  const toast = useToast();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const usable = (accounts ?? []).filter((a) => a.isActive);

  useEffect(() => {
    if (!open || !item) return;
    setAmount(item.amountCents);
    // Marking late (e.g. salary of the 7th marked on the 13th): suggest the due day.
    setDate(item.dueDate && item.dueDate < today() ? item.dueDate : today());
    setAccountId(usable.find((a) => a.isPrimary)?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  if (!item) return null;
  const income = item.kind !== "EXPENSE";
  // A card invoice: the amount typed here is its total. A part paid ahead is an "adiantamento".
  const invoice = item.source === "CARD_INVOICE";
  const advanced = invoice ? (item.advancedCents ?? 0) : 0;

  async function submit() {
    setSaving(true);
    try {
      await api(`/month-items/${item.id}/pay`, {
        method: "POST",
        body: { amountCents: amount, paidAt: date, accountId: accountId === "" ? null : accountId },
      });
      toast.success(income ? "Marcado como recebido." : "Marcado como pago.");
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={income ? `Receber “${item.name}”` : `Pagar “${item.name}”`}
      description={advanced > 0 ? `Fatura: ${formatBRL(item.amountCents)} · já adiantado ${formatBRL(advanced)}` : `Previsto: ${formatBRL(item.amountCents)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} loading={saving}>
            {income ? "Confirmar recebimento" : "Confirmar pagamento"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field
          label={income ? "Valor recebido" : invoice ? "Total da fatura" : "Valor pago"}
          hint={
            invoice
              ? advanced > 0
                ? `Sai agora ${formatBRL(Math.max(0, amount - advanced))}: o total menos o que já foi adiantado.`
                : "É o total da fatura. Pagou só uma parte? Use “Adiantar parte da fatura”."
              : undefined
          }
        >
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} />}
        </Field>
        {onAdvance && !income && (invoice || item.source === "RECURRING" || item.source === "ONE_OFF") && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onAdvance(item);
            }}
            className="-mt-3 self-start text-[13px] font-[540] text-accent hover:underline"
          >
            {invoice ? "Adiantar só uma parte →" : "Pagar só uma parte agora →"}
          </button>
        )}
        <Field label={income ? "Recebido em" : "Pago em"}>{(a11y) => <Input {...a11y} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label={income ? "Entrou em" : "Saiu de"} hint="“Não registrar saldo” marca como pago sem mexer em nenhuma conta.">
          {(a11y) => (
            <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {usable.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.isPrimary ? " (principal)" : ""}
                </option>
              ))}
              <option value="">Não registrar saldo</option>
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}
