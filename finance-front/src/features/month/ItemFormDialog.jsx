import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { CategoryPicker } from "@/components/ui/CategoryPicker";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { AppearanceField } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { today } from "@/lib/dates";
import { handleFormError } from "@/lib/form-errors";
import { useCategoryChoice } from "@/lib/categories";
import { colorForIcon, suggestIcon } from "@/lib/icons";
import { monthLabel } from "@/lib/months";

const schema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
  amountCents: z.number().int().positive("Informe o valor."),
  date: z.string(),
  icon: z.string(),
  color: z.string(),
});

const PRESETS = {
  EXPENSE: { title: "Gasto avulso", icon: "receipt", color: colorForIcon("receipt"), dateLabel: "Vencimento", placeholder: "Ex.: Conserto, presente" },
  EXTRA_INCOME: { title: "Entrada extra", icon: "laptop", color: colorForIcon("laptop"), dateLabel: "Data (recebido ou previsto)", placeholder: "Ex.: Freela, venda" },
  LOAN_RECEIVED: { title: "Empréstimo recebido", icon: "hand-coins", color: colorForIcon("hand-coins"), dateLabel: "Recebido em", placeholder: "Ex.: Empréstimo Nubank" },
};

/** Default date inside the month: today when viewing the current month, else the 1st. */
function defaultDate(month) {
  const t = today();
  return t.startsWith(month) ? t : `${month}-01`;
}

/**
 * - mode "create": a one-off bill or an extra income in `month`.
 * - mode "edit": changes only this month's line (`item`).
 */
export function ItemFormDialog({ open, onClose, onSaved, month, kind = "EXPENSE", item }) {
  const toast = useToast();
  const editing = Boolean(item);
  const effectiveKind = item?.kind ?? kind;
  const preset = PRESETS[effectiveKind === "SALARY" ? "EXTRA_INCOME" : effectiveKind];
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  const cat = useCategoryChoice(effectiveKind === "EXPENSE" ? "EXPENSE" : "INCOME");

  useEffect(() => {
    if (!open) return;
    cat.reset(item?.categoryId ?? null);
    reset(
      item
        ? { name: item.name, amountCents: item.amountCents, date: item.dueDate ?? "", icon: item.icon, color: item.color }
        : { name: "", amountCents: 0, date: defaultDate(month), icon: preset.icon, color: preset.color },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, month, preset.icon, preset.color, reset]);

  const isExtra = effectiveKind === "EXTRA_INCOME" || effectiveKind === "LOAN_RECEIVED";

  async function onSubmit(values) {
    try {
      if (editing) {
        await api(`/month-items/${item.id}`, {
          method: "PATCH",
          body: { name: values.name, amountCents: values.amountCents, dueDate: values.date || null, icon: values.icon, color: values.color, categoryId: cat.categoryId },
        });
        toast.success("Alterado só neste mês.");
      } else {
        await api(`/months/${month}/items`, {
          method: "POST",
          body: {
            kind,
            name: values.name,
            amountCents: values.amountCents,
            dueDate: values.date || null,
            icon: values.icon,
            color: values.color,
            categoryId: cat.categoryId,
            // Extras are recorded when the money arrives.
            // Extras already received are paid on that day; dated ahead they stay "a receber" (loans need a past date).
            ...(isExtra && (effectiveKind === "LOAN_RECEIVED" || (values.date || defaultDate(month)) <= today()) ? { paid: true, paidAt: values.date || defaultDate(month) } : {}),
          },
        });
        toast.success(isExtra ? "Entrada registrada." : "Gasto adicionado.");
      }
      onSaved();
      onClose();
    } catch (error) {
      handleFormError(error, setError, toast);
      if (error.fields?.dueDate) setError("date", { message: error.fields.dueDate });
    }
  }

  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const last = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? `Editar “${item.name}”` : preset.title}
      description={
        editing
          ? item.source === "RECURRING"
            ? `Muda só ${monthLabel(month).toLowerCase()}. Para mudar os próximos meses, use “Alterar conta fixa”.`
            : `Item de ${monthLabel(month).toLowerCase()}.`
          : isExtra
            ? "Dinheiro que entrou além do salário. Não entra na conta “salário − contas”."
            : `Uma conta que aparece só em ${monthLabel(month).toLowerCase()}.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="item-form" loading={isSubmitting}>
            {editing ? "Salvar" : isExtra ? "Registrar" : "Adicionar"}
          </Button>
        </>
      }
    >
      <form id="item-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => (
            <Input
              {...a11y}
              placeholder={preset.placeholder}
              autoFocus
              {...register("name", {
                onChange: (e) => {
                  const icon = suggestIcon(e.target.value);
                  const suggestedCategory = cat.fromName(e.target.value);
                  if (icon && !editing) {
                    setValue("icon", icon);
                    setValue("color", colorForIcon(icon));
                  } else if (suggestedCategory && !editing) {
                    setValue("icon", suggestedCategory.icon);
                    setValue("color", suggestedCategory.color);
                  }
                },
              })}
            />
          )}
        </Field>
        <Field label="Valor" error={errors.amountCents?.message}>
          {(a11y) => (
            <Controller control={control} name="amountCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />
          )}
        </Field>
        <Field label={item?.kind === "SALARY" ? "Recebimento" : preset.dateLabel} optional={!isExtra} error={errors.date?.message}>
          {(a11y) => <Input {...a11y} type="date" min={first} max={last} {...register("date")} />}
        </Field>
        {cat.categories.length > 0 && (
          <div className="sm:col-span-2">
            <CategoryPicker
              categories={cat.categories}
              value={cat.categoryId}
              suggested={cat.suggested}
              onChange={(c) => {
                cat.pick(c);
                if (c && !editing) {
                  setValue("icon", c.icon);
                  setValue("color", c.color);
                }
              }}
            />
          </div>
        )}
        <AppearanceField control={control} suggested />
      </form>
    </Dialog>
  );
}
