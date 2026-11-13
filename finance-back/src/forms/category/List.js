import { z } from "zod";
import { CATEGORY_KINDS } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { queryBoolean } from "../shared/schemas.js";

export default class List extends BaseForm {
  static get schemas() {
    return { query: z.object({ kind: z.enum(CATEGORY_KINDS).optional(), includeArchived: queryBoolean }) };
  }
}
