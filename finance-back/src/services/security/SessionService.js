import { randomBytes } from "node:crypto";
import SessionDao from "../../daos/SessionDao.js";
import { SESSION_RENEW_THRESHOLD_DAYS, SESSION_TTL_DAYS } from "../../shared/constants.js";
import { tokenDigest } from "./secrets.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @typedef {{ id: string, email: string, name: string, role: "ADMIN" | "USER", onboardingCompletedAt: Date | null }} SessionUser
 * @typedef {{ sessionId: string, expiresAt: Date, user: SessionUser }} ValidatedSession
 */

class SessionService {
  /** 256 bits of randomness, URL-safe. The raw value only ever lives in the cookie. */
  generateToken() {
    return randomBytes(32).toString("base64url");
  }

  /**
   * Sessions are stored by an HMAC of the token (keyed by AUTH_SECRET), so a
   * database leak does not expose live tokens.
   */
  hashToken(token) {
    return tokenDigest(token);
  }

  /** @param {string} userId @param {{ userAgent?: string | null, ipAddress?: string | null }} [meta] */
  async create(userId, meta = {}) {
    const token = this.generateToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * DAY_MS);
    await SessionDao.create({
      id: this.hashToken(token),
      userId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 512) ?? null,
      ipAddress: meta.ipAddress ?? null,
    });
    return { token, expiresAt };
  }

  /**
   * Validates a raw token against the database on every request. Expired
   * sessions are deleted; sessions close to expiring are extended.
   * @returns {Promise<ValidatedSession | null>}
   */
  async validate(token) {
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const sessionId = this.hashToken(token);
    const session = await SessionDao.findWithUser(sessionId);
    if (!session) return null;

    const now = Date.now();
    if (session.expiresAt.getTime() <= now) {
      await SessionDao.deleteById(sessionId);
      return null;
    }
    let expiresAt = session.expiresAt;
    if (expiresAt.getTime() - now < SESSION_RENEW_THRESHOLD_DAYS * DAY_MS) {
      expiresAt = new Date(now + SESSION_TTL_DAYS * DAY_MS);
      await SessionDao.extend(sessionId, expiresAt);
    }
    return { sessionId, expiresAt, user: session.user };
  }

  invalidate(sessionId) {
    return SessionDao.deleteById(sessionId);
  }

  /** Signs the user out everywhere, optionally keeping one session. Returns the count. */
  invalidateUser(userId, exceptSessionId) {
    return SessionDao.deleteByUser(userId, exceptSessionId);
  }
}

export default new SessionService();
