import { prisma } from "../database/prisma.js";

/** Users. Not user-owned (it *is* the owner), so it does not extend BaseDao. */
class UserDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  findById(id, options = {}) {
    return this.db(options).user.findUnique({ where: { id } });
  }

  /** Includes `passwordHash` — use only for authentication. */
  findByEmail(email, options = {}) {
    return this.db(options).user.findUnique({ where: { email } });
  }

  /** Creates the user together with default settings. */
  createWithSettings(data, options = {}) {
    return this.db(options).user.create({ data: { ...data, settings: { create: {} } } });
  }

  updateById(id, data, options = {}) {
    return this.db(options).user.update({ where: { id }, data });
  }

  /**
   * Accepts a two-step code only if its time step is newer than the last one
   * used (a code never works twice, even in two requests at once).
   * @returns {Promise<boolean>}
   */
  async advanceTwoFactorStep(id, step, options = {}) {
    const { count } = await this.db(options).user.updateMany({
      where: { id, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
      data: { twoFactorLastStep: step },
    });
    return count === 1;
  }

  /** Deletes the user; every table they own goes with it (ON DELETE CASCADE). */
  deleteById(id, options = {}) {
    return this.db(options).user.delete({ where: { id } });
  }
}

export default new UserDao();
