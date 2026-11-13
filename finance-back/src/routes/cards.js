import { Router } from "express";
import CardController from "../controllers/CardController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = CardController;
const { card } = forms;

router.get(routes.base, requireAuth, card.List.validate, CardController.list());
router.post(routes.base, requireAuth, card.Create.validate, CardController.create());
router.get(routes.id, requireAuth, card.ById.validate, CardController.get());
router.patch(routes.id, requireAuth, card.Update.validate, CardController.update());
router.delete(routes.id, requireAuth, card.ById.validate, CardController.remove());

router.post(routes.purchases, requireAuth, card.CreatePurchase.validate, CardController.createPurchase());
router.patch(routes.purchase, requireAuth, card.UpdatePurchase.validate, CardController.updatePurchase());
router.delete(routes.purchase, requireAuth, card.ById.validate, CardController.removePurchase());

// Paying the last installments ahead of time (with discount)
router.post(routes.prepay, requireAuth, card.Prepay.validate, CardController.prepay());
router.delete(routes.prepayment, requireAuth, card.PrepaymentById.validate, CardController.removePrepayment());

export default router;
