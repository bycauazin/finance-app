import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { idParams } from "../shared/schemas.js";
import { debtFields } from "./Create.js";

export default class Update extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object({
          person: debtFields.person.optional(),
          description: debtFields.description,
          amountCents: debtFields.amountCents.optional(),
          paidOutsideCents: debtFields.paidOutsideCents,
          dueDate: debtFields.dueDate,
        })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
