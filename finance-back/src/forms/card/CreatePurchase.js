import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { civilDateSchema, colorSchema, iconSchema, idParams, nameSchema, optionalTextSchema, positiveCentsSchema, yearMonthSchema } from "../shared/schemas.js";

export const purchaseFields = {
  description: nameSchema,
  totalCents: positiveCentsSchema,
  installmentCount: z.number({ error: "Informe as parcelas." }).int().min(1, { error: "De 1 a 72 parcelas." }).max(72, { error: "De 1 a 72 parcelas." }),
  purchaseDate: civilDateSchema,
  /** Invoice of the first installment. Omitted = computed from the purchase date and the card's closing day. */
  firstMonth: yearMonthSchema.optional(),
  icon: iconSchema,
  color: colorSchema,
  notes: optionalTextSchema(500),
  categoryId: z.uuid({ error: "Categoria inválida." }).nullable().optional(),
};

const enoughCents = (d) => d.totalCents === undefined || d.installmentCount === undefined || d.totalCents >= d.installmentCount;

/** An installment purchase on a card (params.id = card). */
export default class CreatePurchase extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z.object({ ...purchaseFields, wishId: z.uuid().optional() }).refine(enoughCents, { path: ["totalCents"], error: "Cada parcela precisa ter pelo menos 1 centavo." }),
    };
  }
}

export { enoughCents };
