import { Router } from "express";
import RecurringController from "../controllers/RecurringController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = RecurringController;
const { recurring } = forms;

router.get(routes.base, requireAuth, recurring.List.validate, RecurringController.list());
router.post(routes.base, requireAuth, recurring.Create.validate, RecurringController.create());
router.patch(routes.id, requireAuth, recurring.Update.validate, RecurringController.update());
router.post(routes.end, requireAuth, recurring.End.validate, RecurringController.end());

export default router;
