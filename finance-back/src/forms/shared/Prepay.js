import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, idParams, positiveCentsSchema } from "./schemas.js";

/**
 * Pays the last `count` open installments ahead of time (card purchase or
 * loan). `paidCents` is what was actually paid; the discount is what the
 * installments were worth minus that.
 */
export default class Prepay extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({
        count: z.number().int().min(1, { error: "Escolha pelo menos 1 parcela." }).max(480),
        paidCents: positiveCentsSchema,
        date: civilDateSchema.optional(),
        // Loans only: account the money left from (null = no account).
        accountId: z.uuid().nullable().optional(),
      }),
    };
  }
}
