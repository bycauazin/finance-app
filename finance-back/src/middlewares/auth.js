import { SESSION_COOKIE } from "../config/session.js";
import SessionService from "../services/security/SessionService.js";
import { UnauthorizedError } from "../shared/errors.js";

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
