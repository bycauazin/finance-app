import { Router } from "express";
import HistoryController from "../controllers/HistoryController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = HistoryController;

router.get(routes.base, requireAuth, HistoryController.list());
router.post(routes.undo, requireAuth, forms.shared.ById.validate, HistoryController.undo());
router.post(routes.undoFrom, requireAuth, forms.shared.ById.validate, HistoryController.undoFrom());

export default router;
