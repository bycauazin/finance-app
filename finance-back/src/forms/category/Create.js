import { z } from "zod";
import { CATEGORY_KINDS } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { colorSchema, iconSchema, nameSchema } from "../shared/schemas.js";

export default class Create extends BaseForm {
  static get schemas() {
    return {
      body: z.object({
        kind: z.enum(CATEGORY_KINDS, { error: "Tipo inválido." }),
        name: nameSchema,
        color: colorSchema,
        icon: iconSchema,
        parentId: z.uuid({ error: "Categoria pai inválida." }).nullable().optional(),
      }),
    };
  }
}
