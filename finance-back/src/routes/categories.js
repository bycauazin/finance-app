import { Router } from "express";
import CategoryController from "../controllers/CategoryController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = CategoryController;
const { category } = forms;

router.get(routes.base, requireAuth, category.List.validate, CategoryController.list());
router.post(routes.base, requireAuth, category.Create.validate, CategoryController.create());
router.patch(routes.id, requireAuth, category.Update.validate, CategoryController.update());
router.delete(routes.id, requireAuth, category.ById.validate, CategoryController.remove());

export default router;
