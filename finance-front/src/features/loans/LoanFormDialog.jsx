import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ColorPicker, IconPicker } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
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
  })
  .refine((d) => Number(d.paidOutsideCount || 0) < Number(d.installmentCount), { path: ["paidOutsideCount"], message: "Deve ser menor que o total de parcelas." });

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
  color: "#5b8fd1",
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
        <Field label="Valor que você recebeu" optional error={errors.principalCents?.message} hint="Para mostrar quanto paga de juros.">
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

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Cor</span>
          <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Ícone</span>
          <Controller control={control} name="icon" render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={v.color} options={LOAN_ICONS} />} />
        </div>
      </form>
    </Dialog>
  );
}
