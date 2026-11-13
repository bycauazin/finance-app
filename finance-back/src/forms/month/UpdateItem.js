import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, colorSchema, iconSchema, idParams, nameSchema, nonNegativeCentsSchema, optionalTextSchema } from "../shared/schemas.js";

/** Edits only this month's line. */
export default class UpdateItem extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object({
          name: nameSchema.optional(),
          amountCents: nonNegativeCentsSchema.optional(),
          dueDate: civilDateSchema.nullable().optional(),
          icon: iconSchema.optional(),
          color: colorSchema.optional(),
          notes: optionalTextSchema(500),
          categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
          /** Only for paid lines: the day it was really paid/received. */
          paidAt: civilDateSchema.optional(),
        })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
