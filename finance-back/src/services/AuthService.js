import LoginAttemptDao from "../daos/LoginAttemptDao.js";
import UserDao from "../daos/UserDao.js";
import { withTransaction } from "../database/transaction.js";
import { AppError, RateLimitError, ValidationError } from "../shared/errors.js";
import { LOGIN_MAX_FAILURES_PER_EMAIL, LOGIN_MAX_FAILURES_PER_IP, LOGIN_WINDOW_MINUTES } from "../shared/constants.js";
import { todayIn, yearMonthOf } from "../utils/dateUtils.js";
import AuditService from "./AuditService.js";
import PasswordService from "./security/PasswordService.js";
import SessionService from "./security/SessionService.js";

const invalidCredentials = () => new AppError("INVALID_CREDENTIALS", "E-mail ou senha incorretos.", 401);

class AuthService {
  /** Fields safe to send to the client. */
  toPublicUser(user) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      onboardingCompletedAt: user.onboardingCompletedAt,
      /** Month the user started using the app: reports start here (no history before it). */
      startMonth: user.createdAt ? yearMonthOf(todayIn(undefined, user.createdAt)) : null,
      /** Budget goals (% of income) and emergency reserve goal (months). */
      budget: {
        needsPct: user.budgetNeedsPct ?? 50,
        wantsPct: user.budgetWantsPct ?? 30,
        savingsPct: user.budgetSavingsPct ?? 20,
        reserveGoalMonths: user.reserveGoalMonths ?? 6,
      },
    };
  }

  /** Throws 429 after too many failures for this e-mail or IP in the window. */
  async assertNotRateLimited(email, ipAddress) {
    const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60_000);
    const [byEmail, byIp] = await Promise.all([
      LoginAttemptDao.countFailuresByIdentifier(email, since),
      ipAddress ? LoginAttemptDao.countFailuresByIp(ipAddress, since) : 0,
    ]);
    if (byEmail >= LOGIN_MAX_FAILURES_PER_EMAIL || byIp >= LOGIN_MAX_FAILURES_PER_IP) {
      throw new RateLimitError(`Muitas tentativas de login. Aguarde ${LOGIN_WINDOW_MINUTES} minutos e tente novamente.`, LOGIN_WINDOW_MINUTES * 60);
    }
  }

  async recordAttempt(email, ipAddress, success) {
    await LoginAttemptDao.create({ identifier: email, ipAddress, success });
    // Housekeeping: attempts older than a day are no longer useful.
    if (Math.random() < 0.05) await LoginAttemptDao.deleteOlderThan(new Date(Date.now() - 86_400_000));
  }

  /**
   * @param {{ email: string, password: string }} credentials (validated)
   * @param {{ ipAddress?: string | null, userAgent?: string | null }} meta
   */
  async login({ email, password }, meta) {
    const ipAddress = meta.ipAddress ?? null;
    await this.assertNotRateLimited(email, ipAddress);

    const user = await UserDao.findByEmail(email);
    const valid = user
      ? await PasswordService.verify(user.passwordHash, password)
      : (await PasswordService.verify(await PasswordService.dummyHash(), password), false);

    if (!user || !valid) {
      await this.recordAttempt(email, ipAddress, false);
      throw invalidCredentials();
    }
    await this.recordAttempt(email, ipAddress, true);
    const session = await SessionService.create(user.id, meta);
    return { ...session, user: this.toPublicUser(user) };
  }

  logout(sessionId) {
    return SessionService.invalidate(sessionId);
  }

  async updateProfile(userId, { name, onboardingCompleted, budget }) {
    const data = {};
    if (name !== undefined) data.name = name;
    if (onboardingCompleted !== undefined) data.onboardingCompletedAt = onboardingCompleted ? new Date() : null;
    if (budget) {
      Object.assign(data, { budgetNeedsPct: budget.needsPct, budgetWantsPct: budget.wantsPct, budgetSavingsPct: budget.savingsPct, reserveGoalMonths: budget.reserveGoalMonths });
    }
    return this.toPublicUser(await UserDao.updateById(userId, data));
  }

  /** Changes the password and signs out every other device. */
  async changePassword({ userId, sessionId, currentPassword, newPassword }) {
    const user = await UserDao.findById(userId);
    if (!(await PasswordService.verify(user.passwordHash, currentPassword))) {
      throw new ValidationError("Senha atual incorreta.", { currentPassword: "Senha atual incorreta." });
    }
    const passwordHash = await PasswordService.hash(newPassword);
    await withTransaction(async (tx) => {
      await UserDao.updateById(userId, { passwordHash }, { tx });
      await AuditService.record({ userId, action: "auth.password_changed", entityType: "user", entityId: userId }, { tx });
    });
    const otherSessionsSignedOut = await SessionService.invalidateUser(userId, sessionId);
    return { otherSessionsSignedOut };
  }
}

export default new AuthService();
