import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { dayOfMonthSchema } from "../recurring/Create.js";
import { civilDateSchema, colorSchema, iconSchema, nameSchema, optionalTextSchema, positiveCentsSchema, yearMonthSchema } from "../shared/schemas.js";

export const loanFields = {
  name: nameSchema,
  icon: iconSchema,
  color: colorSchema,
  principalCents: positiveCentsSchema.nullable().optional(),
  installmentCents: positiveCentsSchema,
  installmentCount: z.number({ error: "Informe as parcelas." }).int().min(1, { error: "De 1 a 480 parcelas." }).max(480, { error: "De 1 a 480 parcelas." }),
  /** Installments already paid before adding the loan to the app. */
  paidOutsideCount: z.number().int().min(0, { error: "Não pode ser negativo." }).optional(),
  firstMonth: yearMonthSchema,
  dueDay: dayOfMonthSchema,
  notes: optionalTextSchema(500),
};

export default class Create extends BaseForm {
  static get schemas() {
    return {
      body: z
        .object({
          ...loanFields,
          /** The money came into an account: recorded as "empréstimo recebido" in that month. */
          received: z.object({ accountId: z.uuid().nullable().optional(), date: civilDateSchema }).optional(),
        })
        .refine((d) => (d.paidOutsideCount ?? 0) < d.installmentCount, { path: ["paidOutsideCount"], error: "Deve ser menor que o número de parcelas." })
        .refine((d) => !d.received || d.principalCents, { path: ["principalCents"], error: "Informe quanto você recebeu." }),
    };
  }
}
