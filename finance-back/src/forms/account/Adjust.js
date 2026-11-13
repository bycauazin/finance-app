import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { centsSchema, civilDateSchema, idParams, optionalTextSchema } from "../shared/schemas.js";

/** "The real balance is X": the difference becomes an adjustment entry. */
export default class Adjust extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        balanceCents: centsSchema,
        date: civilDateSchema.optional(),
        description: optionalTextSchema(120).transform((v) => v ?? undefined),
      }),
    };
  }
}
