import { BaseDao } from "./BaseDao.js";

/** Installments paid ahead of time (card purchases and loans). */
class PrepaymentDao extends BaseDao {
  constructor() {
    super("installmentPrepayment");
  }

  findByMonthItem(userId, monthItemId, options = {}) {
    return this.model(options).findFirst({ where: { userId, monthItemId } });
  }

  /** The most recent one covers the lowest numbers: only it can be undone. */
  latestFor(userId, where, options = {}) {
    return this.model(options).findFirst({ where: { ...where, userId }, orderBy: { fromNumber: "asc" } });
  }
}

export default new PrepaymentDao();
