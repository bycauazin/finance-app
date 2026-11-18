import { Router } from "express";
import MonthController from "../controllers/MonthController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = MonthController;
const { month } = forms;

// The sheet
router.get(routes.range, requireAuth, month.Range.validate, MonthController.summaries());
router.get(routes.month, requireAuth, month.Get.validate, MonthController.get());
router.post(routes.items, requireAuth, month.CreateItem.validate, MonthController.createItem());

// Its lines
router.patch(routes.item, requireAuth, month.UpdateItem.validate, MonthController.updateItem());
router.delete(routes.item, requireAuth, month.ById.validate, MonthController.removeItem());
router.post(routes.pay, requireAuth, month.PayItem.validate, MonthController.pay());
router.post(routes.unpay, requireAuth, month.ById.validate, MonthController.unpay());
router.post(routes.skip, requireAuth, month.ById.validate, MonthController.skip());
router.post(routes.unskip, requireAuth, month.ById.validate, MonthController.unskip());

// Card invoice paid ahead in parts
router.post(routes.advances, requireAuth, month.Advance.validate, MonthController.addAdvance());
router.delete(routes.advance, requireAuth, month.AdvanceById.validate, MonthController.removeAdvance());

export default router;
