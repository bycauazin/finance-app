import { BaseDao } from "./BaseDao.js";

/** Money owed to people (friends, family), with optional deadline. */
class DebtDao extends BaseDao {
  constructor() {
    super("debt");
  }

  /** Debts with their payments and the month line of each payment. */
  listWithPayments(userId, options = {}) {
    return this.findAllOwned(
      userId,
      { include: { payments: { include: { monthItem: true }, orderBy: { createdAt: "asc" } } }, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }] },
      options,
    );
  }

  findWithPayments(userId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId }, include: { payments: { include: { monthItem: true }, orderBy: { createdAt: "asc" } } } });
  }
}

export default new DebtDao();
