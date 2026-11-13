import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, idParams, nonNegativeCentsSchema } from "../shared/schemas.js";

export default class PayItem extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        paidAt: civilDateSchema.optional(),
        // Omitted = primary account; null = do not move any balance.
        accountId: z.uuid().nullable().optional(),
        // Actual amount paid, when different from the planned one.
        amountCents: nonNegativeCentsSchema.optional(),
      }),
    };
  }
}
