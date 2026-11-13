import { BaseDao } from "./BaseDao.js";

/** Financial accounts ("Meu dinheiro"). */
class AccountDao extends BaseDao {
  constructor() {
    super("financialAccount");
  }

  list(userId, { includeInactive = false } = {}, options = {}) {
    return this.findAllOwned(
      userId,
      { where: includeInactive ? {} : { isActive: true }, orderBy: [{ isActive: "desc" }, { isPrimary: "desc" }, { name: "asc" }] },
      options,
    );
  }

  findActive(userId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId, isActive: true }, select: { id: true } });
  }

  findPrimaryActive(userId, options = {}) {
    return this.model(options).findFirst({ where: { userId, isPrimary: true, isActive: true }, select: { id: true } });
  }

  /** Clears the primary flag on every account of the user except `exceptId`. */
  clearPrimary(userId, exceptId, options = {}) {
    return this.updateManyOwned(userId, { isPrimary: true, ...(exceptId ? { id: { not: exceptId } } : {}) }, { isPrimary: false }, options);
  }
}

export default new AccountDao();
