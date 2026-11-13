import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, idParams, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.js";

/** Benefit credit (Caju…): the amount the user received, typed by hand. */
export default class BenefitCredit extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        amountCents: positiveCentsSchema,
        date: civilDateSchema.optional(),
        description: optionalTextSchema(60),
      }),
    };
  }
}
