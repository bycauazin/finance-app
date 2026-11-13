import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { idParams } from "../shared/schemas.js";
import { loanFields } from "./Create.js";

export default class Update extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object(loanFields)
        .partial()
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
