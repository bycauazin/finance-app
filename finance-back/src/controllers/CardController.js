import CardService from "../services/CardService.js";
import { BaseController } from "./BaseController.js";

/** Credit cards and their installment purchases. */
class CardController extends BaseController {
  get routes() {
    return {
      base: "/cards",
      id: "/cards/:id",
      purchases: "/cards/:id/purchases",
      purchase: "/card-purchases/:id",
      prepay: "/card-purchases/:id/prepay",
      prepayment: "/card-purchases/:id/prepayments/:prepaymentId",
    };
  }

  list() {
    return async (req, res) => this.ok(res, await CardService.list(this.userId(req), req.validated.query));
  }

  get() {
    return async (req, res) => this.ok(res, await CardService.get(this.userId(req), req.validated.params.id));
  }

  create() {
    return async (req, res) => this.created(res, await CardService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await CardService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  remove() {
    return async (req, res) => {
      await CardService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  createPurchase() {
    return async (req, res) => this.created(res, await CardService.createPurchase(this.userId(req), req.validated.params.id, req.validated.body));
  }

  updatePurchase() {
    return async (req, res) => this.ok(res, await CardService.updatePurchase(this.userId(req), req.validated.params.id, req.validated.body));
  }

  removePurchase() {
    return async (req, res) => {
      await CardService.removePurchase(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  prepay() {
    return async (req, res) => this.created(res, await CardService.prepayPurchase(this.userId(req), req.validated.params.id, req.validated.body));
  }

  removePrepayment() {
    return async (req, res) => {
      const { id, prepaymentId } = req.validated.params;
      this.ok(res, await CardService.removePrepayment(this.userId(req), id, prepaymentId));
    };
  }
}

export default new CardController();
