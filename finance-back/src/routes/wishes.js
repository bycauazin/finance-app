import { Router } from "express";
import WishController from "../controllers/WishController.js";
import ById from "../forms/shared/ById.js";
import { CreateWish, SetWishPurchased, UpdateWish } from "../forms/wishes.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

router.get("/wishes", requireAuth, WishController.list());
router.post("/wishes", requireAuth, CreateWish.validate, WishController.create());
router.patch("/wishes/:id", requireAuth, UpdateWish.validate, WishController.update());
router.patch("/wishes/:id/purchased", requireAuth, SetWishPurchased.validate, WishController.setPurchased());
router.delete("/wishes/:id", requireAuth, ById.validate, WishController.remove());

export default router;
