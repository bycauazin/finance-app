import DebtService from "../services/DebtService.js";
import { BaseController } from "./BaseController.js";

/** Money owed to people, with optional deadline. */
class DebtController extends BaseController {
  get routes() {
    return { base: "/debts", id: "/debts/:id", payments: "/debts/:id/payments", payment: "/debt-payments/:id" };
  }

  list() {
    return async (req, res) => {
      const { items, totals } = await DebtService.list(this.userId(req));
      this.ok(res, items, { totals });
    };
  }

  create() {
    return async (req, res) => this.created(res, await DebtService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await DebtService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  remove() {
    return async (req, res) => {
      await DebtService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  pay() {
    return async (req, res) => this.created(res, await DebtService.pay(this.userId(req), req.validated.params.id, req.validated.body));
  }

  removePayment() {
    return async (req, res) => {
      await DebtService.removePayment(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }
}

export default new DebtController();
