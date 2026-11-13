import { BaseDao } from "./BaseDao.js";

/** Recurring rules: fixed bills and salary. */
class RecurringItemDao extends BaseDao {
  constructor() {
    super("recurringItem");
  }

  /** @param {{ activeFrom?: Date }} filter  only rules not ended before `activeFrom` */
  list(userId, { activeFrom } = {}, options = {}) {
    return this.findAllOwned(
      userId,
      {
        where: activeFrom ? { OR: [{ endMonth: null }, { endMonth: { gte: activeFrom } }] } : {},
        orderBy: [{ kind: "desc" }, { dayOfMonth: { sort: "asc", nulls: "last" } }, { name: "asc" }],
      },
      options,
    );
  }

  /**
   * Rules with a line of their own active in the month starting at
   * `monthDate` (subscriptions on a card go inside the invoice instead).
   */
  findActiveInMonth(userId, monthDate, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { cardId: null, startMonth: { lte: monthDate }, OR: [{ endMonth: null }, { endMonth: { gte: monthDate } }] } },
      options,
    );
  }

  /** Subscriptions charged on these cards (all periods; callers filter by month). */
  listByCards(userId, cardIds, options = {}) {
    return this.findAllOwned(userId, { where: { cardId: { in: cardIds } }, orderBy: { name: "asc" } }, options);
  }
}

export default new RecurringItemDao();
