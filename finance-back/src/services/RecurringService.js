import MonthItemDao from "../daos/MonthItemDao.js";
import RecurringItemDao from "../daos/RecurringItemDao.js";
import { withTransaction } from "../database/transaction.js";
import { NotFoundError, ValidationError } from "../shared/errors.js";
import { addMonthsToYearMonth, civilDateToDb, currentYearMonth, dbToYearMonth, dueDateIn, yearMonthToDb } from "../utils/dateUtils.js";
import AuditService from "./AuditService.js";

/**
 * Fixed bills and salary. A rule repeats monthly from `startMonth` to
 * `endMonth`. Changes apply "from month X on": earlier months keep their values.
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

  async create(userId, input) {
    const rule = await RecurringItemDao.create(userId, {
      kind: input.kind,
      name: input.name,
      amountCents: input.amountCents,
      dayOfMonth: input.dayOfMonth ?? null,
      startMonth: yearMonthToDb(input.startMonth),
      endMonth: input.endMonth ? yearMonthToDb(input.endMonth) : null,
      icon: input.icon,
      color: input.color,
      notes: input.notes ?? null,
    });
    return this.toDto(rule);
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
            ...data,
            startMonth: yearMonthToDb(fromMonth),
            endMonth: rule.endMonth,
          },
          { tx },
        );
        await MonthItemDao.moveOccurrences(userId, id, target.id, yearMonthToDb(fromMonth), { tx });
      }
      await this.refreshFollowingOccurrences(target, fromMonth, { tx });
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
      await MonthItemDao.deleteUnpaidOccurrences(userId, id, yearMonthToDb(cut), { tx });

      if (fromMonth <= start && (await MonthItemDao.countByRule(userId, id, { tx })) === 0) {
        await RecurringItemDao.deleteOwned(userId, id, { tx });
        await AuditService.record({ userId, action: "recurring.deleted", entityType: "recurring_item", entityId: id, metadata: { name: rule.name } }, { tx });
        return null;
      }
      const lastMonth = addMonthsToYearMonth(cut, -1);
      const updated = await RecurringItemDao.updateOwned(userId, id, { endMonth: yearMonthToDb(lastMonth) }, { tx });
      await AuditService.record({ userId, action: "recurring.ended", entityType: "recurring_item", entityId: id, metadata: { name: rule.name, lastMonth } }, { tx });
      return this.toDto(updated);
    });
  }
}

export default new RecurringService();
