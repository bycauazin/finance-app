import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, idParams, positiveCentsSchema } from "../shared/schemas.js";

/** Part of a card invoice paid ahead: how much, from which account, when. */
export default class Advance extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        amountCents: positiveCentsSchema,
        // Omitted = primary account.
        accountId: z.uuid({ error: "Conta inválida." }).optional(),
        date: civilDateSchema.optional(),
      }),
    };
  }
}
