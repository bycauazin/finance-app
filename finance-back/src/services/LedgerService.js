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
   * account (paid without tracking a balance) or when nothing is left to pay.
   * `advancedCents`: part of a card invoice already paid ahead (its own entries).
   */
  async recordItemEntry(item, paidAt, options = {}, advancedCents = 0) {
    const amount = item.amountCents - advancedCents;
    if (!item.accountId || amount <= 0) return null;
    return AccountEntryDao.create(
      item.userId,
      {
        accountId: item.accountId,
        date: civilDateToDb(paidAt),
        amountCents: this.signedAmount(item.kind, amount),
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
  async syncItemEntry(item, options = {}, advancedCents = 0) {
    const entry = await AccountEntryDao.findByMonthItem(item.userId, item.id, options);
    if (!entry) return;
    const amount = item.amountCents - advancedCents;
    if (amount <= 0) {
      await AccountEntryDao.deleteById(entry.id, options);
      return;
    }
    await AccountEntryDao.updateById(
      entry.id,
      { amountCents: this.signedAmount(item.kind, amount), description: item.name, ...(item.paidAt ? { date: item.paidAt } : {}) },
      options,
    );
  }

  /** Part of a card invoice paid ahead: money out of the account now, linked to the invoice line. */
  recordInvoiceAdvance(userId, { accountId, amountCents, date, invoiceItemId, description }, options = {}) {
    return AccountEntryDao.create(userId, { accountId, amountCents: -amountCents, date: civilDateToDb(date), kind: "INVOICE_ADVANCE", invoiceItemId, description }, options);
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
