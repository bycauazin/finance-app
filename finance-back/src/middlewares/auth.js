import { SESSION_COOKIE } from "../config/session.js";
import SessionService from "../services/security/SessionService.js";
import { DEMO_EMAIL } from "../shared/constants.js";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../shared/errors.js";

/**
 * Loads the session from the cookie (if any) into `req.auth`
 * (`{ sessionId, expiresAt, user }` or null). Never rejects by itself.
 */
export async function loadSession(req, _res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  req.auth = token ? await SessionService.validate(token) : null;
  next();
}

/** Rejects requests without a valid session (401). First step of every private route. */
export function requireAuth(req, _res, next) {
  if (!req.auth) return next(new UnauthorizedError());
  next();
}

/** Admins only (after requireAuth). Others get 404: the route's existence is not revealed. */
export function requireAdmin(req, _res, next) {
  if (req.auth?.user.role !== "ADMIN") return next(new NotFoundError("Rota não encontrada."));
  next();
}

/** Account settings that make no sense in the demonstration account (password, e-mail, 2FA, deleting it). */
export function blockDemo(req, _res, next) {
  if (req.auth?.user.email === DEMO_EMAIL) return next(new ForbiddenError("Isso não está disponível na conta de demonstração."));
  next();
}
