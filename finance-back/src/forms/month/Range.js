import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { yearMonthSchema } from "../shared/schemas.js";

export default class Range extends BaseForm {
  static get schemas() {
    return {
      query: z
        .object({ from: yearMonthSchema, to: yearMonthSchema })
        .refine((d) => d.from <= d.to, { path: ["to"], error: "O mês final deve ser depois do inicial." }),
    };
  }
}
