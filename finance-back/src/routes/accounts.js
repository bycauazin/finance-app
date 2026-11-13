import { Router } from "express";
import AccountController from "../controllers/AccountController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = AccountController;
const { account } = forms;

router.get(routes.base, requireAuth, account.List.validate, AccountController.list());
router.post(routes.base, requireAuth, account.Create.validate, AccountController.create());
// Before /accounts/:id so "transfer" is not read as an id.
router.post(routes.transfer, requireAuth, account.Transfer.validate, AccountController.transfer());
router.get(routes.id, requireAuth, account.ById.validate, AccountController.get());
router.patch(routes.id, requireAuth, account.Update.validate, AccountController.update());
router.delete(routes.id, requireAuth, account.ById.validate, AccountController.remove());

// Money movements
router.post(routes.adjust, requireAuth, account.Adjust.validate, AccountController.adjust());
router.post(routes.benefitCredit, requireAuth, account.BenefitCredit.validate, AccountController.benefitCredit());
router.get(routes.entries, requireAuth, account.Entries.validate, AccountController.entries());
router.delete(routes.entry, requireAuth, account.ById.validate, AccountController.removeEntry());

export default router;
