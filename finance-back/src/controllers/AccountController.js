import AccountService from "../services/AccountService.js";
import { BaseController } from "./BaseController.js";

class AccountController extends BaseController {
  get routes() {
    return {
      base: "/accounts",
      id: "/accounts/:id",
      transfer: "/accounts/transfer",
      adjust: "/accounts/:id/adjust",
      benefitCredit: "/accounts/:id/benefit-credit",
      entries: "/accounts/:id/entries",
      entry: "/account-entries/:id",
    };
  }

  list() {
    return async (req, res) => {
      const { items, totals } = await AccountService.list(this.userId(req), req.validated.query);
      this.ok(res, items, totals);
    };
  }

  get() {
    return async (req, res) => this.ok(res, await AccountService.get(this.userId(req), req.validated.params.id));
  }

  create() {
    return async (req, res) => this.created(res, await AccountService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await AccountService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  transfer() {
    return async (req, res) => this.created(res, await AccountService.transfer(this.userId(req), req.validated.body));
  }

  adjust() {
    return async (req, res) => this.ok(res, await AccountService.adjust(this.userId(req), req.validated.params.id, req.validated.body));
  }

  benefitCredit() {
    return async (req, res) => this.ok(res, await AccountService.creditBenefit(this.userId(req), req.validated.params.id, req.validated.body));
  }

  entries() {
    return async (req, res) => this.ok(res, await AccountService.entries(this.userId(req), req.validated.params.id, req.validated.query));
  }

  removeEntry() {
    return async (req, res) => {
      await AccountService.removeEntry(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  remove() {
    return async (req, res) => {
      await AccountService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }
}

export default new AccountController();
