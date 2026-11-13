import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { formatDate, today } from "@/lib/dates";

/**
 * Fixes the day something was paid/received (e.g. the salary arrived on the
 * 7th but was only marked on the 13th). Moves the account movement too.
 * Mounted with key={item.id}, so its state starts from the item.
 */
export function PaidDateDialog({ open, onClose, onSaved, item }) {
  const toast = useToast();
  const [date, setDate] = useState(item?.paidAt ?? today());
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const income = item && item.kind !== "EXPENSE";

  if (!item) return null;

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/month-items/${item.id}`, { method: "PATCH", body: { paidAt: date } });
      toast.success(`${item.name}: ${income ? "recebido" : "pago"} em ${formatDate(date)}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(err.fields?.paidAt ?? null);
      if (!err.fields?.paidAt) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={income ? "Quando você recebeu?" : "Quando você pagou?"}
      description={`${item.name}. Marcado como ${income ? "recebido" : "pago"} em ${formatDate(item.paidAt)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="paid-date-form" loading={saving}>
            Salvar data
          </Button>
        </>
      }
    >
      <form id="paid-date-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Data" error={error}>
          {(a11y) => <Input {...a11y} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} autoFocus />}
        </Field>
      </form>
    </Dialog>
  );
}
