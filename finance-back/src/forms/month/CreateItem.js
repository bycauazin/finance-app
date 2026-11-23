import { z } from "zod";
import { ONE_OFF_KINDS } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, colorSchema, iconSchema, monthParams, nameSchema, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.js";

/** One-off line in a month: a bill that happens once, or an extra income. */
export default class CreateItem extends BaseForm {
  static get schemas() {
    return {
      params: monthParams,
      body: z.object({
        kind: z.enum(ONE_OFF_KINDS, { error: "Tipo inválido." }),
        name: nameSchema,
        amountCents: positiveCentsSchema,
        dueDate: civilDateSchema.nullable().optional(),
        icon: iconSchema,
        color: colorSchema,
        notes: optionalTextSchema(500),
        categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
        // Extras are usually recorded when the money arrives.
        paid: z.boolean().optional(),
        paidAt: civilDateSchema.optional(),
        accountId: z.uuid().nullable().optional(),
        wishId: z.uuid().optional(),
      }).refine((data) => !data.wishId || (data.kind === "EXPENSE" && data.paid === true), {
        path: ["wishId"],
        error: "O desejo só pode ser vinculado a uma saída paga.",
      }),
    };
  }
}
