import LoanService from "../services/LoanService.js";
import { BaseController } from "./BaseController.js";

/** Loans paid in monthly installments. */
class LoanController extends BaseController {
  get routes() {
    return { base: "/loans", id: "/loans/:id", prepay: "/loans/:id/prepay", prepayment: "/loans/:id/prepayments/:prepaymentId" };
  }

  list() {
    return async (req, res) => this.ok(res, await LoanService.list(this.userId(req)));
  }

  get() {
    return async (req, res) => this.ok(res, await LoanService.get(this.userId(req), req.validated.params.id));
  }

  create() {
    return async (req, res) => this.created(res, await LoanService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await LoanService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  remove() {
    return async (req, res) => {
      await LoanService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  prepay() {
    return async (req, res) => this.created(res, await LoanService.prepay(this.userId(req), req.validated.params.id, req.validated.body));
  }

  removePrepayment() {
    return async (req, res) => {
      const { id, prepaymentId } = req.validated.params;
      this.ok(res, await LoanService.removePrepayment(this.userId(req), id, prepaymentId));
    };
  }
}

export default new LoanController();
