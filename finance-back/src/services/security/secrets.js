import { createHmac } from "node:crypto";
import { env } from "../../config/env.js";

/**
 * Keys derived from AUTH_SECRET, one per use, so the same secret never plays
 * two roles. Changing AUTH_SECRET invalidates every password and token.
 */
const derive = (label) => createHmac("sha256", env.AUTH_SECRET).update(label).digest();

/** Mixed into Argon2 (the "pepper"): a stolen database alone cannot be cracked. */
export const PASSWORD_PEPPER = derive("finance:password-pepper:v1");

const TOKEN_KEY = derive("finance:token-hmac:v1");

/**
 * How random tokens (session cookie, e-mail links) are stored: HMAC-SHA256
 * with the server key, so the database never holds a usable token.
 * @param {string} token
 */
export function tokenDigest(token) {
  return createHmac("sha256", TOKEN_KEY).update(token).digest("hex");
}
