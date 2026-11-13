import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { idParams } from "../shared/schemas.js";
import { enoughCents, purchaseFields } from "./CreatePurchase.js";

export default class UpdatePurchase extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .object(purchaseFields)
        .partial()
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." })
        .refine(enoughCents, { path: ["totalCents"], error: "Cada parcela precisa ter pelo menos 1 centavo." }),
    };
  }
}
