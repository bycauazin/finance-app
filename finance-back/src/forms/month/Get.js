import { BaseForm } from "../BaseForm.js";
import { monthParams } from "../shared/schemas.js";

export default class Get extends BaseForm {
  static get schemas() {
    return { params: monthParams };
  }
}
