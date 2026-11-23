import { BaseDao } from "./BaseDao.js";

/** Ledger entries (every real movement of money). */
class AccountEntryDao extends BaseDao {
  constructor() {
    super("accountEntry");
  }

  /** Entries have no (id, user_id) unique key: delete filtering by owner. */
  deleteOwned(userId, id, options = {}) {
    return this.model(options).deleteMany({ where: { id, userId } });
  }

  findByMonthItem(userId, monthItemId, options = {}) {
    return this.model(options).findFirst({ where: { userId, monthItemId } });
  }

  deleteByMonthItem(userId, monthItemId, options = {}) {
    return this.deleteManyOwned(userId, { monthItemId }, options);
  }

  updateById(id, data, options = {}) {
    return this.model(options).update({ where: { id }, data });
  }

  deleteById(id, options = {}) {
    return this.model(options).delete({ where: { id } });
  }

  /** Latest movements of an account (with the other leg's account for transfers). */
  listByAccount(userId, accountId, { limit = 50 } = {}, options = {}) {
    return this.findAllOwned(userId, { where: { accountId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: limit }, options);
  }

  findTransferLegs(userId, transferGroupIds, options = {}) {
    return this.findAllOwned(userId, { where: { transferGroupId: { in: transferGroupIds } }, include: { account: { select: { id: true, name: true } } } }, options);
  }

  deleteTransfer(userId, transferGroupId, options = {}) {
    return this.deleteManyOwned(userId, { transferGroupId }, options);
  }

  /** Advances (parts paid ahead) of the given card invoice lines, oldest first. */
  listInvoiceAdvances(userId, invoiceItemIds, options = {}) {
    if (invoiceItemIds.length === 0) return [];
    return this.findAllOwned(userId, { where: { kind: "INVOICE_ADVANCE", invoiceItemId: { in: invoiceItemIds } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }, options);
  }

  /** Advances whose money left inside [from, to) — any invoice — with that invoice line. */
  listInvoiceAdvancesBetween(userId, from, to, options = {}) {
    return this.findAllOwned(
      userId,
      { where: { kind: "INVOICE_ADVANCE", date: { gte: from, lt: to } }, include: { invoiceItem: { select: { id: true, name: true, month: true, icon: true, color: true, source: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] },
      options,
    );
  }

  /** How much was already paid ahead on an invoice line (positive cents). */
  async sumInvoiceAdvances(userId, invoiceItemId, options = {}) {
    const res = await this.model(options).aggregate({ where: { userId, kind: "INVOICE_ADVANCE", invoiceItemId }, _sum: { amountCents: true } });
    return -(res._sum.amountCents ?? 0);
  }

  findInvoiceAdvance(userId, invoiceItemId, id, options = {}) {
    return this.model(options).findFirst({ where: { id, userId, kind: "INVOICE_ADVANCE", invoiceItemId } });
  }

  /** Advances on invoice lines matching `invoiceWhere` (to refuse deleting those lines). */
  countInvoiceAdvances(userId, invoiceWhere, options = {}) {
    return this.countOwned(userId, { kind: "INVOICE_ADVANCE", invoiceItem: invoiceWhere }, options);
  }

  /** Total of the benefit credits of an account dated inside [from, to]. */
  async sumBenefitCredits(userId, accountId, fromDate, toDate, options = {}) {
    const res = await this.model(options).aggregate({
      where: { userId, accountId, kind: "BENEFIT_CREDIT", date: { gte: fromDate, lte: toDate } },
      _sum: { amountCents: true },
    });
    return res._sum.amountCents ?? 0;
  }

  /**
   * Sum of entries per account, counting only entries on or after each
   * account's initial balance date.
   * @returns {Promise<{ accountId: string, total: bigint }[]>}
   */
  sumByAccounts(userId, accountIds, options = {}) {
    return this.db(options).$queryRaw`
      SELECT e.account_id AS "accountId", COALESCE(SUM(e.amount_cents), 0)::bigint AS total
      FROM account_entries e
      JOIN financial_accounts a ON a.id = e.account_id AND a.user_id = e.user_id
      WHERE e.user_id = ${userId}::uuid
        AND e.account_id = ANY(${accountIds}::uuid[])
        AND e.date >= a.initial_balance_date
      GROUP BY e.account_id`;
  }
}

export default new AccountEntryDao();
