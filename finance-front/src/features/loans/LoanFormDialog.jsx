import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { AppearanceField } from "@/components/ui/Pickers";
import { colorForIcon } from "@/lib/icons";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { today } from "@/lib/dates";
import { useApi } from "@/lib/use-api";
import { handleFormError } from "@/lib/form-errors";
import { formatBRL } from "@/lib/money";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";

const schema = z
  .object({
    name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
    installmentCents: z.number().int().positive("Informe o valor da parcela."),
    installmentCount: z.string().refine((v) => Number(v) >= 1 && Number(v) <= 480, "De 1 a 480 parcelas."),
    paidOutsideCount: z.string().refine((v) => v === "" || Number(v) >= 0, "Não pode ser negativo."),
    firstMonth: z.string().regex(/^\d{4}-\d{2}$/, "Informe o mês."),
    dueDay: z.string().refine((v) => v === "" || (Number(v) >= 1 && Number(v) <= 31), "Dia entre 1 e 31."),
    principalCents: z.number().int().min(0),
    icon: z.string(),
    color: z.string(),
    received: z.boolean(),
    receivedOn: z.string(),
    receivedAccountId: z.string(),
  })
  .refine((d) => Number(d.paidOutsideCount || 0) < Number(d.installmentCount), { path: ["paidOutsideCount"], message: "Deve ser menor que o total de parcelas." })
  .refine((d) => !d.received || d.principalCents > 0, { path: ["principalCents"], message: "Informe quanto caiu na conta." })
  .refine((d) => !d.received || /^\d{4}-\d{2}-\d{2}$/.test(d.receivedOn), { path: ["receivedOn"], message: "Informe a data." });

const LOAN_ICONS = ["hand-coins", "landmark", "car", "house", "graduation-cap", "smartphone", "briefcase", "coins", "wallet", "receipt"];

const EMPTY = () => ({
  name: "",
  installmentCents: 0,
  installmentCount: "12",
  paidOutsideCount: "",
  firstMonth: currentMonth(),
  dueDay: "",
  principalCents: 0,
  icon: "hand-coins",
  color: colorForIcon("hand-coins"),
  received: true,
  receivedOn: today(),
  receivedAccountId: "",
});

/** Create or edit a loan. Each installment shows up in its month. */
export function LoanFormDialog({ open, onClose, onSaved, loan }) {
  const toast = useToast();
  const editing = Boolean(loan);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY() });
  const accounts = useApi(open && !loan ? "/accounts" : null);
  const usableAccounts = (accounts.data ?? []).filter((a) => a.isActive && a.group !== "benefit");

  useEffect(() => {
    if (!open) return;
    reset(
      loan
        ? {
            name: loan.name,
            installmentCents: loan.installmentCents,
            installmentCount: String(loan.installmentCount),
            paidOutsideCount: loan.paidOutsideCount ? String(loan.paidOutsideCount) : "",
            firstMonth: loan.firstMonth,
            dueDay: loan.dueDay ? String(loan.dueDay) : "",
            principalCents: loan.principalCents ?? 0,
            icon: loan.icon,
            color: loan.color,
            received: false,
            receivedOn: today(),
            receivedAccountId: "",
          }
        : EMPTY(),
    );
  }, [open, loan, reset]);

  const v = useWatch({ control });
  const count = Number(v.installmentCount) || 0;
  const paidBefore = Number(v.paidOutsideCount) || 0;
  const total = (v.installmentCents ?? 0) * count;
  const interest = v.principalCents > 0 ? total - v.principalCents : null;
  const firstShown = /^\d{4}-\d{2}$/.test(v.firstMonth ?? "") && count ? shiftMonth(v.firstMonth, paidBefore) : null;
  const last = firstShown ? shiftMonth(v.firstMonth, count - 1) : null;

  async function onSubmit(values) {
    const body = {
      name: values.name,
      installmentCents: values.installmentCents,
      installmentCount: Number(values.installmentCount),
      paidOutsideCount: Number(values.paidOutsideCount || 0),
      firstMonth: values.firstMonth,
      dueDay: values.dueDay === "" ? null : Number(values.dueDay),
      principalCents: values.principalCents > 0 ? values.principalCents : null,
      icon: values.icon,
      color: values.color,
    };
    if (!editing && values.received) {
      body.received = { date: values.receivedOn, ...(values.receivedAccountId ? { accountId: values.receivedAccountId } : {}) };
    }
    try {
      if (editing) await api(`/loans/${loan.id}`, { method: "PATCH", body });
      else await api("/loans", { method: "POST", body });
      toast.success(editing ? "Empréstimo atualizado." : "Empréstimo cadastrado. As parcelas já aparecem nos meses.");
      onSaved();
      onClose();
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? "Editar empréstimo" : "Novo empréstimo"}
      description="Cada parcela aparece no mês dela. Você só marca como paga."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="loan-form" loading={isSubmitting}>
            {editing ? "Salvar" : "Cadastrar"}
          </Button>
        </>
      }
    >
      <form id="loan-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => <Input {...a11y} placeholder="Ex.: Empréstimo Nubank, Financiamento" autoFocus {...register("name")} />}
        </Field>
        <Field label="Valor da parcela" error={errors.installmentCents?.message}>
          {(a11y) => <Controller control={control} name="installmentCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />}
        </Field>
        <Field label="Número de parcelas" error={errors.installmentCount?.message}>
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={480} {...register("installmentCount")} />}
        </Field>
        <Field label="Mês da 1ª parcela" error={errors.firstMonth?.message}>
          {(a11y) => <Input {...a11y} type="month" {...register("firstMonth")} />}
        </Field>
        <Field label="Dia do vencimento" optional error={errors.dueDay?.message}>
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={31} placeholder="Ex.: 15" {...register("dueDay")} />}
        </Field>
        <Field label="Parcelas já pagas antes do app" optional error={errors.paidOutsideCount?.message} hint="Elas não aparecem nos meses.">
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={0} placeholder="0" {...register("paidOutsideCount")} />}
        </Field>
        <Field label="Valor que você recebeu" optional={!v.received || editing} error={errors.principalCents?.message} hint="Para mostrar quanto paga de juros.">
          {(a11y) => <Controller control={control} name="principalCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />}
        </Field>

        {total > 0 && firstShown && (
          <div className="rounded-[10px] border border-rule bg-sunk/60 px-4 py-3 text-[13px] sm:col-span-2">
            <p>
              Total <strong className="num font-[620]">{formatBRL(total)}</strong>
              {interest !== null && (
                <span className="text-muted">
                  {" "}
                  · juros <span className={interest > 0 ? "text-late" : ""}>{formatBRL(interest)}</span>
                </span>
              )}
            </p>
            <p className="mt-0.5 text-muted">
              No app: parcelas {paidBefore + 1} a {count}, de {monthShort(firstShown)} até {monthShort(last)}
            </p>
          </div>
        )}

        {!editing && (
          <div className="flex flex-col gap-3 rounded-[12px] border border-rule px-3 py-3 sm:col-span-2">
            <label className="flex items-center gap-2 text-[13.5px] font-[560]">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" {...register("received")} />
              O dinheiro já caiu na conta
            </label>
            {v.received && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Caiu em" error={errors.receivedOn?.message}>
                  {(a11y) => <Input {...a11y} type="date" max={today()} {...register("receivedOn")} />}
                </Field>
                {usableAccounts.length > 1 && (
                  <Field label="Na conta">
                    {(a11y) => (
                      <Select {...a11y} {...register("receivedAccountId")}>
                        <option value="">{usableAccounts.find((a) => a.isPrimary)?.name ?? "Principal"} (principal)</option>
                        {usableAccounts
                          .filter((a) => !a.isPrimary)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </Select>
                    )}
                  </Field>
                )}
                <p className="text-[12.5px] text-muted sm:col-span-2">
                  {v.principalCents > 0 ? (
                    <>
                      <strong className="num font-[600] text-paid">+{formatBRL(v.principalCents, { reveal: true })}</strong> entra no saldo nessa data e aparece no mês como entrada (empréstimo recebido).
                    </>
                  ) : (
                    "Preencha “Valor que você recebeu” acima: esse valor entra no saldo nessa data."
                  )}
                </p>
              </div>
            )}
          </div>
        )}

        <AppearanceField control={control} options={LOAN_ICONS} />
      </form>
    </Dialog>
  );
}
