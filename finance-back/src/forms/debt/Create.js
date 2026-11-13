import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, nameSchema, nonNegativeCentsSchema, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.js";

export const debtFields = {
  person: nameSchema,
  description: optionalTextSchema(60),
  amountCents: positiveCentsSchema,
  /** Already paid before adding it to the app. */
  paidOutsideCents: nonNegativeCentsSchema.optional(),
  /** Optional deadline; null = pay when possible. */
  dueDate: civilDateSchema.nullable().optional(),
};

/** Money owed to a person. */
export default class Create extends BaseForm {
  static get schemas() {
    return {
      body: z
        .object(debtFields)
        .refine((d) => (d.paidOutsideCents ?? 0) <= d.amountCents, { path: ["paidOutsideCents"], error: "Não pode ser maior que o valor total." }),
    };
  }
}
