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

  /** Rules active in the month starting at `monthDate`. */
  findActiveInMonth(userId, monthDate, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { startMonth: { lte: monthDate }, OR: [{ endMonth: null }, { endMonth: { gte: monthDate } }] } },
      options,
    );
  }
}

export default new RecurringItemDao();
