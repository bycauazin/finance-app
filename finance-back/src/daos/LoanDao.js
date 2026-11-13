import { BaseDao } from "./BaseDao.js";

/** Loans paid in monthly installments. */
class LoanDao extends BaseDao {
  constructor() {
    super("loan");
  }

  list(userId, options = {}) {
    return this.findAllOwned(userId, { orderBy: [{ firstMonth: "asc" }, { name: "asc" }] }, options);
  }

  /** Loans that started on or before `monthDate` (callers filter those already finished). */
  listStartedBy(userId, monthDate, options = {}) {
    return this.findAllOwned(userId, { where: { firstMonth: { lte: monthDate } } }, options);
  }
}

export default new LoanDao();
