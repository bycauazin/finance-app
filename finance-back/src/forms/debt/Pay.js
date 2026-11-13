import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, idParams, positiveCentsSchema } from "../shared/schemas.js";

/** Pays part (or all) of a debt: leaves the account as an expense of that month. */
export default class Pay extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        amountCents: positiveCentsSchema,
        date: civilDateSchema.optional(),
        accountId: z.uuid().nullable().optional(),
      }),
    };
  }
}
