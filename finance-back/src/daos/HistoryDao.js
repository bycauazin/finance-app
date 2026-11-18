import { BaseDao } from "./BaseDao.js";

/** "Histórico": the user's actions on money data, newest first. */
class HistoryDao extends BaseDao {
  constructor() {
    super("historyAction");
  }

  listRecent(userId, limit, options = {}) {
    return this.findAllOwned(userId, { orderBy: { createdAt: "desc" }, take: limit }, options);
  }

  /** Actions still in effect (not undone) made after `since`. */
  listActiveAfter(userId, since, options = {}) {
    return this.findAllOwned(userId, { where: { undoneAt: null, createdAt: { gt: since } }, orderBy: { createdAt: "desc" } }, options);
  }

  /** Actions still in effect made at or after `since`, newest first. */
  listActiveFrom(userId, since, options = {}) {
    return this.findAllOwned(userId, { where: { undoneAt: null, createdAt: { gte: since } }, orderBy: { createdAt: "desc" } }, options);
  }

  markUndone(userId, ids, options = {}) {
    return this.updateManyOwned(userId, { id: { in: ids } }, { undoneAt: new Date() }, options);
  }
}

export default new HistoryDao();
