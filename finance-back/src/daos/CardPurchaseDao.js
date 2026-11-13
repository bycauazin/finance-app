import { BaseDao } from "./BaseDao.js";

/** Prepayments come with every purchase: they change which installments are still charged. */
const WITH_PREPAYMENTS = { prepayments: { orderBy: { fromNumber: "asc" } } };

/** Installment purchases on credit cards. */
class CardPurchaseDao extends BaseDao {
  constructor() {
    super("cardPurchase");
  }

  findOwned(userId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId }, include: WITH_PREPAYMENTS });
  }

  listByCard(userId, cardId, options = {}) {
    return this.findAllOwned(userId, { where: { cardId }, include: WITH_PREPAYMENTS, orderBy: [{ firstMonth: "desc" }, { createdAt: "desc" }] }, options);
  }

  listByCards(userId, cardIds, options = {}) {
    return this.findAllOwned(userId, { where: { cardId: { in: cardIds } }, include: WITH_PREPAYMENTS, orderBy: [{ firstMonth: "desc" }, { createdAt: "desc" }] }, options);
  }

  /**
   * Purchases charged by the invoice of `monthDate`: started on or before it,
   * or prepaid into it (callers filter those already finished).
   */
  listStartedBy(userId, cardIds, monthDate, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { cardId: { in: cardIds }, OR: [{ firstMonth: { lte: monthDate } }, { prepayments: { some: { invoiceMonth: monthDate } } }] }, include: WITH_PREPAYMENTS },
      options,
    );
  }

  deleteByCard(userId, cardId, options = {}) {
    return this.deleteManyOwned(userId, { cardId }, options);
  }
}

export default new CardPurchaseDao();
