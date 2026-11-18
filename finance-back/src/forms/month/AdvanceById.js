import { z } from "zod";
import { BaseForm } from "../BaseForm.js";

/** Route params `{ id, advanceId }`: undoing an invoice advance. */
export default class AdvanceById extends BaseForm {
  static get schemas() {
    return { params: z.object({ id: z.uuid(), advanceId: z.uuid() }) };
  }
}
