import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { colorSchema, iconSchema, nameSchema, positiveCentsSchema, yearMonthSchema } from "../shared/schemas.js";

export const daySchema = z.number({ error: "Informe o dia." }).int().min(1, { error: "Dia entre 1 e 31." }).max(31, { error: "Dia entre 1 e 31." });

export const cardFields = {
  name: nameSchema,
  icon: iconSchema,
  color: colorSchema,
  closingDay: daySchema,
  dueDay: daySchema,
  limitCents: positiveCentsSchema.nullable().optional(),
  /** First invoice shown in the sheet (default: current month). */
  startMonth: yearMonthSchema.optional(),
};

/** A credit card: name, closing and due days. Never the card number. */
export default class Create extends BaseForm {
  static get schemas() {
    return { body: z.object(cardFields) };
  }
}
