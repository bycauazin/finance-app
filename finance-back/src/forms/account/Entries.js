import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { idParams } from "../shared/schemas.js";

export default class Entries extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }),
    };
  }
}
