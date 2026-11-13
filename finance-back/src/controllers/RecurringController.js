import RecurringService from "../services/RecurringService.js";
import { BaseController } from "./BaseController.js";

/** Fixed bills and salary ("Contas fixas"). */
class RecurringController extends BaseController {
  get routes() {
    return { base: "/recurring", id: "/recurring/:id", end: "/recurring/:id/end" };
  }

  list() {
    return async (req, res) => this.ok(res, await RecurringService.list(this.userId(req), req.validated.query));
  }

  create() {
    return async (req, res) => this.created(res, await RecurringService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await RecurringService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  end() {
    return async (req, res) => {
      const rule = await RecurringService.end(this.userId(req), req.validated.params.id, req.validated.body.fromMonth);
      this.ok(res, rule, { deleted: rule === null });
    };
  }
}

export default new RecurringController();
