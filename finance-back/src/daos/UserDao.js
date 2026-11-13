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
}

export default new UserDao();
