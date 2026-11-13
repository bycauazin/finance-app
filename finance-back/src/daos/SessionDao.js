import { prisma } from "../database/prisma.js";

const SESSION_USER_FIELDS = {
  id: true,
  email: true,
  name: true,
  role: true,
  onboardingCompletedAt: true,
  createdAt: true,
  budgetNeedsPct: true,
  budgetWantsPct: true,
  budgetSavingsPct: true,
  reserveGoalMonths: true,
};

/** Server-side sessions, stored by token hash. */
class SessionDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  create(data, options = {}) {
    return this.db(options).session.create({ data });
  }

  /** Session with the safe user fields (never the password hash). */
  findWithUser(id, options = {}) {
    return this.db(options).session.findUnique({
      where: { id },
      select: { id: true, expiresAt: true, user: { select: SESSION_USER_FIELDS } },
    });
  }

  extend(id, expiresAt, options = {}) {
    return this.db(options).session.update({ where: { id }, data: { expiresAt, lastSeenAt: new Date() } });
  }

  deleteById(id, options = {}) {
    return this.db(options).session.deleteMany({ where: { id } });
  }

  /** Deletes all sessions of a user, optionally keeping one. Returns the count. */
  async deleteByUser(userId, exceptId, options = {}) {
    const { count } = await this.db(options).session.deleteMany({
      where: { userId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    return count;
  }
}

export default new SessionDao();
