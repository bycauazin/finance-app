import LoanDao from "../daos/LoanDao.js";
import MonthItemDao from "../daos/MonthItemDao.js";
import PrepaymentDao from "../daos/PrepaymentDao.js";
import { withTransaction } from "../database/transaction.js";
import { ConflictError, NotFoundError, ValidationError } from "../shared/errors.js";
import { prepaidFrom } from "../utils/cardUtils.js";
import { addMonthsToYearMonth, civilDateToDb, currentYearMonth, dbToCivilDate, dbToYearMonth, dueDateIn, monthsBetween, todayIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatBRL } from "../utils/moneyUtils.js";
import AccountService from "./AccountService.js";
import AuditService from "./AuditService.js";
import CategoryService, { DEBTS_CATEGORY } from "./CategoryService.js";
import LedgerService from "./LedgerService.js";

/**
 * Loans. Installment n (1-based) is a line of month firstMonth + (n − 1)
 * with source LOAN. Installments 1..paidOutsideCount were paid before the
 * loan was added to the app and are never shown.
 */
class LoanService {
  lastMonth(loan) {
    return addMonthsToYearMonth(dbToYearMonth(loan.firstMonth), loan.installmentCount - 1);
  }

  /** Installment number due in month `ym`, or null. */
  numberIn(loan, ym) {
    const n = monthsBetween(dbToYearMonth(loan.firstMonth), ym) + 1;
    return n > loan.paidOutsideCount && n <= loan.installmentCount ? n : null;
  }

  lineValues(loan, ym) {
    return {
      kind: "EXPENSE",
      name: loan.name,
      icon: loan.icon,
      color: loan.color,
      amountCents: loan.installmentCents,
      dueDate: loan.dueDay ? civilDateToDb(dueDateIn(ym, loan.dueDay)) : null,
    };
  }

  /** Rows to insert for the installments of month `ym` (MonthService.materialize). */
  async installmentRows(userId, ym, options = {}) {
    const month = yearMonthToDb(ym);
    const loans = await LoanDao.listStartedBy(userId, month, options);
    if (loans.length === 0) return [];
    const categoryId = await CategoryService.findIdByName(userId, "EXPENSE", DEBTS_CATEGORY, options);
    const rows = [];
    for (const loan of loans) {
      const n = this.numberIn(loan, ym);
      if (n && n < prepaidFrom(loan)) rows.push({ userId, month, source: "LOAN", loanId: loan.id, installmentNumber: n, categoryId, ...this.lineValues(loan, ym) });
    }
    return rows;
  }

  toDto(loan, lines, today = currentYearMonth()) {
    const byNumber = new Map(lines.map((l) => [l.installmentNumber, l]));
    const first = dbToYearMonth(loan.firstMonth);
    const installments = [];
    const from = prepaidFrom(loan);
    for (let n = loan.paidOutsideCount + 1; n <= loan.installmentCount; n++) {
      const line = byNumber.get(n);
      const month = addMonthsToYearMonth(first, n - 1);
      const status = n >= from ? "PREPAID" : (line?.status ?? "PENDING");
      installments.push({ number: n, month, amountCents: line?.amountCents ?? loan.installmentCents, status, monthItemId: n >= from ? null : (line?.id ?? null) });
    }
    const paidInApp = installments.filter((i) => i.status === "PAID" || i.status === "PREPAID");
    const prepayments = (loan.prepayments ?? []).map((p) => ({
      id: p.id,
      fromNumber: p.fromNumber,
      toNumber: p.toNumber,
      count: p.toNumber - p.fromNumber + 1,
      originalCents: p.originalCents,
      paidCents: p.paidCents,
      discountCents: p.originalCents - p.paidCents,
      date: dbToCivilDate(p.date),
      monthItemId: p.monthItemId,
    }));
    const open = installments.filter((i) => i.status === "PENDING");
    const totalCents = loan.installmentCents * loan.installmentCount;
    const next = open.find((i) => i.month >= today) ?? open[0] ?? null;
    return {
      id: loan.id,
      name: loan.name,
      icon: loan.icon,
      color: loan.color,
      principalCents: loan.principalCents,
      installmentCents: loan.installmentCents,
      installmentCount: loan.installmentCount,
      paidOutsideCount: loan.paidOutsideCount,
      firstMonth: first,
      lastMonth: this.lastMonth(loan),
      dueDay: loan.dueDay,
      notes: loan.notes,
      totalCents,
      /** Total paid over the principal, minus prepayment discounts (null when the principal is unknown). */
      interestCents: loan.principalCents ? totalCents - prepayments.reduce((t, p) => t + p.discountCents, 0) - loan.principalCents : null,
      paidCount: loan.paidOutsideCount + paidInApp.length,
      remainingCount: open.length,
      remainingCents: open.reduce((t, i) => t + i.amountCents, 0),
      overdueCount: open.filter((i) => i.month < today).length,
      next,
      isFinished: open.length === 0,
      installments,
      prepayments,
      discountCents: prepayments.reduce((t, p) => t + p.discountCents, 0),
    };
  }

  async findOwnedOrThrow(userId, id, options) {
    const loan = await LoanDao.findOwned(userId, id, options);
    if (!loan) throw new NotFoundError("Empréstimo não encontrado.");
    return loan;
  }

  async list(userId) {
    const loans = await LoanDao.list(userId);
    if (loans.length === 0) return [];
    const lines = await MonthItemDao.listByLoans(userId, loans.map((l) => l.id));
    const today = currentYearMonth();
    return loans.map((loan) => this.toDto(loan, lines.filter((l) => l.loanId === loan.id), today));
  }

  async get(userId, id, options = {}) {
    const loan = await this.findOwnedOrThrow(userId, id, options);
    return this.toDto(loan, await MonthItemDao.listByLoans(userId, [id], options));
  }

  /**
   * Registers a loan. With `received`, the money that came in is recorded in
   * that month as "empréstimo recebido" (into the account), outside the
   * salary − bills result.
   */
  async create(userId, input) {
    return withTransaction(async (tx) => {
      const loan = await LoanDao.create(
        userId,
        {
          name: input.name,
          icon: input.icon,
          color: input.color,
          principalCents: input.principalCents ?? null,
          installmentCents: input.installmentCents,
          installmentCount: input.installmentCount,
          paidOutsideCount: input.paidOutsideCount ?? 0,
          firstMonth: yearMonthToDb(input.firstMonth),
          dueDay: input.dueDay ?? null,
          notes: input.notes ?? null,
        },
        { tx },
      );
      if (input.received) {
        const { date } = input.received;
        const accountId = await AccountService.resolvePaymentAccount(userId, input.received.accountId, { tx });
        const item = await MonthItemDao.create(
          userId,
          {
            month: yearMonthToDb(date.slice(0, 7)),
            kind: "LOAN_RECEIVED",
            source: "ONE_OFF",
            name: input.name,
            icon: input.icon,
            color: input.color,
            amountCents: input.principalCents,
            dueDate: civilDateToDb(date),
            status: "PAID",
            paidAt: civilDateToDb(date),
            accountId,
          },
          { tx },
        );
        await LedgerService.recordItemEntry(item, date, { tx });
      }
      return this.toDto(loan, []);
    });
  }

  /**
   * Edits a loan. Name/icon/color apply to every open installment; amount and
   * due day to open installments not edited individually. Changing the
   * schedule (count, first month, paid before) cannot drop paid installments.
   */
  async update(userId, id, input) {
    return withTransaction(async (tx) => {
      const loan = await this.findOwnedOrThrow(userId, id, { tx });
      const scheduleChange = ["installmentCount", "paidOutsideCount", "firstMonth"].some((k) => k in input);
      if (scheduleChange && loan.prepayments.length > 0) {
        throw new ConflictError("Este empréstimo tem parcelas adiantadas. Desfaça o adiantamento para mudar parcelas ou o primeiro mês.");
      }
      const lines = await MonthItemDao.listByLoans(userId, [id], { tx });
      const paidNumbers = lines.filter((l) => l.status === "PAID").map((l) => l.installmentNumber);

      const next = {
        installmentCount: input.installmentCount ?? loan.installmentCount,
        paidOutsideCount: input.paidOutsideCount ?? loan.paidOutsideCount,
        firstMonth: input.firstMonth ?? dbToYearMonth(loan.firstMonth),
      };
      if (next.paidOutsideCount >= next.installmentCount) {
        throw new ValidationError("Parcelas já pagas precisam ser menos que o total.", { paidOutsideCount: "Deve ser menor que o número de parcelas." });
      }
      if (paidNumbers.length > 0) {
        if (next.firstMonth !== dbToYearMonth(loan.firstMonth)) {
          throw new ConflictError("Já há parcelas pagas no app: o primeiro mês não pode mudar.");
        }
        if (next.installmentCount < Math.max(...paidNumbers)) {
          throw new ValidationError("Há parcelas pagas depois desse número.", { installmentCount: `A parcela ${Math.max(...paidNumbers)} já está paga.` });
        }
        if (next.paidOutsideCount >= Math.min(...paidNumbers)) {
          throw new ValidationError("Essas parcelas já estão pagas no app.", { paidOutsideCount: `Use no máximo ${Math.min(...paidNumbers) - 1}.` });
        }
      }

      const data = { ...input };
      if ("principalCents" in input) data.principalCents = input.principalCents ?? null;
      if ("dueDay" in input) data.dueDay = input.dueDay ?? null;
      if ("notes" in input) data.notes = input.notes ?? null;
      if (input.firstMonth) data.firstMonth = yearMonthToDb(input.firstMonth);
      const updated = await LoanDao.updateOwned(userId, id, data, { tx });

      if (input.firstMonth && input.firstMonth !== dbToYearMonth(loan.firstMonth)) {
        await MonthItemDao.deleteUnpaidByLoan(userId, id, { tx });
      } else {
        await MonthItemDao.deleteUnpaidLoanOutside(userId, id, next.paidOutsideCount + 1, next.installmentCount, { tx });
      }
      await this.refreshOpenLines(userId, updated, { tx });
      return this.get(userId, id, { tx });
    });
  }

  async refreshOpenLines(userId, loan, options) {
    await MonthItemDao.updateManyOwned(userId, { loanId: loan.id, status: { not: "PAID" } }, { name: loan.name, icon: loan.icon, color: loan.color }, options);
    const open = (await MonthItemDao.listByLoans(userId, [loan.id], options)).filter((l) => l.status !== "PAID" && !l.isOverridden);
    for (const line of open) {
      const { amountCents, dueDate } = this.lineValues(loan, dbToYearMonth(line.month));
      await MonthItemDao.updateById(line.id, { amountCents, dueDate }, options);
    }
  }

  /** Only loans without installments paid in the app can be deleted. */
  async remove(userId, id) {
    await withTransaction(async (tx) => {
      const loan = await this.findOwnedOrThrow(userId, id, { tx });
      const lines = await MonthItemDao.listByLoans(userId, [id], { tx });
      if (loan.prepayments.length > 0) throw new ConflictError("Este empréstimo tem parcelas adiantadas e não pode ser excluído.");
      if (lines.some((l) => l.status === "PAID")) {
        throw new ConflictError("Este empréstimo tem parcelas pagas e não pode ser excluído. Para quitar, reduza o número de parcelas.");
      }
      await MonthItemDao.deleteUnpaidByLoan(userId, id, { tx });
      await LoanDao.deleteOwned(userId, id, { tx });
      await AuditService.record({ userId, action: "loan.deleted", entityType: "loan", entityId: id, metadata: { name: loan.name } }, { tx });
    });
  }

  // ───────────── Paying installments ahead of time ─────────────

  /**
   * Pays the last `count` open installments ahead of time: one expense line
   * in the month of `date` (out of the account) with the amount paid; those
   * installments leave the coming months. The discount is kept.
   */
  async prepay(userId, id, input) {
    return withTransaction(async (tx) => {
      const loan = await this.findOwnedOrThrow(userId, id, { tx });
      const dto = this.toDto(loan, await MonthItemDao.listByLoans(userId, [id], { tx }));
      const open = dto.installments.filter((i) => i.status === "PENDING");
      if (open.length === 0) throw new ConflictError("Este empréstimo não tem parcelas em aberto.");
      if (input.count > open.length) {
        throw new ValidationError("Parcelas demais.", { count: `Dá para adiantar até ${open.length} ${open.length === 1 ? "parcela" : "parcelas"}.` });
      }
      const chosen = open.slice(-input.count);
      if (chosen.at(-1).number !== prepaidFrom(loan) - 1) throw new ConflictError("As últimas parcelas deste empréstimo já estão pagas: não dá para adiantar.");
      const originalCents = chosen.reduce((t, i) => t + i.amountCents, 0);
      if (input.paidCents > originalCents) {
        throw new ValidationError("Valor maior que o das parcelas.", { paidCents: `As parcelas somam ${formatBRL(originalCents)}.` });
      }
      const date = input.date ?? todayIn();
      if (date > todayIn()) throw new ValidationError("A data não pode ser no futuro.", { date: "Escolha hoje ou um dia anterior." });
      const accountId = await AccountService.resolvePaymentAccount(userId, input.accountId, { tx });

      const fromNumber = chosen[0].number;
      const toNumber = chosen.at(-1).number;
      const which = fromNumber === toNumber ? `Parcela ${fromNumber} de ${loan.installmentCount}` : `Parcelas ${fromNumber} a ${toNumber} de ${loan.installmentCount}`;
      const discount = originalCents - input.paidCents;
      const item = await MonthItemDao.create(
        userId,
        {
          month: yearMonthToDb(date.slice(0, 7)),
          kind: "EXPENSE",
          source: "ONE_OFF",
          name: `Adiantamento ${loan.name}`.slice(0, 60),
          icon: loan.icon,
          color: loan.color,
          amountCents: input.paidCents,
          dueDate: civilDateToDb(date),
          status: "PAID",
          paidAt: civilDateToDb(date),
          accountId,
          categoryId: await CategoryService.findIdByName(userId, "EXPENSE", DEBTS_CATEGORY, { tx }),
          notes: discount > 0 ? `${which} · desconto de ${formatBRL(discount)}` : which,
        },
        { tx },
      );
      await LedgerService.recordItemEntry(item, date, { tx });
      await PrepaymentDao.create(userId, { loanId: id, fromNumber, toNumber, originalCents, paidCents: input.paidCents, date: civilDateToDb(date), monthItemId: item.id }, { tx });
      // Lines already created for those installments go away.
      await MonthItemDao.deleteManyOwned(userId, { loanId: id, status: { not: "PAID" }, installmentNumber: { gte: fromNumber } }, { tx });
      await AuditService.record({ userId, action: "loan.prepaid", entityType: "loan", entityId: id, metadata: { fromNumber, toNumber, originalCents, paidCents: input.paidCents } }, { tx });
      return this.get(userId, id, { tx });
    });
  }

  /** Undoes the latest prepayment: its expense line is removed and the installments come back. */
  async removePrepayment(userId, id, prepaymentId) {
    return withTransaction(async (tx) => {
      const loan = await this.findOwnedOrThrow(userId, id, { tx });
      const prepayment = loan.prepayments.find((p) => p.id === prepaymentId);
      if (!prepayment) throw new NotFoundError("Adiantamento não encontrado.");
      if (prepayment.fromNumber !== prepaidFrom(loan)) throw new ConflictError("Desfaça primeiro o adiantamento mais recente deste empréstimo.");
      await LedgerService.removeItemEntry(userId, prepayment.monthItemId, { tx });
      // Deleting the line removes the prepayment too (cascade).
      await MonthItemDao.deleteOwned(userId, prepayment.monthItemId, { tx });
      await AuditService.record({ userId, action: "loan.prepayment_undone", entityType: "loan", entityId: id, metadata: { prepaymentId, paidCents: prepayment.paidCents } }, { tx });
      return this.get(userId, id, { tx });
    });
  }
}

export default new LoanService();
