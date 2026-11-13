import { z } from "zod";
import { BaseForm } from "../BaseForm.js";

export default class List extends BaseForm {
  static get schemas() {
    return { query: z.object({ status: z.enum(["active", "all"]).default("active") }) };
  }
}
