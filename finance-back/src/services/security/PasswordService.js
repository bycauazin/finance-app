import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with OWASP-recommended parameters:
// 19 MiB memory, 2 iterations, parallelism 1.
const ARGON2_OPTIONS = Object.freeze({ memoryCost: 19_456, timeCost: 2, parallelism: 1, outputLen: 32 });

class PasswordService {
  /** @param {string} password */
  hash(password) {
    return hash(password, ARGON2_OPTIONS);
  }

  /** @param {string} passwordHash @param {string} password */
  async verify(passwordHash, password) {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Hash verified when the e-mail does not exist, so "unknown user" and
   * "wrong password" take comparable time (no user enumeration by timing).
   */
  dummyHash() {
    this._dummy ??= this.hash(crypto.randomUUID());
    return this._dummy;
  }
}

export default new PasswordService();
