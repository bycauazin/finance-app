import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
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
import { cn } from "@/lib/cn";
import { handleFormError } from "@/lib/form-errors";
import { useCategoryChoice } from "@/lib/categories";
import { colorForIcon, suggestIcon } from "@/lib/icons";
import { currentMonth, monthLabel } from "@/lib/months";
import { useApi } from "@/lib/use-api";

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
    payWith: z.enum(["account", "card"]),
    cardId: z.string(),
  })
  .refine((d) => d.payWith !== "card" || d.cardId !== "", { path: ["cardId"], message: "Escolha o cartão." })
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
  color: colorForIcon(kind === "SALARY" ? "briefcase" : "receipt"),
  applyFrom: startMonth,
  payWith: "account",
  cardId: "",
});

/**
 * Create or edit a fixed bill / the salary.
 * When editing, changes apply "from month X on" — earlier months keep their values.
 * A bill paid on a card (subscription: Spotify, Claude…) has no line of its
 * own: it goes inside that card's invoice every month.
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
  const cards = useApi(open ? "/cards" : null);
  const cat = useCategoryChoice((rule?.kind ?? kind) === "SALARY" ? "INCOME" : "EXPENSE");
  const activeCards = (cards.data ?? []).filter((c) => c.isActive || c.id === rule?.cardId);

  useEffect(() => {
    if (!open) return;
    cat.reset(rule?.categoryId ?? null);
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
        payWith: rule.cardId ? "card" : "account",
        cardId: rule.cardId ?? "",
      });
    } else {
      reset(defaults(kind, startMonth ?? currentMonth()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rule, kind, startMonth, fromMonth, reset]);

  const [currentKind, hasEnd, payWith, cardId] = useWatch({ control, name: ["kind", "hasEnd", "payWith", "cardId"] });
  const onCard = currentKind === "EXPENSE" && payWith === "card";
  const chosenCard = activeCards.find((c) => c.id === cardId);
  const choosePayWith = (value) => {
    setValue("payWith", value);
    if (value === "card" && !cardId && activeCards[0]) setValue("cardId", activeCards[0].id);
  };

  async function onSubmit(values) {
    const dayOfMonth = values.dayOfMonth === "" ? null : Number(values.dayOfMonth);
    const ruleCardId = values.kind === "EXPENSE" && values.payWith === "card" ? values.cardId : null;
    try {
      if (editing) {
        await api(`/recurring/${rule.id}`, {
          method: "PATCH",
          body: { fromMonth: values.applyFrom, name: values.name, amountCents: values.amountCents, dayOfMonth, icon: values.icon, color: values.color, cardId: ruleCardId, categoryId: cat.categoryId },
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
            cardId: ruleCardId,
            categoryId: cat.categoryId,
          },
        });
        toast.success(values.kind === "SALARY" ? "Salário cadastrado." : ruleCardId ? `Assinatura cadastrada na fatura do ${chosenCard?.name ?? "cartão"}.` : "Conta fixa cadastrada.");
      }
      onSaved();
      onClose();
    } catch (error) {
      // "from month" is the applyFrom field here
      if (error.fields?.fromMonth) {
        setError("applyFrom", { type: "server", message: error.fields.fromMonth });
        toast.error(error.message);
        return;
      }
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

        <Field label="Valor mensal" error={errors.amountCents?.message}>
          {(a11y) => (
            <Controller control={control} name="amountCents" render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} />} />
          )}
        </Field>

        {!onCard && (
          <Field label={isSalary ? "Dia do recebimento" : "Dia do vencimento"} optional error={errors.dayOfMonth?.message} hint="Em meses mais curtos, usa o último dia.">
            {(a11y) => <Input {...a11y} type="number" inputMode="numeric" min={1} max={31} placeholder="Ex.: 10" {...register("dayOfMonth")} />}
          </Field>
        )}

        {!isSalary && activeCards.length > 0 && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-[560]">Como é paga</span>
            <div role="radiogroup" aria-label="Como é paga" className="grid grid-cols-2 gap-1 rounded-[10px] bg-sunk p-1">
              {[
                ["account", "Pix / Débito / Boleto"],
                ["card", "No cartão"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={payWith === value}
                  onClick={() => choosePayWith(value)}
                  className={cn("rounded-[7px] px-3 py-2 text-[13.5px] transition-colors", payWith === value ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>
            {onCard && activeCards.length > 1 && (
              <Field label="Cartão" error={errors.cardId?.message}>
                {(a11y) => (
                  <Select {...a11y} {...register("cardId")}>
                    {activeCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {onCard && (
              <p className="text-[12.5px] text-muted">
                Não vira uma linha separada: entra todo mês dentro da fatura do <strong className="font-[560] text-ink">{chosenCard?.name ?? "cartão"}</strong>.
              </p>
            )}
          </div>
        )}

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
