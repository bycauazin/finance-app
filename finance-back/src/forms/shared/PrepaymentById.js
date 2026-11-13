import { z } from "zod";
import { BaseForm } from "../BaseForm.js";

/** Route params `{ id, prepaymentId }`: undoing a prepayment. */
export default class PrepaymentById extends BaseForm {
  static get schemas() {
    return { params: z.object({ id: z.uuid(), prepaymentId: z.uuid() }) };
  }
}
