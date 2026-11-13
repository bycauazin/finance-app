import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { idParams, yearMonthSchema } from "../shared/schemas.js";

/** fromMonth is the first month *without* the item. */
export default class End extends BaseForm {
  static get schemas() {
    return { params: idParams, body: z.object({ fromMonth: yearMonthSchema }) };
  }
}
