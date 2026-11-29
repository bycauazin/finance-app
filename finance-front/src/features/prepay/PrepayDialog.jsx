import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { monthShort } from "@/lib/months";

const pctOf = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/**
 * Pays the last installments ahead of time, like the bank apps: pick how many
 * (from the last one back), then type what you paid OR the discount you got.
 *
 * @param {{
 *   open: boolean, onClose: () => void, onSaved: (data: object) => void,
 *   title: string, path: string, count: number,
 *   candidates: { number: number, month: string, amountCents: number }[],
 *   note: React.ReactNode,
 *   accounts?: object[], // loans only: date + account the money left from
 *   verb?: string // button word: "Adiantar" (cards) or "Quitar" (loans)
 * }} props
 */
export function PrepayDialog({ open, onClose, onSaved, title, path, count, candidates, note, accounts, verb = "Adiantar" }) {
  const toast = useToast();
  const usable = (accounts ?? []).filter((a) => a.isActive && a.group !== "benefit");
  const [selected, setSelected] = useState(1);
  const [mode, setMode] = useState("paid"); // "paid" = what I paid | "discount" = the discount I got
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected(1);
    setMode("paid");
    setAmount(0);
    setDate(today());
    setAccountId(usable.find((a) => a.isPrimary)?.id ?? usable[0]?.id ?? "");
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Newest first: the last installment is the first you pick.
  const fromLast = [...candidates].reverse();
  const chosen = fromLast.slice(0, selected);
  const originalCents = chosen.reduce((t, i) => t + i.amountCents, 0);
  const paidCents = mode === "paid" ? amount : originalCents - amount;
  const discountCents = originalCents - paidCents;

  async function submit(e) {
    e.preventDefault();
    if (amount <= 0 && mode === "paid") return setErrors({ amount: "Informe quanto você pagou." });
    if (paidCents <= 0) return setErrors({ amount: "O desconto precisa ser menor que o valor das parcelas." });
    if (paidCents > originalCents) return setErrors({ amount: `As parcelas somam ${formatBRL(originalCents)}.` });
    setSaving(true);
    try {
      const body = { count: selected, paidCents };
      if (accounts) Object.assign(body, { date, accountId: accountId || null });
      const res = await api(path, { method: "POST", body });
      const done = verb === "Quitar" ? "quitadas" : "adiantadas";
      toast.success(discountCents > 0 ? `Parcelas ${done} com ${formatBRL(discountCents)} de desconto.` : `Parcelas ${done}.`);
      onSaved(res.data);
      onClose();
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length) setErrors({ amount: error.fields.paidCents ?? error.fields.count, date: error.fields.date });
      else toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description="Escolha quantas parcelas, começando pela última, como no app do banco."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="prepay-form" loading={saving} disabled={!candidates.length}>
            {verb} {selected} {selected === 1 ? "parcela" : "parcelas"}
          </Button>
        </>
      }
    >
      <form id="prepay-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div>
          <p className="mb-1.5 text-[13px] font-[560]">Parcelas</p>
          <ul className="max-h-[220px] divide-y divide-rule overflow-y-auto rounded-sm border border-rule">
            {fromLast.map((i, index) => {
              const on = index < selected;
              return (
                <li key={i.number}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setSelected(on && index === selected - 1 ? Math.max(1, index) : index + 1)}
                    className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors", on ? "bg-accent-soft" : "hover:bg-sunk")}
                  >
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-sm border", on ? "border-accent bg-accent text-accent-ink" : "border-rule-strong")} aria-hidden>
                      {on && <Check className="size-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1 text-[14px]">
                      {i.number}/{count} <span className="text-muted">· {monthShort(i.month)}</span>
                    </span>
                    <span className="num text-[14px]">{formatBRL(i.amountCents)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1.5 flex justify-between text-[12.5px] text-muted">
            <span>
              {selected} {selected === 1 ? "parcela" : "parcelas"} selecionada{selected === 1 ? "" : "s"}
            </span>
            <span>
              valor normal <span className="num font-[600] text-ink">{formatBRL(originalCents)}</span>
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-[560]">Você sabe</span>
          <div role="radiogroup" aria-label="Tipo de valor" className="grid grid-cols-2 gap-1 rounded-sm bg-sunk p-1">
            {[
              ["paid", "Quanto paguei"],
              ["discount", "O desconto"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => {
                  setMode(value);
                  setAmount(0);
                  setErrors({});
                }}
                className={cn("rounded-sm px-3 py-2 text-[13.5px] transition-colors", mode === value ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <Field label={mode === "paid" ? verb === "Quitar" ? "Quanto você pagou" : "Valor pago para adiantar" : "Desconto que você teve"} error={errors.amount}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} />}
        </Field>

        {amount > 0 && paidCents > 0 && paidCents <= originalCents && (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-rule bg-rule text-[13px]">
            <div className="bg-paper px-3.5 py-2.5">
              <dt className="text-muted">Vai pagar</dt>
              <dd className="num text-[16px] font-[620]">{formatBRL(paidCents)}</dd>
            </div>
            <div className="bg-paper px-3.5 py-2.5">
              <dt className="text-muted">Desconto</dt>
              <dd className="num text-[16px] font-[620] text-warn">
                {formatBRL(discountCents)} <span className="text-[12px] font-[500] text-muted">({String(pctOf(discountCents, originalCents)).replace(".", ",")}%)</span>
              </dd>
            </div>
          </dl>
        )}

        {accounts && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data" error={errors.date}>
              {(a11y) => <Input {...a11y} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            {usable.length > 0 && (
              <Field label="Saiu de">
                {(a11y) => (
                  <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {usable.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                    <option value="">Sem conta</option>
                  </Select>
                )}
              </Field>
            )}
          </div>
        )}

        <p className="rounded-sm bg-sunk px-3.5 py-2.5 text-[13px] text-muted">{note}</p>
      </form>
    </Dialog>
  );
}

