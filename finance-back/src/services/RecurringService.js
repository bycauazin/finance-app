import CreditCardDao from "../daos/CreditCardDao.js";
import MonthItemDao from "../daos/MonthItemDao.js";
import RecurringItemDao from "../daos/RecurringItemDao.js";
import { withTransaction } from "../database/transaction.js";
import { NotFoundError, ValidationError } from "../shared/errors.js";
import { addMonthsToYearMonth, civilDateToDb, currentYearMonth, dbToYearMonth, dueDateIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatMonthShort } from "../utils/monthLabel.js";
import AuditService from "./AuditService.js";
import CardService from "./CardService.js";
import CategoryService from "./CategoryService.js";

/**
 * Fixed bills and salary. A rule repeats monthly from `startMonth` to
 * `endMonth`. Changes apply "from month X on": earlier months keep their values.
 * A bill with `cardId` is a subscription on that card: it has no line of its
 * own and is charged inside the card invoice of each month.
 */
class RecurringService {
  toDto(rule, today = currentYearMonth()) {
    const startMonth = dbToYearMonth(rule.startMonth);
    const endMonth = rule.endMonth ? dbToYearMonth(rule.endMonth) : null;
    return {
      id: rule.id,
      kind: rule.kind,
      name: rule.name,
      amountCents: rule.amountCents,
      dayOfMonth: rule.dayOfMonth,
      startMonth,
      endMonth,
      icon: rule.icon,
      color: rule.color,
      notes: rule.notes,
      /** Subscription charged on this card (inside its invoice), or null. */
      cardId: rule.cardId ?? null,
      categoryId: rule.categoryId ?? null,
      /** Still repeating this month or later. */
      isActive: !endMonth || endMonth >= today,
    };
  }

  /** Values an occurrence takes from its rule in month `ym`. */
  occurrenceValues(rule, ym) {
    return {
      kind: rule.kind,
      name: rule.name,
      icon: rule.icon,
      color: rule.color,
      categoryId: rule.categoryId ?? null,
      amountCents: rule.amountCents,
      dueDate: rule.dayOfMonth ? civilDateToDb(dueDateIn(ym, rule.dayOfMonth)) : null,
    };
  }

  async findOwnedOrThrow(userId, id, options) {
    const rule = await RecurringItemDao.findOwned(userId, id, options);
    if (!rule) throw new NotFoundError("Conta fixa não encontrada.");
    return rule;
  }

  async list(userId, { status }) {
    const today = currentYearMonth();
    const rules = await RecurringItemDao.list(userId, status === "active" ? { activeFrom: yearMonthToDb(today) } : {});
    return rules.map((r) => this.toDto(r, today));
  }

  /** A subscription needs a bill (not the salary) and an active card of the user. */
  async assertCard(userId, kind, cardId, options) {
    if (!cardId) return;
    if (kind !== "EXPENSE") throw new ValidationError("Só contas a pagar podem ser cobradas no cartão.", { cardId: "O salário não vai no cartão." });
    const card = await CreditCardDao.findOwned(userId, cardId, options);
    if (!card || !card.isActive) throw new ValidationError("Cartão inválido.", { cardId: "Escolha um cartão ativo." });
  }

  /**
   * A paid invoice is frozen: a subscription may not start, change or stop
   * inside it (the amount paid would no longer match its details).
   */
  async assertInvoicesOpen(userId, cardId, fromMonth, endMonth, field, options) {
    const paid = (await MonthItemDao.listByCard(userId, cardId, { status: "PAID" }, options)).find((l) => {
      const ym = dbToYearMonth(l.month);
      return ym >= fromMonth && (!endMonth || ym <= endMonth);
    });
    if (paid) {
      const ym = dbToYearMonth(paid.month);
      const next = formatMonthShort(addMonthsToYearMonth(ym, 1));
      throw new ValidationError(`A fatura de ${formatMonthShort(ym)} desse cartão já foi paga. Use a partir de ${next}.`, { [field]: `Use a partir de ${next}.` });
    }
  }

  async create(userId, input) {
    return withTransaction(async (tx) => {
      await this.assertCard(userId, input.kind, input.cardId, { tx });
      if (input.cardId) await this.assertInvoicesOpen(userId, input.cardId, input.startMonth, input.endMonth ?? null, "startMonth", { tx });
      const rule = await RecurringItemDao.create(
        userId,
        {
          kind: input.kind,
          name: input.name,
          amountCents: input.amountCents,
          dayOfMonth: input.dayOfMonth ?? null,
          startMonth: yearMonthToDb(input.startMonth),
          endMonth: input.endMonth ? yearMonthToDb(input.endMonth) : null,
          icon: input.icon,
          color: input.color,
          notes: input.notes ?? null,
          cardId: input.cardId ?? null,
          categoryId: (await CategoryService.resolveFor(userId, input.categoryId, input.kind, { tx })) ?? null,
        },
        { tx },
      );
      if (rule.cardId) await CardService.refreshInvoices(userId, rule.cardId, { tx });
      return this.toDto(rule);
    });
  }

  /**
   * Moving a bill onto/off a card from `fromMonth` must not count a month
   * twice: refuses when that month was already paid the other way.
   */
  async assertCardSwitch(userId, rule, fromMonth, newCardId, amountChanged, options) {
    const oldCardId = rule.cardId ?? null;
    const end = rule.endMonth ? dbToYearMonth(rule.endMonth) : null;
    if (newCardId === oldCardId) {
      // same card: a new price can only apply to open invoices
      if (newCardId && amountChanged) await this.assertInvoicesOpen(userId, newCardId, fromMonth, end, "fromMonth", options);
      return;
    }
    if (newCardId) {
      await this.assertInvoicesOpen(userId, newCardId, fromMonth, end, "fromMonth", options);
      const paid = await MonthItemDao.findPaidOccurrenceFrom(userId, rule.id, yearMonthToDb(fromMonth), options);
      if (paid) {
        const next = formatMonthShort(addMonthsToYearMonth(dbToYearMonth(paid.month), 1));
        throw new ValidationError(`${rule.name} de ${formatMonthShort(dbToYearMonth(paid.month))} já foi pago fora do cartão.`, { fromMonth: `Mude a partir de ${next}.` });
      }
    }
    if (oldCardId) {
      const paidInvoice = (await MonthItemDao.listByCard(userId, oldCardId, { status: "PAID" }, options)).find((l) => {
        const ym = dbToYearMonth(l.month);
        return ym >= fromMonth && (!end || ym <= end);
      });
      if (paidInvoice) {
        const ym = dbToYearMonth(paidInvoice.month);
        throw new ValidationError(`A fatura de ${formatMonthShort(ym)} com ${rule.name} já foi paga.`, { fromMonth: `Mude a partir de ${formatMonthShort(addMonthsToYearMonth(ym, 1))}.` });
      }
    }
  }

  /** Re-applies the rule to its pending, not individually edited lines from `fromMonth` on. */
  async refreshFollowingOccurrences(rule, fromMonth, options) {
    const occurrences = await MonthItemDao.listFollowingOccurrences(rule.userId, rule.id, yearMonthToDb(fromMonth), options);
    for (const occ of occurrences) {
      const { kind: _kind, ...values } = this.occurrenceValues(rule, dbToYearMonth(occ.month));
      await MonthItemDao.updateById(occ.id, values, options);
    }
  }

  /**
   * Changes a rule from `fromMonth` on. If the rule started earlier, it is
   * closed at fromMonth−1 and a new rule takes over (future lines move to it).
   */
  async update(userId, id, { fromMonth, ...changes }) {
    return withTransaction(async (tx) => {
      const rule = await this.findOwnedOrThrow(userId, id, { tx });
      const start = dbToYearMonth(rule.startMonth);
      const end = rule.endMonth ? dbToYearMonth(rule.endMonth) : null;
      if (fromMonth < start || (end && fromMonth > end)) {
        throw new ValidationError("Esse mês está fora do período desta conta fixa.", { fromMonth: "Mês fora do período." });
      }
      const data = { ...changes };
      if ("notes" in changes) data.notes = changes.notes ?? null;
      if ("categoryId" in changes) data.categoryId = await CategoryService.resolveFor(userId, changes.categoryId, rule.kind, { tx });
      const oldCardId = rule.cardId ?? null;
      const newCardId = "cardId" in changes ? (changes.cardId ?? null) : oldCardId;
      if ("cardId" in changes) data.cardId = newCardId;
      if (newCardId !== oldCardId) await this.assertCard(userId, rule.kind, newCardId, { tx });
      await this.assertCardSwitch(userId, rule, fromMonth, newCardId, "amountCents" in changes, { tx });

      let target;
      if (fromMonth === start) {
        target = await RecurringItemDao.updateOwned(userId, id, data, { tx });
      } else {
        await RecurringItemDao.updateOwned(userId, id, { endMonth: yearMonthToDb(addMonthsToYearMonth(fromMonth, -1)) }, { tx });
        target = await RecurringItemDao.create(
          userId,
          {
            kind: rule.kind,
            name: rule.name,
            amountCents: rule.amountCents,
            dayOfMonth: rule.dayOfMonth,
            icon: rule.icon,
            color: rule.color,
            notes: rule.notes,
            cardId: rule.cardId,
            categoryId: rule.categoryId,
            ...data,
            startMonth: yearMonthToDb(fromMonth),
            endMonth: rule.endMonth,
          },
          { tx },
        );
        await MonthItemDao.moveOccurrences(userId, id, target.id, yearMonthToDb(fromMonth), { tx });
      }
      await this.refreshFollowingOccurrences(target, fromMonth, { tx });
      // On a card: its own lines from now on give way to the invoice.
      if (newCardId) await MonthItemDao.deleteUnpaidOccurrences(userId, target.id, yearMonthToDb(fromMonth), { tx });
      for (const cardId of new Set([oldCardId, newCardId].filter(Boolean))) await CardService.refreshInvoices(userId, cardId, { tx });
      return this.toDto(target);
    });
  }

  /**
   * Stops a rule: `fromMonth` is the first month without it. Unpaid lines from
   * then on are removed; paid lines stay as history. Ending at the first month
   * removes the whole series (the rule is deleted if nothing was ever paid).
   * @returns {Promise<object | null>} the rule, or null when deleted
   */
  async end(userId, id, fromMonth) {
    return withTransaction(async (tx) => {
      const rule = await this.findOwnedOrThrow(userId, id, { tx });
      const start = dbToYearMonth(rule.startMonth);
      const cut = fromMonth <= start ? start : fromMonth;
      if (rule.cardId) await this.assertInvoicesOpen(userId, rule.cardId, cut, rule.endMonth ? dbToYearMonth(rule.endMonth) : null, "fromMonth", { tx });
      await MonthItemDao.deleteUnpaidOccurrences(userId, id, yearMonthToDb(cut), { tx });

      if (fromMonth <= start && (await MonthItemDao.countByRule(userId, id, { tx })) === 0) {
        await RecurringItemDao.deleteOwned(userId, id, { tx });
        if (rule.cardId) await CardService.refreshInvoices(userId, rule.cardId, { tx });
        await AuditService.record({ userId, action: "recurring.deleted", entityType: "recurring_item", entityId: id, metadata: { name: rule.name } }, { tx });
        return null;
      }
      const lastMonth = addMonthsToYearMonth(cut, -1);
      const updated = await RecurringItemDao.updateOwned(userId, id, { endMonth: yearMonthToDb(lastMonth) }, { tx });
      if (rule.cardId) await CardService.refreshInvoices(userId, rule.cardId, { tx });
      await AuditService.record({ userId, action: "recurring.ended", entityType: "recurring_item", entityId: id, metadata: { name: rule.name, lastMonth } }, { tx });
      return this.toDto(updated);
    });
  }
}

export default new RecurringService();
