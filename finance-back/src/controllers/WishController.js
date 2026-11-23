import MonthService from "../services/MonthService.js";
import WishService from "../services/WishService.js";
import { BaseController } from "./BaseController.js";

class WishController extends BaseController {
  list() {
    return async (req, res) => {
      const userId = this.userId(req);
      const { leftCents } = await MonthService.leftThisMonth(userId);
      const { items, totals } = await WishService.list(userId, { leftCents });
      this.ok(res, items, { totals });
    };
  }

  create() {
    return async (req, res) => this.created(res, await WishService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await WishService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  setPurchased() {
    return async (req, res) => {
      const { params, body } = req.validated;
      this.ok(res, await WishService.setPurchased(this.userId(req), params.id, body.purchased));
    };
  }

  remove() {
    return async (req, res) => {
      await WishService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }
}

export default new WishController();
