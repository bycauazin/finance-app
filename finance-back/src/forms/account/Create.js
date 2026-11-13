import { z } from "zod";
import { ACCOUNT_TYPES } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { centsSchema, civilDateSchema, colorSchema, iconSchema, nameSchema, optionalTextSchema } from "../shared/schemas.js";

export const accountFields = {
  name: nameSchema,
  institution: optionalTextSchema(60),
  type: z.enum(ACCOUNT_TYPES, { error: "Tipo de conta inválido." }),
  // May be negative (e.g. overdraft on the reference date).
  initialBalanceCents: centsSchema,
  initialBalanceDate: civilDateSchema,
  color: colorSchema,
  icon: iconSchema,
  isPrimary: z.boolean().optional(),
};

export default class Create extends BaseForm {
  static get schemas() {
    return { body: z.object(accountFields) };
  }
}
