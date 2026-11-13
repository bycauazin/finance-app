import { Router } from "express";
import DebtController from "../controllers/DebtController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = DebtController;
const { debt } = forms;

router.get(routes.base, requireAuth, DebtController.list());
router.post(routes.base, requireAuth, debt.Create.validate, DebtController.create());
router.patch(routes.id, requireAuth, debt.Update.validate, DebtController.update());
router.delete(routes.id, requireAuth, debt.ById.validate, DebtController.remove());
router.post(routes.payments, requireAuth, debt.Pay.validate, DebtController.pay());
router.delete(routes.payment, requireAuth, debt.ById.validate, DebtController.removePayment());

export default router;
