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
import { today } from "@/lib/dates";
import { handleFormError } from "@/lib/form-errors";
import { suggestIcon } from "@/lib/icons";
import { monthLabel } from "@/lib/months";

const schema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
  amountCents: z.number().int().positive("Informe o valor."),
  date: z.string(),
  icon: z.string(),
  color: z.string(),
});

const PRESETS = {
  EXPENSE: { title: "Gasto avulso", icon: "receipt", color: "#c77d4f", dateLabel: "Vencimento", placeholder: "Ex.: Conserto, presente" },
  EXTRA_INCOME: { title: "Entrada extra", icon: "laptop", color: "#578cff", dateLabel: "Recebido em", placeholder: "Ex.: Freela, venda" },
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

  useEffect(() => {
    if (!open) return;
    reset(
      item
        ? { name: item.name, amountCents: item.amountCents, date: item.dueDate ?? "", icon: item.icon, color: item.color }
        : { name: "", amountCents: 0, date: defaultDate(month), icon: preset.icon, color: preset.color },
    );
  }, [open, item, month, preset.icon, preset.color, reset]);

  const color = useWatch({ control, name: "color" });
  const isExtra = effectiveKind === "EXTRA_INCOME";

  async function onSubmit(values) {
    try {
      if (editing) {
        await api(`/month-items/${item.id}`, {
          method: "PATCH",
          body: { name: values.name, amountCents: values.amountCents, dueDate: values.date || null, icon: values.icon, color: values.color },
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
            // Extras are recorded when the money arrives.
            ...(isExtra ? { paid: true, paidAt: values.date || defaultDate(month) } : {}),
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
                  if (icon && !editing) setValue("icon", icon);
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
