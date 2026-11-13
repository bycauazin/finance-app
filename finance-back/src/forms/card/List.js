import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { queryBoolean } from "../shared/schemas.js";

export default class List extends BaseForm {
  static get schemas() {
    return { query: z.object({ includeInactive: queryBoolean }) };
  }
}
