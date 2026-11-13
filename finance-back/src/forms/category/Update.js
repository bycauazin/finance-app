import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { colorSchema, iconSchema, idParams, nameSchema } from "../shared/schemas.js";

// Kind and parent are fixed after creation: changing them would silently
// reclassify past records.
export default class Update extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object({
          name: nameSchema.optional(),
          color: colorSchema.optional(),
          icon: iconSchema.optional(),
          isArchived: z.boolean().optional(),
          sortOrder: z.number().int().min(0).max(10_000).optional(),
        })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
