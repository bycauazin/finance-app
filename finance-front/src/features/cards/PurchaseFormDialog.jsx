import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { CategoryPicker } from "@/components/ui/CategoryPicker";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { AppearanceField } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { invoiceMonthFor, splitInstallments } from "@/lib/cards";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { handleFormError } from "@/lib/form-errors";
import { useCategoryChoice } from "@/lib/categories";
import { colorForIcon, suggestIcon } from "@/lib/icons";
import { formatBRL } from "@/lib/money";
import { monthShort, shiftMonth } from "@/lib/months";

const schema = z
  .object({
    cardId: z.string().min(1, "Escolha o cartão."),
    description: z.string().trim().min(1, "Informe o que foi comprado.").max(60, "Use no máximo 60 caracteres."),
    mode: z.enum(["total", "installment"]),
    amountCents: z.number().int().positive("Informe o valor."),
    installmentCount: z.string().refine((v) => Number(v) >= 1 && Number(v) <= 72, "De 1 a 72 parcelas."),
    purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
    overrideMonth: z.boolean(),
    firstMonth: z.string(),
    icon: z.string(),
    color: z.string(),
  })
  .refine((d) => !d.overrideMonth || /^\d{4}-\d{2}$/.test(d.firstMonth), { path: ["firstMonth"], message: "Informe o mês." });

const EMPTY = (cardId) => ({
  cardId: cardId ?? "",
  description: "",
  mode: "total",
  amountCents: 0,
  installmentCount: "1",
  purchaseDate: today(),
  overrideMonth: false,
  firstMonth: "",
  icon: "shopping-bag",
  color: colorForIcon("shopping-bag"),
});

/**
 * Installment purchase on a card. The user types the total or the value of
 * each installment; the form shows which invoice gets the first one.
 */
export function PurchaseFormDialog({ open, onClose, onSaved, cards, cardId, purchase }) {
  const toast = useToast();
  const editing = Boolean(purchase);
  const locked = purchase?.isLocked;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY(cardId) });
  const cat = useCategoryChoice("EXPENSE");

  useEffect(() => {
    if (!open) return;
    cat.reset(purchase?.categoryId ?? null);
    reset(
      purchase
        ? {
            cardId: purchase.cardId,
            description: purchase.description,
            mode: "total",
            amountCents: purchase.totalCents,
            installmentCount: String(purchase.installmentCount),
            purchaseDate: purchase.purchaseDate,
            overrideMonth: true,
            firstMonth: purchase.firstMonth,
            icon: purchase.icon,
            color: purchase.color,
          }
        : EMPTY(cardId ?? cards?.[0]?.id),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, purchase, cardId, cards, reset]);

  const v = useWatch({ control });
  const card = cards?.find((c) => c.id === v.cardId);
  const count = Number(v.installmentCount) || 0;
  const totalCents = v.mode === "installment" ? (v.amountCents ?? 0) * count : (v.amountCents ?? 0);
  const parts = useMemo(() => splitInstallments(totalCents, count), [totalCents, count]);
  const autoMonth = card && /^\d{4}-\d{2}-\d{2}$/.test(v.purchaseDate ?? "") ? invoiceMonthFor(v.purchaseDate, card.closingDay, card.dueDay) : null;
  const firstMonth = v.overrideMonth ? v.firstMonth : autoMonth;
  const lastMonth = firstMonth && count ? shiftMonth(firstMonth, count - 1) : null;
  const beforeApp = card && firstMonth ? parts.filter((_, i) => shiftMonth(firstMonth, i) < card.startMonth).length : 0;

  async function onSubmit(values) {
    const body = {
      description: values.description,
      totalCents,
      installmentCount: Number(values.installmentCount),
      purchaseDate: values.purchaseDate,
      icon: values.icon,
      color: values.color,
      categoryId: cat.categoryId,
      ...(values.overrideMonth ? { firstMonth: values.firstMonth } : {}),
    };
    try {
      if (editing) {
        const patch = locked ? { description: body.description, icon: body.icon, color: body.color, categoryId: body.categoryId } : body;
        await api(`/card-purchases/${purchase.id}`, { method: "PATCH", body: patch });
        toast.success("Compra atualizada.");
      } else {
        const res = await api(`/cards/${values.cardId}/purchases`, { method: "POST", body });
        toast.success(`Compra lançada: ${res.data.installmentCount}× a partir de ${monthShort(res.data.firstMonth)}.`);
      }
      onSaved();
      onClose();
    } catch (error) {
      if (error.fields?.totalCents) setError("amountCents", { message: error.fields.totalCents });
      handleFormError(error, setError, toast);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? "Editar compra" : "Compra parcelada"}
      description={locked ? "Já tem parcelas em faturas pagas: dá para mudar só o nome e o ícone." : "Entra sozinha nas próximas faturas e vai sumindo conforme você paga."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="purchase-form" loading={isSubmitting} disabled={!card}>
            {editing ? "Salvar" : "Lançar compra"}
          </Button>
        </>
      }
    >
      <form id="purchase-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        {!editing && (cards?.length ?? 0) > 1 && (
          <Field label="Cartão" error={errors.cardId?.message} className="sm:col-span-2">
            {(a11y) => (
              <Select {...a11y} {...register("cardId")}>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        <Field label="O que foi comprado" error={errors.description?.message} className="sm:col-span-2">
          {(a11y) => (
            <Input
              {...a11y}
              placeholder="Ex.: Geladeira, Passagem, Celular"
              autoFocus
              {...register("description", {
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

        <fieldset disabled={locked} className="contents">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-[560]">Você sabe</span>
            <div role="radiogroup" aria-label="Tipo de valor" className="grid grid-cols-2 gap-1 rounded-[10px] bg-sunk p-1">
              {[
                ["total", "O valor total"],
                ["installment", "O valor da parcela"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={v.mode === value}
                  onClick={() => setValue("mode", value)}
                  className={cn(
                    "rounded-[7px] px-3 py-2 text-[13.5px] transition-colors",
                    v.mode === value ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-[560]">{v.mode === "installment" ? "Valor de cada parcela" : "Valor total da compra"}</span>
            <Controller control={control} name="amountCents" render={({ field }) => <MoneyInput aria-label="Valor" value={field.value} onChange={field.onChange} aria-invalid={errors.amountCents ? true : undefined} />} />
            {errors.amountCents && <p className="text-[13px] text-late">{errors.amountCents.message}</p>}
          </div>

          <Field label="Parcelas" error={errors.installmentCount?.message}>
            {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={72} {...register("installmentCount")} />}
          </Field>

          <Field label="Data da compra" error={errors.purchaseDate?.message}>
            {(a11y) => <Input {...a11y} type="date" {...register("purchaseDate")} />}
          </Field>

          <div className="flex flex-col gap-1.5">
            <label className="flex items-center gap-2 text-[13px] font-[560]">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" {...register("overrideMonth")} />
              Escolher a fatura
            </label>
            {v.overrideMonth ? (
              <Input type="month" aria-label="Fatura da primeira parcela" aria-invalid={errors.firstMonth ? true : undefined} {...register("firstMonth")} />
            ) : (
              <p className="text-[13px] text-muted">{autoMonth ? `Calculada: ${monthShort(autoMonth)}` : "Escolha o cartão e a data."}</p>
            )}
            {errors.firstMonth && <p className="text-[13px] text-late">{errors.firstMonth.message}</p>}
          </div>
        </fieldset>

        {/* Preview */}
        {parts.length > 0 && firstMonth && (
          <div className="rounded-[10px] border border-rule bg-sunk/60 px-4 py-3 text-[13px] sm:col-span-2">
            <p className="text-ink">
              <strong className="num font-[620]">
                {count}× {formatBRL(parts[parts.length - 1], { reveal: true })}
              </strong>
              {parts[0] !== parts[parts.length - 1] && <span className="text-muted"> (1ª de {formatBRL(parts[0], { reveal: true })})</span>} · total <span className="num">{formatBRL(totalCents, { reveal: true })}</span>
            </p>
            <p className="mt-0.5 text-muted">
              Faturas de {monthShort(firstMonth)}
              {lastMonth !== firstMonth ? ` até ${monthShort(lastMonth)}` : ""}
              {beforeApp > 0 && ` · ${beforeApp} parcela${beforeApp > 1 ? "s" : ""} antes do app (contam como pagas)`}
            </p>
          </div>
        )}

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
