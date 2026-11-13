import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { colorSchema, iconSchema, idParams, nameSchema, optionalTextSchema, positiveCentsSchema, yearMonthSchema } from "../shared/schemas.js";
import { dayOfMonthSchema } from "./Create.js";

/** Changes apply from fromMonth on; earlier months keep their values. */
export default class Update extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object({
          fromMonth: yearMonthSchema,
          name: nameSchema.optional(),
          amountCents: positiveCentsSchema.optional(),
          dayOfMonth: dayOfMonthSchema,
          icon: iconSchema.optional(),
          color: colorSchema.optional(),
          notes: optionalTextSchema(500),
          cardId: z.uuid({ error: "Cartão inválido." }).nullable().optional(),
          categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
        })
        .refine((d) => Object.keys(d).length > 1, { error: "Nada para atualizar." }),
    };
  }
}
