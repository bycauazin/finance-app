import { BaseDao } from "./BaseDao.js";

/** Prepayments come with every loan: they remove the last installments. */
const WITH_PREPAYMENTS = { prepayments: { orderBy: { fromNumber: "asc" } } };

/** Loans paid in monthly installments. */
class LoanDao extends BaseDao {
  constructor() {
    super("loan");
  }

  findOwned(userId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId }, include: WITH_PREPAYMENTS });
  }

  list(userId, options = {}) {
    return this.findAllOwned(userId, { include: WITH_PREPAYMENTS, orderBy: [{ firstMonth: "asc" }, { name: "asc" }] }, options);
  }

  /** Loans that started on or before `monthDate` (callers filter those already finished). */
  listStartedBy(userId, monthDate, options = {}) {
    return this.findAllOwned(userId, { where: { firstMonth: { lte: monthDate } }, include: WITH_PREPAYMENTS }, options);
  }
}

export default new LoanDao();
