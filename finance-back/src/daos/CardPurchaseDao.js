import { BaseDao } from "./BaseDao.js";

/** Installment purchases on credit cards. */
class CardPurchaseDao extends BaseDao {
  constructor() {
    super("cardPurchase");
  }

  listByCard(userId, cardId, options = {}) {
    return this.findAllOwned(userId, { where: { cardId }, orderBy: [{ firstMonth: "desc" }, { createdAt: "desc" }] }, options);
  }

  listByCards(userId, cardIds, options = {}) {
    return this.findAllOwned(userId, { where: { cardId: { in: cardIds } }, orderBy: [{ firstMonth: "desc" }, { createdAt: "desc" }] }, options);
  }

  /** Purchases that started on or before `monthDate` (callers filter those already finished). */
  listStartedBy(userId, cardIds, monthDate, options = {}) {
    return this.findAllOwned(userId, { where: { cardId: { in: cardIds }, firstMonth: { lte: monthDate } } }, options);
  }

  deleteByCard(userId, cardId, options = {}) {
    return this.deleteManyOwned(userId, { cardId }, options);
  }
}

export default new CardPurchaseDao();
