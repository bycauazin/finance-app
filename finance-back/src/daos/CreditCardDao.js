import { BaseDao } from "./BaseDao.js";

/** Credit cards (no card number, CVV or bank credentials — ever). */
class CreditCardDao extends BaseDao {
  constructor() {
    super("creditCard");
  }

  list(userId, { includeInactive = false } = {}, options = {}) {
    return this.findAllOwned(userId, { where: includeInactive ? {} : { isActive: true }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }, options);
  }

  /** Active cards whose invoices are shown in the month starting at `monthDate`. */
  findActiveInMonth(userId, monthDate, options = {}) {
    return this.findAllOwned(userId, { where: { isActive: true, startMonth: { lte: monthDate } } }, options);
  }
}

export default new CreditCardDao();
