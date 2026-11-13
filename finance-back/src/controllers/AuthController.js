import { SESSION_COOKIE, sessionCookieOptions } from "../config/session.js";
import AuthService from "../services/AuthService.js";
import { BaseController } from "./BaseController.js";

class AuthController extends BaseController {
  get routes() {
    return { login: "/auth/login", logout: "/auth/logout", me: "/auth/me", profile: "/me", password: "/me/password" };
  }

  login() {
    return async (req, res) => {
      const { token, expiresAt, user } = await AuthService.login(req.validated.body, {
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
      });
      res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions, expires: expiresAt });
      this.ok(res, { user });
    };
  }

  logout() {
    return async (req, res) => {
      if (req.auth) await AuthService.logout(req.auth.sessionId);
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
      this.noContent(res);
    };
  }

  me() {
    return (req, res) => this.ok(res, { user: AuthService.toPublicUser(req.auth.user) });
  }

  updateProfile() {
    return async (req, res) => {
      this.ok(res, { user: await AuthService.updateProfile(this.userId(req), req.validated.body) });
    };
  }

  changePassword() {
    return async (req, res) => {
      const result = await AuthService.changePassword({ userId: this.userId(req), sessionId: req.auth.sessionId, ...req.validated.body });
      this.ok(res, result);
    };
  }
}

export default new AuthController();
