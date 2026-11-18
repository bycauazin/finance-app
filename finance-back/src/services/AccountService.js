import AccountDao from "../daos/AccountDao.js";
import AccountEntryDao from "../daos/AccountEntryDao.js";
import { withTransaction } from "../database/transaction.js";
import { ACCOUNT_GROUP } from "../shared/constants.js";
import { ConflictError, NotFoundError, ValidationError, isForeignKeyViolation, isUniqueViolation } from "../shared/errors.js";
import { civilDateToDb, currentYearMonth, dbToCivilDate, dueDateIn, todayIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatMonthShort } from "../utils/monthLabel.js";
import AuditService from "./AuditService.js";
import LedgerService from "./LedgerService.js";

const duplicateName = () => new ConflictError("Já existe uma conta com esse nome.", { name: "Já existe uma conta com esse nome." });

class AccountService {
  toDto(account, movementsCents) {
    return {
      id: account.id,
      name: account.name,
      institution: account.institution,
      type: account.type,
      group: ACCOUNT_GROUP[account.type],
      initialBalanceCents: account.initialBalanceCents,
      initialBalanceDate: dbToCivilDate(account.initialBalanceDate),
      /** Derived: initial balance + ledger entries since the reference date. */
      currentBalanceCents: account.initialBalanceCents + movementsCents,
      color: account.color,
      icon: account.icon,
      isActive: account.isActive,
      isPrimary: account.isPrimary,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  /** Totals for "Meu dinheiro" (active accounts only). */
  totals(items) {
    const byGroup = { available: 0, reserve: 0, invested: 0, benefit: 0 };
    for (const a of items) if (a.isActive) byGroup[a.group] += a.currentBalanceCents;
    return {
      totalBalanceCents: byGroup.available,
      reserveCents: byGroup.reserve,
      investedCents: byGroup.invested,
      benefitCents: byGroup.benefit,
      /** Available + emergency reserve + investments (benefits excluded). */
      netWorthCents: byGroup.available + byGroup.reserve + byGroup.invested,
    };
  }

  async withBalance(userId, account, options = {}) {
    const movements = await LedgerService.movementsByAccount(userId, [account], options);
    return this.toDto(account, movements.get(account.id) ?? 0);
  }

  async list(userId, filters) {
    const accounts = await AccountDao.list(userId, filters);
    const movements = await LedgerService.movementsByAccount(userId, accounts);
    const items = accounts.map((a) => this.toDto(a, movements.get(a.id) ?? 0));
    const today = currentYearMonth();
    for (const item of items) {
      if (item.type === "BENEFIT") item.benefit = await this.benefitStatus(userId, item, today);
    }
    return { items, totals: this.totals(items) };
  }

  /** How much a benefit account received in month `ym` (0 = nothing yet). */
  async benefitStatus(userId, account, ym, options = {}) {
    const creditedCents = await AccountEntryDao.sumBenefitCredits(userId, account.id, yearMonthToDb(ym), civilDateToDb(dueDateIn(ym, 31)), options);
    return { month: ym, creditedCents };
  }

  async findActiveOrThrow(userId, id, options, field = "accountId") {
    const account = await AccountDao.findOwned(userId, id, options);
    if (!account || !account.isActive) throw new ValidationError("Conta inválida.", { [field]: "Escolha uma conta ativa." });
    return account;
  }

  /** Entries dated before an account's reference date would not count in its balance. */
  assertAfterReference(account, date, field = "date") {
    const reference = dbToCivilDate(account.initialBalanceDate);
    if (date < reference) {
      throw new ValidationError("Data anterior ao saldo inicial da conta.", { [field]: `${account.name} começa em ${reference.split("-").reverse().join("/")}.` });
    }
  }

  /** Moves money between two of the user's accounts. Not an expense nor income. */
  async transfer(userId, input) {
    if (input.fromAccountId === input.toAccountId) {
      throw new ValidationError("Escolha contas diferentes.", { toAccountId: "Escolha uma conta diferente da origem." });
    }
    return withTransaction(async (tx) => {
      const from = await this.findActiveOrThrow(userId, input.fromAccountId, { tx }, "fromAccountId");
      const to = await this.findActiveOrThrow(userId, input.toAccountId, { tx }, "toAccountId");
      const date = input.date ?? todayIn();
      this.assertAfterReference(from, date);
      this.assertAfterReference(to, date);
      const transferGroupId = await LedgerService.recordTransfer(
        userId,
        { fromAccountId: from.id, toAccountId: to.id, amountCents: input.amountCents, date, description: input.description ?? `${from.name} → ${to.name}` },
        { tx },
      );
      return { transferGroupId, from: await this.withBalance(userId, from, { tx }), to: await this.withBalance(userId, to, { tx }) };
    });
  }

  /**
   * "The real balance today is X": records the difference as an adjustment
   * (audited), so the history explains why the balance changed.
   */
  async adjust(userId, id, input) {
    return withTransaction(async (tx) => {
      const account = await AccountDao.findOwned(userId, id, { tx });
      if (!account) throw new NotFoundError("Conta não encontrada.");
      const current = (await this.withBalance(userId, account, { tx })).currentBalanceCents;
      const difference = input.balanceCents - current;
      if (difference === 0) throw new ValidationError("O saldo já é esse.", { balanceCents: "O saldo já está com esse valor." });
      const date = input.date ?? todayIn();
      this.assertAfterReference(account, date);
      const entry = await LedgerService.recordEntry(
        userId,
        { accountId: id, amountCents: difference, date, kind: "ADJUSTMENT", description: input.description ?? "Ajuste de saldo" },
        { tx },
      );
      await AuditService.record(
        { userId, action: "account.balance_adjusted", entityType: "financial_account", entityId: id, metadata: { beforeCents: current, afterCents: input.balanceCents, entryId: entry.id } },
        { tx },
      );
      return this.withBalance(userId, account, { tx });
    });
  }

  /**
   * Credit received on a benefit card (Caju…). The user types the amount
   * every month (days at the office vary), like an income of type benefit.
   */
  async creditBenefit(userId, id, input) {
    return withTransaction(async (tx) => {
      const account = await AccountDao.findOwned(userId, id, { tx });
      if (!account) throw new NotFoundError("Conta não encontrada.");
      if (account.type !== "BENEFIT") throw new ValidationError("Só contas de benefício recebem crédito de benefício.");
      if (!account.isActive) throw new ValidationError("Esta conta está arquivada.");
      const date = input.date ?? todayIn();
      this.assertAfterReference(account, date);
      const description = input.description || `${account.name} · ${formatMonthShort(date.slice(0, 7))}`;
      await LedgerService.recordEntry(userId, { accountId: id, amountCents: input.amountCents, date, kind: "BENEFIT_CREDIT", description }, { tx });
      return this.withBalance(userId, account, { tx });
    });
  }

  entryDto(entry, legs = []) {
    const other = entry.transferGroupId ? legs.find((l) => l.transferGroupId === entry.transferGroupId && l.id !== entry.id) : null;
    return {
      id: entry.id,
      date: dbToCivilDate(entry.date),
      amountCents: entry.amountCents,
      kind: entry.kind,
      description: entry.description,
      monthItemId: entry.monthItemId,
      transferGroupId: entry.transferGroupId,
      counterpart: other ? { id: other.account.id, name: other.account.name } : null,
      /** Payments are undone from the month sheet; the rest can be removed here. */
      // Payments and invoice advances are undone where they were made (the month sheet).
      canRemove: entry.kind !== "MONTH_ITEM" && entry.kind !== "INVOICE_ADVANCE",
    };
  }

  /** Latest movements of an account. */
  async entries(userId, id, { limit }) {
    const account = await AccountDao.findOwned(userId, id);
    if (!account) throw new NotFoundError("Conta não encontrada.");
    const rows = await AccountEntryDao.listByAccount(userId, id, { limit });
    const groups = [...new Set(rows.map((r) => r.transferGroupId).filter(Boolean))];
    const legs = groups.length ? await AccountEntryDao.findTransferLegs(userId, groups) : [];
    return rows.map((r) => this.entryDto(r, legs));
  }

  /** Removes a transfer (both legs), an adjustment or a benefit credit. Audited. */
  async removeEntry(userId, entryId) {
    await withTransaction(async (tx) => {
      const entry = await AccountEntryDao.findOwned(userId, entryId, { tx });
      if (!entry) throw new NotFoundError("Movimentação não encontrada.");
      if (entry.kind === "MONTH_ITEM") throw new ConflictError("Este é um pagamento do mês: desfaça o pagamento na tela do mês.");
      if (entry.kind === "INVOICE_ADVANCE") throw new ConflictError("Este é um adiantamento de fatura: desfaça-o na linha da fatura, na tela do mês.");
      if (entry.transferGroupId) await AccountEntryDao.deleteTransfer(userId, entry.transferGroupId, { tx });
      else await AccountEntryDao.deleteOwned(userId, entryId, { tx });
      await AuditService.record(
        { userId, action: "entry.deleted", entityType: "account_entry", entityId: entryId, metadata: { kind: entry.kind, amountCents: entry.amountCents, description: entry.description } },
        { tx },
      );
    });
  }

  async get(userId, id) {
    const account = await AccountDao.findOwned(userId, id);
    if (!account) throw new NotFoundError("Conta não encontrada.");
    return this.withBalance(userId, account);
  }

  /** The first account a user creates becomes primary automatically. */
  /** Only one benefit account (Caju…) per user: it works like a normal account, but for specific spending. */
  async assertSingleBenefit(userId, exceptId, options) {
    const others = await AccountDao.countOwned(userId, { type: "BENEFIT", isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) }, options);
    if (others > 0) throw new ConflictError("Você já tem uma conta de benefício.", { type: "Só pode haver uma conta de benefício." });
  }

  async create(userId, input) {
    try {
      return await withTransaction(async (tx) => {
        if (input.type === "BENEFIT") await this.assertSingleBenefit(userId, null, { tx });
        const existing = await AccountDao.countOwned(userId, {}, { tx });
        const isPrimary = input.isPrimary ?? (existing === 0 && input.type !== "BENEFIT");
        if (isPrimary) await AccountDao.clearPrimary(userId, null, { tx });
        const account = await AccountDao.create(userId, { ...input, isPrimary, initialBalanceDate: civilDateToDb(input.initialBalanceDate) }, { tx });
        return this.toDto(account, 0);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName();
      throw error;
    }
  }

  /**
   * Changing the initial balance or its date is audited with before/after
   * values, so history is never silently rewritten.
   */
  async update(userId, id, input) {
    try {
      return await withTransaction(async (tx) => {
        const before = await AccountDao.findOwned(userId, id, { tx });
        if (!before) throw new NotFoundError("Conta não encontrada.");
        const becomesBenefit = (input.type ?? before.type) === "BENEFIT" && (before.type !== "BENEFIT" || (!before.isActive && input.isActive === true));
        if (becomesBenefit) await this.assertSingleBenefit(userId, id, { tx });

        const data = { ...input };
        if (input.initialBalanceDate) data.initialBalanceDate = civilDateToDb(input.initialBalanceDate);
        if (input.isPrimary === true) {
          if (input.isActive === false || (!before.isActive && input.isActive !== true)) {
            throw new ValidationError("Uma conta inativa não pode ser a principal.");
          }
          await AccountDao.clearPrimary(userId, id, { tx });
        }
        if (input.isActive === false) data.isPrimary = false;

        const after = await AccountDao.updateOwned(userId, id, data, { tx });
        const beforeDate = dbToCivilDate(before.initialBalanceDate);
        const afterDate = dbToCivilDate(after.initialBalanceDate);
        if (before.initialBalanceCents !== after.initialBalanceCents || beforeDate !== afterDate) {
          await AuditService.record(
            {
              userId,
              action: "account.initial_balance_changed",
              entityType: "financial_account",
              entityId: id,
              metadata: {
                before: { initialBalanceCents: before.initialBalanceCents, initialBalanceDate: beforeDate },
                after: { initialBalanceCents: after.initialBalanceCents, initialBalanceDate: afterDate },
              },
            },
            { tx },
          );
        }
        if (before.isActive !== after.isActive) {
          await AuditService.record(
            { userId, action: after.isActive ? "account.reactivated" : "account.deactivated", entityType: "financial_account", entityId: id },
            { tx },
          );
        }
        return this.withBalance(userId, after, { tx });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName();
      throw error;
    }
  }

  /** Accounts referenced by movements cannot be deleted (the database refuses) — deactivate instead. */
  async remove(userId, id) {
    try {
      await withTransaction(async (tx) => {
        const account = await AccountDao.findOwned(userId, id, { tx });
        if (!account) throw new NotFoundError("Conta não encontrada.");
        await AccountDao.deleteOwned(userId, id, { tx });
        await AuditService.record(
          { userId, action: "account.deleted", entityType: "financial_account", entityId: id, metadata: { name: account.name, initialBalanceCents: account.initialBalanceCents } },
          { tx },
        );
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new ConflictError("Esta conta possui movimentações e não pode ser excluída. Desative-a.");
      throw error;
    }
  }

  /**
   * Resolves the account a payment moves: explicit id (must be the user's and
   * active), the primary account when omitted, or none when `null`.
   */
  async resolvePaymentAccount(userId, accountId, options = {}) {
    if (accountId === null) return null;
    if (accountId === undefined) return (await AccountDao.findPrimaryActive(userId, options))?.id ?? null;
    const account = await AccountDao.findActive(userId, accountId, options);
    if (!account) throw new ValidationError("Conta inválida.", { accountId: "Escolha uma conta ativa." });
    return account.id;
  }
}

export default new AccountService();
