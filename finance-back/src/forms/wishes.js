import { z } from "zod";
import { BaseForm } from "./BaseForm.js";
import { idParams, nameSchema, positiveCentsSchema } from "./shared/schemas.js";

const wishFields = z.object({
  name: nameSchema,
  categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"], { error: "Escolha uma prioridade." }),
  estimatedCents: positiveCentsSchema.nullable().optional(),
});

export class CreateWish extends BaseForm {
  static get schemas() {
    return { body: wishFields };
  }
}

export class UpdateWish extends BaseForm {
  static get schemas() {
    return { params: idParams, body: wishFields.partial() };
  }
}

export class SetWishPurchased extends BaseForm {
  static get schemas() {
    return { params: idParams, body: z.object({ purchased: z.boolean() }) };
  }
}
