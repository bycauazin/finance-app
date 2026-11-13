import { randomUUID } from "node:crypto";
import AccountEntryDao from "../daos/AccountEntryDao.js";
import { civilDateToDb } from "../utils/dateUtils.js";

/**
 * Ledger: the only place that creates or removes money movements in an
 * account. Always call it with the `{ tx }` of the change that causes the
 * movement, so balances and facts never diverge.
 */
class LedgerService {
  /** Money in (+) for income, out (−) for expenses. */
  signedAmount(kind, amountCents) {
    return kind === "EXPENSE" ? -amountCents : amountCents;
  }

  /**
   * Records the movement of a paid month item. No entry when there is no
   * account (paid without tracking a balance) or when the amount is zero.
   */
  async recordItemEntry(item, paidAt, options = {}) {
    if (!item.accountId || item.amountCents === 0) return null;
    return AccountEntryDao.create(
      item.userId,
      {
        accountId: item.accountId,
        date: civilDateToDb(paidAt),
        amountCents: this.signedAmount(item.kind, item.amountCents),
        kind: "MONTH_ITEM",
        monthItemId: item.id,
        description: item.name,
      },
      options,
    );
  }

  removeItemEntry(userId, monthItemId, options = {}) {
    return AccountEntryDao.deleteByMonthItem(userId, monthItemId, options);
  }

  /** Keeps the entry in sync after a paid item's amount or name changes. */
  async syncItemEntry(item, options = {}) {
    const entry = await AccountEntryDao.findByMonthItem(item.userId, item.id, options);
    if (!entry) return;
    if (item.amountCents === 0) {
      await AccountEntryDao.deleteById(entry.id, options);
      return;
    }
    await AccountEntryDao.updateById(
      entry.id,
      { amountCents: this.signedAmount(item.kind, item.amountCents), description: item.name, ...(item.paidAt ? { date: item.paidAt } : {}) },
      options,
    );
  }

  /** Two legs (out of `from`, into `to`) sharing a transfer group id. */
  async recordTransfer(userId, { fromAccountId, toAccountId, amountCents, date, description }, options = {}) {
    const transferGroupId = randomUUID();
    const common = { date: civilDateToDb(date), kind: "TRANSFER", transferGroupId, description };
    await AccountEntryDao.create(userId, { ...common, accountId: fromAccountId, amountCents: -amountCents }, options);
    await AccountEntryDao.create(userId, { ...common, accountId: toAccountId, amountCents }, options);
    return transferGroupId;
  }

  /** A single signed movement: balance adjustment or benefit credit. */
  recordEntry(userId, { accountId, amountCents, date, kind, description }, options = {}) {
    return AccountEntryDao.create(userId, { accountId, amountCents, date: civilDateToDb(date), kind, description }, options);
  }

  /**
   * Sum of movements per account since each account's initial balance date.
   * @param {{ id: string }[]} accounts
   * @returns {Promise<Map<string, number>>}
   */
  async movementsByAccount(userId, accounts, options = {}) {
    const result = new Map(accounts.map((a) => [a.id, 0]));
    if (accounts.length === 0) return result;
    const rows = await AccountEntryDao.sumByAccounts(userId, accounts.map((a) => a.id), options);
    for (const row of rows) result.set(row.accountId, Number(row.total));
    return result;
  }
}

export default new LedgerService();
