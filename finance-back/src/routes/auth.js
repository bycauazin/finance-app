import { Router } from "express";
import AuthController from "../controllers/AuthController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
const { routes } = AuthController;

router.post(routes.login, forms.auth.Login.validate, AuthController.login());
router.post(routes.logout, AuthController.logout());
router.get(routes.me, requireAuth, AuthController.me());
router.patch(routes.profile, requireAuth, forms.auth.UpdateProfile.validate, AuthController.updateProfile());
router.put(routes.password, requireAuth, forms.auth.ChangePassword.validate, AuthController.changePassword());

export default router;
