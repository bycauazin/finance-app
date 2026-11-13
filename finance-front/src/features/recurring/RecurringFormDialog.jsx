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
import { suggestIcon } from "@/lib/icons";
import { currentMonth, monthLabel } from "@/lib/months";

const schema = z
  .object({
    kind: z.enum(["EXPENSE", "SALARY"]),
    name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
    amountCents: z.number().int().positive("Informe o valor."),
    dayOfMonth: z.string().refine((v) => v === "" || (Number(v) >= 1 && Number(v) <= 31), "Dia entre 1 e 31."),
    startMonth: z.string().regex(/^\d{4}-\d{2}$/, "Informe o mês."),
    hasEnd: z.boolean(),
    endMonth: z.string(),
    icon: z.string(),
    color: z.string(),
    applyFrom: z.string(),
  })
  .refine((d) => !d.hasEnd || /^\d{4}-\d{2}$/.test(d.endMonth), { path: ["endMonth"], message: "Informe o último mês." })
  .refine((d) => !d.hasEnd || d.endMonth >= d.startMonth, { path: ["endMonth"], message: "Deve ser depois do primeiro mês." });

const defaults = (kind, startMonth) => ({
  kind,
  name: kind === "SALARY" ? "Salário" : "",
  amountCents: 0,
  dayOfMonth: kind === "SALARY" ? "5" : "",
  startMonth,
  hasEnd: false,
  endMonth: "",
  icon: kind === "SALARY" ? "briefcase" : "receipt",
  color: kind === "SALARY" ? "#4f9d7e" : "#578cff",
  applyFrom: startMonth,
});

/**
 * Create or edit a fixed bill / the salary.
 * When editing, changes apply "from month X on" — earlier months keep their values.
 * @param {{ open, onClose, onSaved, rule?, kind?, startMonth?, fromMonth? }} props
 */
export function RecurringFormDialog({ open, onClose, onSaved, rule, kind = "EXPENSE", startMonth, fromMonth }) {
  const toast = useToast();
  const editing = Boolean(rule);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: defaults(kind, currentMonth()) });

  useEffect(() => {
    if (!open) return;
    if (rule) {
      const from = fromMonth && fromMonth > rule.startMonth ? fromMonth : rule.startMonth;
      reset({
        kind: rule.kind,
        name: rule.name,
        amountCents: rule.amountCents,
        dayOfMonth: rule.dayOfMonth ? String(rule.dayOfMonth) : "",
        startMonth: rule.startMonth,
        hasEnd: Boolean(rule.endMonth),
        endMonth: rule.endMonth ?? "",
        icon: rule.icon,
        color: rule.color,
        applyFrom: from,
      });
    } else {
      reset(defaults(kind, startMonth ?? currentMonth()));
    }
  }, [open, rule, kind, startMonth, fromMonth, reset]);

  const [currentKind, color, hasEnd] = useWatch({ control, name: ["kind", "color", "hasEnd"] });

  async function onSubmit(values) {
    const dayOfMonth = values.dayOfMonth === "" ? null : Number(values.dayOfMonth);
    try {
      if (editing) {
        await api(`/recurring/${rule.id}`, {
          method: "PATCH",
          body: { fromMonth: values.applyFrom, name: values.name, amountCents: values.amountCents, dayOfMonth, icon: values.icon, color: values.color },
        });
        toast.success(`Atualizado a partir de ${monthLabel(values.applyFrom).toLowerCase()}.`);
      } else {
        await api("/recurring", {
          method: "POST",
          body: {
            kind: values.kind,
            name: values.name,
            amountCents: values.amountCents,
            dayOfMonth,
            startMonth: values.startMonth,
            endMonth: values.hasEnd ? values.endMonth : null,
            icon: values.icon,
            color: values.color,
          },
        });
        toast.success(values.kind === "SALARY" ? "Salário cadastrado." : "Conta fixa cadastrada.");
      }
      onSaved();
      onClose();
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  const isSalary = currentKind === "SALARY";
  const title = editing ? `Editar ${isSalary ? "salário" : "conta fixa"}` : isSalary ? "Cadastrar salário" : "Nova conta fixa";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={isSalary ? "Aparece todo mês como entrada prevista. Só conta no saldo quando você marcar como recebido." : "Aparece sozinha em todos os meses. Você só marca como paga."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="recurring-form" loading={isSubmitting}>
            {editing ? "Salvar" : "Cadastrar"}
          </Button>
        </>
      }
    >
      <form id="recurring-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => (
            <Input
              {...a11y}
              placeholder={isSalary ? "Salário" : "Ex.: Internet, Psicólogo, Faculdade"}
              autoFocus
              {...register("name", {
                onChange: (e) => {
                  const icon = suggestIcon(e.target.value);
                  if (icon && !editing) setValue("icon", icon);
                },
              })}
            />
          )}
        </Field>

        <Field label="Valor mensal" error={errors.amountCents?.message}>
          {(a11y) => (
            <Controller control={control} name="amountCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />
          )}
        </Field>

        <Field label={isSalary ? "Dia do recebimento" : "Dia do vencimento"} optional error={errors.dayOfMonth?.message} hint="Em meses mais curtos, usa o último dia.">
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={31} placeholder="Ex.: 10" {...register("dayOfMonth")} />}
        </Field>

        {editing ? (
          <Field label="Aplicar a partir de" error={errors.applyFrom?.message} className="sm:col-span-2" hint="Os meses anteriores continuam com os valores antigos.">
            {(a11y) => <Input {...a11y} type="month" min={rule.startMonth} max={rule.endMonth ?? undefined} {...register("applyFrom")} />}
          </Field>
        ) : (
          <>
            <Field label="Começa em" error={errors.startMonth?.message}>
              {(a11y) => <Input {...a11y} type="month" {...register("startMonth")} />}
            </Field>
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-[13px] font-[560]">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" {...register("hasEnd")} />
                Tem data para acabar
              </label>
              {hasEnd && (
                <Field label="Último mês" error={errors.endMonth?.message}>
                  {(a11y) => <Input {...a11y} type="month" {...register("endMonth")} />}
                </Field>
              )}
            </div>
          </>
        )}

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Cor</span>
          <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Ícone</span>
          <Controller control={control} name="icon" render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} />} />
        </div>
      </form>
    </Dialog>
  );
}
