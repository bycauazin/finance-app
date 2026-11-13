import { Router } from "express";
import LoanController from "../controllers/LoanController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = LoanController;
const { loan } = forms;

router.get(routes.base, requireAuth, LoanController.list());
router.post(routes.base, requireAuth, loan.Create.validate, LoanController.create());
router.get(routes.id, requireAuth, loan.ById.validate, LoanController.get());
router.patch(routes.id, requireAuth, loan.Update.validate, LoanController.update());
router.delete(routes.id, requireAuth, loan.ById.validate, LoanController.remove());

// Paying the last installments ahead of time (with discount)
router.post(routes.prepay, requireAuth, loan.Prepay.validate, LoanController.prepay());
router.delete(routes.prepayment, requireAuth, loan.PrepaymentById.validate, LoanController.removePrepayment());

export default router;
