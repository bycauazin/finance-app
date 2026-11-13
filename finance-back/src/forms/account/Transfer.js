import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.js";

/** Moves money between two accounts (e.g. Nubank → emergency reserve). */
export default class Transfer extends BaseForm {
  static get schemas() {
    return {
      body: z.object({
        fromAccountId: z.uuid({ error: "Escolha a conta de origem." }),
        toAccountId: z.uuid({ error: "Escolha a conta de destino." }),
        amountCents: positiveCentsSchema,
        date: civilDateSchema.optional(),
        description: optionalTextSchema(120).transform((v) => v ?? undefined),
      }),
    };
  }
}
