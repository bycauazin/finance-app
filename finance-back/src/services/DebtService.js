import DebtDao from "../daos/DebtDao.js";
import DebtPaymentDao from "../daos/DebtPaymentDao.js";
import MonthItemDao from "../daos/MonthItemDao.js";
import { withTransaction } from "../database/transaction.js";
import { ConflictError, NotFoundError, ValidationError } from "../shared/errors.js";
import { civilDateToDb, dbToCivilDate, todayIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatBRL } from "../utils/moneyUtils.js";
import AccountService from "./AccountService.js";
import CategoryService, { DEBTS_CATEGORY } from "./CategoryService.js";
import AuditService from "./AuditService.js";
import LedgerService from "./LedgerService.js";

const NAME_MAX = 60;

/**
 * Money owed to people (friends, family), with an optional deadline. Each
 * payment is a paid expense line in the month it happened (it leaves the
 * account); amount and date come from that line, so editing or undoing it in
 * the month keeps the debt right. Only paid lines count.
 */
class DebtService {
  paymentDto(payment) {
    const item = payment.monthItem;
    return {
      id: payment.id,
      monthItemId: item.id,
      amountCents: item.amountCents,
      date: item.paidAt ? dbToCivilDate(item.paidAt) : null,
      month: dbToCivilDate(item.month).slice(0, 7),
      status: item.status,
    };
  }

  toDto(debt, today = todayIn()) {
    const payments = debt.payments.map((p) => this.paymentDto(p));
    const paidInAppCents = payments.filter((p) => p.status === "PAID").reduce((t, p) => t + p.amountCents, 0);
    const remainingCents = Math.max(0, debt.amountCents - debt.paidOutsideCents - paidInAppCents);
    const dueDate = debt.dueDate ? dbToCivilDate(debt.dueDate) : null;
    return {
      id: debt.id,
      person: debt.person,
      description: debt.description,
      amountCents: debt.amountCents,
      paidOutsideCents: debt.paidOutsideCents,
      paidInAppCents,
      remainingCents,
      isSettled: remainingCents === 0,
      dueDate,
      isOverdue: Boolean(dueDate && remainingCents > 0 && dueDate < today),
      payments,
      createdAt: debt.createdAt,
    };
  }

  async list(userId) {
    const today = todayIn();
    const items = (await DebtDao.listWithPayments(userId)).map((d) => this.toDto(d, today));
    const open = items.filter((d) => !d.isSettled);
    return {
      items,
      totals: { owedCents: open.reduce((t, d) => t + d.remainingCents, 0), openCount: open.length, people: new Set(open.map((d) => d.person.trim().toLowerCase())).size },
    };
  }

  async findOrThrow(userId, id, options) {
    const debt = await DebtDao.findWithPayments(userId, id, options);
    if (!debt) throw new NotFoundError("Dívida não encontrada.");
    return debt;
  }

  async create(userId, input) {
    const debt = await DebtDao.create(userId, {
      person: input.person,
      description: input.description ?? null,
      amountCents: input.amountCents,
      paidOutsideCents: input.paidOutsideCents ?? 0,
      dueDate: input.dueDate ? civilDateToDb(input.dueDate) : null,
    });
    return this.toDto({ ...debt, payments: [] });
  }

  async update(userId, id, input) {
    return withTransaction(async (tx) => {
      const debt = await this.findOrThrow(userId, id, { tx });
      const amount = input.amountCents ?? debt.amountCents;
      const outside = input.paidOutsideCents ?? debt.paidOutsideCents;
      const paidInApp = this.toDto(debt).paidInAppCents;
      if (outside + paidInApp > amount) throw new ValidationError("O que já foi pago passa do total.", { paidOutsideCents: "Não pode passar do valor total." });
      const data = { ...input };
      if ("description" in input) data.description = input.description ?? null;
      if ("dueDate" in input) data.dueDate = input.dueDate ? civilDateToDb(input.dueDate) : null;
      await DebtDao.updateOwned(userId, id, data, { tx });
      return this.toDto(await this.findOrThrow(userId, id, { tx }));
    });
  }

  /** Debts with payments in the app keep their history: undo the payments first. */
  async remove(userId, id) {
    await withTransaction(async (tx) => {
      const debt = await this.findOrThrow(userId, id, { tx });
      if (debt.payments.length > 0) throw new ConflictError("Esta dívida tem pagamentos lançados. Desfaça os pagamentos antes de excluir.");
      await DebtDao.deleteOwned(userId, id, { tx });
      await AuditService.record({ userId, action: "debt.deleted", entityType: "debt", entityId: id, metadata: { person: debt.person, amountCents: debt.amountCents } }, { tx });
    });
  }

  /** Pays part or all of a debt: an expense line of that month, paid from the account. */
  async pay(userId, id, input) {
    return withTransaction(async (tx) => {
      const debt = await this.findOrThrow(userId, id, { tx });
      const { remainingCents } = this.toDto(debt);
      if (remainingCents === 0) throw new ConflictError("Esta dívida já está quitada.");
      if (input.amountCents > remainingCents) {
        throw new ValidationError("Valor maior que o que falta.", { amountCents: `Falta ${formatBRL(remainingCents)}.` });
      }
      const date = input.date ?? todayIn();
      if (date > todayIn()) throw new ValidationError("A data não pode ser no futuro.", { date: "Escolha hoje ou um dia anterior." });
      const accountId = await AccountService.resolvePaymentAccount(userId, input.accountId, { tx });
      const item = await MonthItemDao.create(
        userId,
        {
          month: yearMonthToDb(date.slice(0, 7)),
          kind: "EXPENSE",
          source: "ONE_OFF",
          name: `Pago a ${debt.person}`.slice(0, NAME_MAX),
          icon: "user-round",
          color: "#8a93a6",
          amountCents: input.amountCents,
          dueDate: civilDateToDb(date),
          notes: debt.description ?? null,
          categoryId: await CategoryService.findIdByName(userId, "EXPENSE", DEBTS_CATEGORY, { tx }),
          status: "PAID",
          paidAt: civilDateToDb(date),
          accountId,
        },
        { tx },
      );
      await LedgerService.recordItemEntry(item, date, { tx });
      await DebtPaymentDao.create(userId, { debtId: id, monthItemId: item.id }, { tx });
      return this.toDto(await this.findOrThrow(userId, id, { tx }));
    });
  }

  /** Undoes a payment: removes its month line (the money goes back to the account). */
  async removePayment(userId, paymentId) {
    await withTransaction(async (tx) => {
      const payment = await DebtPaymentDao.findWithItem(userId, paymentId, { tx });
      if (!payment) throw new NotFoundError("Pagamento não encontrado.");
      await LedgerService.removeItemEntry(userId, payment.monthItemId, { tx });
      await MonthItemDao.deleteOwned(userId, payment.monthItemId, { tx }); // cascades the payment
      await AuditService.record(
        { userId, action: "debt_payment.deleted", entityType: "debt_payment", entityId: paymentId, metadata: { debtId: payment.debtId, amountCents: payment.monthItem.amountCents } },
        { tx },
      );
    });
  }
}

export default new DebtService();
