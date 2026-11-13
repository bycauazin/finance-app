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
import { currentMonth, monthLabel } from "@/lib/months";

const day = z.string().refine((v) => Number(v) >= 1 && Number(v) <= 31, "Dia entre 1 e 31.");
const schema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
  closingDay: day,
  dueDay: day,
  limitCents: z.number().int().min(0),
  startMonth: z.string().regex(/^\d{4}-\d{2}$/, "Informe o mês."),
  color: z.string(),
  icon: z.string(),
});

const CARD_ICONS = ["credit-card", "wallet", "shopping-bag", "shopping-cart", "receipt", "landmark", "smartphone", "sparkles"];

const EMPTY = () => ({ name: "", closingDay: "3", dueDay: "10", limitCents: 0, startMonth: currentMonth(), color: "#5b8fd1", icon: "credit-card" });

/** Create (card = null) or edit a credit card. Never asks for the card number. */
export function CardFormDialog({ open, onClose, card, onSaved }) {
  const toast = useToast();
  const editing = Boolean(card);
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
      card
        ? {
            name: card.name,
            closingDay: String(card.closingDay),
            dueDay: String(card.dueDay),
            limitCents: card.limitCents ?? 0,
            startMonth: card.startMonth,
            color: card.color,
            icon: card.icon,
          }
        : EMPTY(),
    );
  }, [open, card, reset]);

  const [color, startMonth] = useWatch({ control, name: ["color", "startMonth"] });

  async function onSubmit(values) {
    const body = {
      name: values.name,
      closingDay: Number(values.closingDay),
      dueDay: Number(values.dueDay),
      limitCents: values.limitCents > 0 ? values.limitCents : null,
      startMonth: values.startMonth,
      color: values.color,
      icon: values.icon,
    };
    try {
      const res = editing ? await api(`/cards/${card.id}`, { method: "PATCH", body }) : await api("/cards", { method: "POST", body });
      toast.success(editing ? "Cartão atualizado." : "Cartão cadastrado. A fatura já aparece no mês.");
      onSaved(res.data);
      onClose();
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? "Editar cartão" : "Novo cartão"}
      description="Só o nome e as datas. Nunca o número do cartão."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="card-form" loading={isSubmitting}>
            {editing ? "Salvar" : "Cadastrar"}
          </Button>
        </>
      }
    >
      <form id="card-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => <Input {...a11y} placeholder="Ex.: Nubank, Gastos do mês passado" autoFocus {...register("name")} />}
        </Field>
        <Field label="Dia que fecha" error={errors.closingDay?.message} hint="Compras desse dia em diante vão para a fatura seguinte.">
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={31} {...register("closingDay")} />}
        </Field>
        <Field label="Dia que vence" error={errors.dueDay?.message}>
          {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={31} {...register("dueDay")} />}
        </Field>
        <Field label="Limite" optional error={errors.limitCents?.message} hint="Para ver quanto do limite está comprometido.">
          {(a11y) => <Controller control={control} name="limitCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />}
        </Field>
        <Field
          label="Primeira fatura no app"
          error={errors.startMonth?.message}
          hint={startMonth ? `Parcelas antes de ${monthLabel(startMonth).toLowerCase()} contam como já pagas.` : undefined}
        >
          {(a11y) => <Input {...a11y} type="month" {...register("startMonth")} />}
        </Field>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Cor</span>
          <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Ícone</span>
          <Controller control={control} name="icon" render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} options={CARD_ICONS} />} />
        </div>
      </form>
    </Dialog>
  );
}
