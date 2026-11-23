import { BaseDao } from "./BaseDao.js";

/** Lines of the monthly sheet. */
class MonthItemDao extends BaseDao {
  constructor() {
    super("monthItem");
  }

  listByMonth(userId, monthDate, options = {}) {
    return this.findAllOwned(userId, { where: { month: monthDate } }, options);
  }

  listInRange(userId, fromDate, toDate, options = {}) {
    return this.findAllOwned(userId, { where: { month: { gte: fromDate, lte: toDate } } }, options);
  }

  /** Bills still pending in months before `monthDate`. */
  listOpenBillsBefore(userId, monthDate, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { kind: "EXPENSE", status: "PENDING", month: { lt: monthDate } }, orderBy: [{ month: "asc" }, { name: "asc" }] },
      options,
    );
  }

  /**
   * Inserts occurrences, skipping those that already exist — the unique key
   * (recurring_item_id, month) makes this idempotent.
   */
  createOccurrences(rows, options = {}) {
    return this.model(options).createMany({ data: rows, skipDuplicates: true });
  }

  /** Pending occurrences of a rule from `fromDate` on that still follow the rule. */
  listFollowingOccurrences(userId, recurringItemId, fromDate, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { recurringItemId, month: { gte: fromDate }, status: "PENDING", isOverridden: false }, select: { id: true, month: true } },
      options,
    );
  }

  /** Re-points occurrences from `fromDate` on to another rule. */
  moveOccurrences(userId, fromRuleId, toRuleId, fromDate, options = {}) {
    return this.updateManyOwned(userId, { recurringItemId: fromRuleId, month: { gte: fromDate } }, { recurringItemId: toRuleId }, options);
  }

  /** Removes not-paid occurrences of a rule from `fromDate` on. */
  deleteUnpaidOccurrences(userId, recurringItemId, fromDate, options = {}) {
    // Lines with parts already paid stay (their money left the account): only untouched open lines go.
    return this.deleteManyOwned(userId, { recurringItemId, month: { gte: fromDate }, status: { not: "PAID" }, advances: { none: {} } }, options);
  }

  /** First paid occurrence of a rule from `fromDate` on (or null). */
  findPaidOccurrenceFrom(userId, recurringItemId, fromDate, options = {}) {
    return this.model(options).findFirst({ where: { userId, recurringItemId, status: "PAID", month: { gte: fromDate } }, orderBy: { month: "asc" } });
  }

  countByRule(userId, recurringItemId, options = {}) {
    return this.countOwned(userId, { recurringItemId }, options);
  }

  /** Invoice lines of a card (optionally only some statuses). */
  listByCard(userId, cardId, { status } = {}, options = {}) {
    return this.findAllOwned(userId, { where: { cardId, ...(status ? { status } : {}) }, orderBy: { month: "asc" } }, options);
  }

  listByCards(userId, cardIds, options = {}) {
    return this.findAllOwned(userId, { where: { cardId: { in: cardIds } } }, options);
  }

  deleteByCard(userId, cardId, options = {}) {
    return this.deleteManyOwned(userId, { cardId }, options);
  }

  /** Installment lines of loans. */
  listByLoans(userId, loanIds, options = {}) {
    return this.findAllOwned(userId, { where: { loanId: { in: loanIds } } }, options);
  }

  deleteUnpaidByLoan(userId, loanId, options = {}) {
    return this.deleteManyOwned(userId, { loanId, status: { not: "PAID" } }, options);
  }

  /** Not-paid installment lines of a loan outside the numbers [first, last]. */
  deleteUnpaidLoanOutside(userId, loanId, first, last, options = {}) {
    return this.deleteManyOwned(
      userId,
      { loanId, status: { not: "PAID" }, OR: [{ installmentNumber: { lt: first } }, { installmentNumber: { gt: last } }] },
      options,
    );
  }

  updateById(id, data, options = {}) {
    return this.model(options).update({ where: { id }, data });
  }
}

export default new MonthItemDao();
