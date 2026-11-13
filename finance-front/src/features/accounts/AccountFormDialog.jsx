import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ColorPicker, IconPicker } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { today } from "@/lib/dates";
import { handleFormError } from "@/lib/form-errors";
import { ACCOUNT_ICONS, ACCOUNT_TYPES } from "./account-types";

const schema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
  institution: z.string().trim().max(60, "Use no máximo 60 caracteres."),
  type: z.enum(ACCOUNT_TYPES.map((t) => t.value)),
  initialBalanceCents: z.number().int(),
  initialBalanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
  color: z.string(),
  icon: z.string(),
});

const EMPTY = {
  name: "",
  institution: "",
  type: "CHECKING",
  initialBalanceCents: 0,
  initialBalanceDate: today(),
  color: "#578cff",
  icon: "landmark",
};

/** Create (account = null) or edit an account. */
export function AccountFormDialog({ open, onClose, account, onSaved }) {
  const toast = useToast();
  const editing = Boolean(account);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    reset(
      account
        ? {
            name: account.name,
            institution: account.institution ?? "",
            type: account.type,
            initialBalanceCents: account.initialBalanceCents,
            initialBalanceDate: account.initialBalanceDate,
            color: account.color,
            icon: account.icon,
          }
        : { ...EMPTY, initialBalanceDate: today() },
    );
  }, [open, account, reset]);

  const [color, type] = useWatch({ control, name: ["color", "type"] });
  const balanceChanged = editing && (dirtyFields.initialBalanceCents || dirtyFields.initialBalanceDate);

  async function onSubmit(values) {
    try {
      const body = {
        ...values,
        institution: values.institution || null,
      };
      const res = editing
        ? await api(`/accounts/${account.id}`, { method: "PATCH", body })
        : await api("/accounts", { method: "POST", body });
      toast.success(editing ? "Conta atualizada." : "Conta criada.");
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
      title={editing ? "Editar caixinha" : "Nova caixinha"}
      description="Uma conta ou caixinha: Nubank, reserva de emergência, investimentos, Caju…"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="account-form" loading={isSubmitting}>
            {editing ? "Salvar" : "Criar"}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => <Input {...a11y} placeholder="Ex.: Nubank, Reserva, Caju" autoFocus {...register("name")} />}
        </Field>

        <Field label="Tipo" error={errors.type?.message}>
          {(a11y) => (
            <Select
              {...a11y}
              {...register("type", {
                onChange: (e) => {
                  if (!editing) {
                    const type = ACCOUNT_TYPES.find((t) => t.value === e.target.value);
                    setValue("icon", type?.icon ?? "wallet");
                    setValue("color", type?.color ?? "#578cff");
                  }
                },
              })}
            >
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Instituição" optional error={errors.institution?.message}>
          {(a11y) => <Input {...a11y} placeholder="Ex.: Banco do Brasil" {...register("institution")} />}
        </Field>

        <Field
          label="Saldo inicial"
          error={errors.initialBalanceCents?.message}
          hint="Saldo real da conta na data de referência. Pode ser negativo."
        >
          {(a11y) => (
            <Controller
              control={control}
              name="initialBalanceCents"
              render={({ field }) => <MoneyInput {...a11y} value={field.value} onChange={field.onChange} allowNegative />}
            />
          )}
        </Field>

        <Field label="Data de referência" error={errors.initialBalanceDate?.message} hint="O saldo acima é o do início deste dia.">
          {(a11y) => <Input {...a11y} type="date" {...register("initialBalanceDate")} />}
        </Field>

        {type === "BENEFIT" && (
          <p className="rounded-[8px] bg-sunk px-3 py-2 text-[13px] text-muted sm:col-span-2" role="note">
            Todo mês, lance o valor que caiu pelo botão <strong className="text-ink">Entrada → Benefício</strong>.
          </p>
        )}

        {balanceChanged && (
          <p className="rounded-[8px] border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning sm:col-span-2" role="note">
            Alterar o saldo inicial muda o saldo atual calculado. A alteração fica registrada no histórico de auditoria.
          </p>
        )}

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Cor</span>
          <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-[560]">Ícone</span>
          <Controller
            control={control}
            name="icon"
            render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} options={ACCOUNT_ICONS} />}
          />
        </div>
      </form>
    </Dialog>
  );
}
