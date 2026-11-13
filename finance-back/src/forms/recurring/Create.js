import { z } from "zod";
import { RECURRING_KINDS } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { colorSchema, iconSchema, nameSchema, optionalTextSchema, positiveCentsSchema, yearMonthSchema } from "../shared/schemas.js";

export const dayOfMonthSchema = z
  .number()
  .int()
  .min(1, { error: "Dia entre 1 e 31." })
  .max(31, { error: "Dia entre 1 e 31." })
  .nullable()
  .optional();

export default class Create extends BaseForm {
  static get schemas() {
    return {
      body: z
        .object({
          kind: z.enum(RECURRING_KINDS, { error: "Tipo inválido." }),
          name: nameSchema,
          amountCents: positiveCentsSchema,
          dayOfMonth: dayOfMonthSchema,
          startMonth: yearMonthSchema,
          endMonth: yearMonthSchema.nullable().optional(),
          icon: iconSchema,
          color: colorSchema,
          notes: optionalTextSchema(500),
          // Subscription charged on this card: it goes inside the card invoice.
          cardId: z.uuid({ error: "Cartão inválido." }).nullable().optional(),
          categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
        })
        .refine((d) => !d.endMonth || d.endMonth >= d.startMonth, { path: ["endMonth"], error: "O último mês deve ser igual ou depois do primeiro." }),
    };
  }
}
