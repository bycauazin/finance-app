import MonthService from "../services/MonthService.js";
import { BaseController } from "./BaseController.js";

/** The monthly sheet and its lines. */
class MonthController extends BaseController {
  get routes() {
    return {
      range: "/months",
      month: "/months/:month",
      items: "/months/:month/items",
      item: "/month-items/:id",
      pay: "/month-items/:id/pay",
      unpay: "/month-items/:id/unpay",
      skip: "/month-items/:id/skip",
      unskip: "/month-items/:id/unskip",
      advances: "/month-items/:id/advances",
      advance: "/month-items/:id/advances/:advanceId",
    };
  }

  summaries() {
    return async (req, res) => {
      const { from, to } = req.validated.query;
      this.ok(res, await MonthService.summaries(this.userId(req), from, to));
    };
  }

  get() {
    return async (req, res) => this.ok(res, await MonthService.get(this.userId(req), req.validated.params.month));
  }

  createItem() {
    return async (req, res) => this.created(res, await MonthService.createItem(this.userId(req), req.validated.params.month, req.validated.body));
  }

  updateItem() {
    return async (req, res) => this.ok(res, await MonthService.updateItem(this.userId(req), req.validated.params.id, req.validated.body));
  }

  pay() {
    return async (req, res) => this.ok(res, await MonthService.pay(this.userId(req), req.validated.params.id, req.validated.body));
  }

  unpay() {
    return async (req, res) => this.ok(res, await MonthService.unpay(this.userId(req), req.validated.params.id));
  }

  skip() {
    return async (req, res) => this.ok(res, await MonthService.skip(this.userId(req), req.validated.params.id));
  }

  unskip() {
    return async (req, res) => this.ok(res, await MonthService.unskip(this.userId(req), req.validated.params.id));
  }

  addAdvance() {
    return async (req, res) => this.created(res, await MonthService.addAdvance(this.userId(req), req.validated.params.id, req.validated.body));
  }

  removeAdvance() {
    return async (req, res) => this.ok(res, await MonthService.removeAdvance(this.userId(req), req.validated.params.id, req.validated.params.advanceId));
  }

  removeItem() {
    return async (req, res) => {
      await MonthService.removeItem(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }
}

export default new MonthController();
