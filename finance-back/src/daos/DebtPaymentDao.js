import { BaseDao } from "./BaseDao.js";

/** Payments of debts; the money movement is the linked month line. */
class DebtPaymentDao extends BaseDao {
  constructor() {
    super("debtPayment");
  }

  findWithItem(userId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId }, include: { monthItem: true } });
  }
}

export default new DebtPaymentDao();
