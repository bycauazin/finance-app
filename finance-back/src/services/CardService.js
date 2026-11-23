import AccountEntryDao from "../daos/AccountEntryDao.js";
import CardPurchaseDao from "../daos/CardPurchaseDao.js";
import CreditCardDao from "../daos/CreditCardDao.js";
import MonthItemDao from "../daos/MonthItemDao.js";
import PrepaymentDao from "../daos/PrepaymentDao.js";
import RecurringItemDao from "../daos/RecurringItemDao.js";
import { withTransaction } from "../database/transaction.js";
import WishService from "./WishService.js";
import { ConflictError, NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.js";
import { installmentIn, installmentSchedule, invoiceMonthFor, lastInstallmentMonth, prepaidFrom } from "../utils/cardUtils.js";
import { addMonthsToYearMonth, civilDateToDb, currentYearMonth, dbToCivilDate, dbToYearMonth, dueDateIn, todayIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatMonthShort } from "../utils/monthLabel.js";
import { formatBRL } from "../utils/moneyUtils.js";
import AuditService from "./AuditService.js";
import CategoryService from "./CategoryService.js";

const UPCOMING_MONTHS = 6;
const duplicateName = () => new ConflictError("Já existe um cartão com esse nome.", { name: "Já existe um cartão com esse nome." });

/**
 * Credit cards. Each card has one invoice line per month in the sheet
 * (source CARD_INVOICE): amount = installments of that month + subscriptions
 * charged on the card (fixed bills with a card) + "other spending" typed by
 * the user (extraCents). Paid invoices are frozen; pending ones are
 * recalculated whenever purchases or subscriptions change.
 */
class CardService {
  /** Purchase in the shape used by the pure card utils (firstMonth as "YYYY-MM"). */
  plain(purchase) {
    return {
      id: purchase.id,
      description: purchase.description,
      icon: purchase.icon,
      color: purchase.color,
      totalCents: purchase.totalCents,
      installmentCount: purchase.installmentCount,
      firstMonth: dbToYearMonth(purchase.firstMonth),
      categoryId: purchase.categoryId ?? null,
      prepayments: (purchase.prepayments ?? []).map((p) => this.prepaymentDto(p)),
    };
  }

  /** Installments paid ahead of time (shared shape with loans). */
  prepaymentDto(p) {
    return {
      id: p.id,
      fromNumber: p.fromNumber,
      toNumber: p.toNumber,
      count: p.toNumber - p.fromNumber + 1,
      originalCents: p.originalCents,
      paidCents: p.paidCents,
      discountCents: p.originalCents - p.paidCents,
      date: dbToCivilDate(p.date),
      invoiceMonth: p.invoiceMonth ? dbToYearMonth(p.invoiceMonth) : null,
      monthItemId: p.monthItemId ?? null,
    };
  }

  /** Installments charged in invoice `ym`: [{ purchaseId, description, number, count, amountCents }]. */
  breakdown(purchases, ym) {
    const rows = [];
    for (const p of purchases.map((x) => (x.firstMonth instanceof Date ? this.plain(x) : x))) {
      const inst = installmentIn(p, ym);
      if (inst && inst.number < prepaidFrom(p)) {
        rows.push({ purchaseId: p.id, description: p.description, icon: p.icon, color: p.color, categoryId: p.categoryId ?? null, number: inst.number, count: p.installmentCount, amountCents: inst.amountCents });
      }
      for (const pre of p.prepayments ?? []) {
        if (pre.invoiceMonth !== ym) continue;
        rows.push({
          purchaseId: p.id,
          prepaymentId: pre.id,
          description: `${p.description} · adiantamento`,
          icon: p.icon,
          color: p.color,
          categoryId: p.categoryId ?? null,
          number: pre.fromNumber,
          toNumber: pre.toNumber,
          count: p.installmentCount,
          discountCents: pre.discountCents,
          amountCents: pre.paidCents,
        });
      }
    }
    return rows.sort((a, b) => b.amountCents - a.amountCents);
  }

  installmentsTotal(purchases, ym) {
    return this.breakdown(purchases, ym).reduce((t, r) => t + r.amountCents, 0);
  }

  /** Subscriptions charged in invoice `ym`: [{ recurringItemId, name, icon, color, amountCents }]. */
  subscriptionsIn(subscriptions, ym) {
    return subscriptions
      .filter((s) => dbToYearMonth(s.startMonth) <= ym && (!s.endMonth || dbToYearMonth(s.endMonth) >= ym))
      .map((s) => ({ recurringItemId: s.id, name: s.name, icon: s.icon, color: s.color, categoryId: s.categoryId ?? null, amountCents: s.amountCents }));
  }

  /** Everything the app knows is charged in invoice `ym`: installments + subscriptions. */
  chargesTotal(purchases, subscriptions, ym) {
    return this.installmentsTotal(purchases, ym) + this.subscriptionsIn(subscriptions, ym).reduce((t, s) => t + s.amountCents, 0);
  }

  /** Values of the invoice line of `card` in month `ym`. */
  invoiceValues(card, purchases, subscriptions, ym, extraCents = 0) {
    return {
      kind: "EXPENSE",
      name: card.name,
      icon: card.icon,
      color: card.color,
      amountCents: this.chargesTotal(purchases, subscriptions, ym) + extraCents,
      dueDate: civilDateToDb(dueDateIn(ym, card.dueDay)),
    };
  }

  /** Rows to insert for the invoices of month `ym` (MonthService.materialize). */
  async invoiceRows(userId, ym, options = {}) {
    const month = yearMonthToDb(ym);
    const cards = await CreditCardDao.findActiveInMonth(userId, month, options);
    if (cards.length === 0) return [];
    const ids = cards.map((c) => c.id);
    const [purchases, subscriptions] = await Promise.all([CardPurchaseDao.listStartedBy(userId, ids, month, options), RecurringItemDao.listByCards(userId, ids, options)]);
    return cards.map((card) => ({
      userId,
      month,
      source: "CARD_INVOICE",
      cardId: card.id,
      ...this.invoiceValues(
        card,
        purchases.filter((p) => p.cardId === card.id),
        subscriptions.filter((s) => s.cardId === card.id),
        ym,
      ),
    }));
  }

  /** Re-applies card data, installments and subscriptions to its pending invoices. */
  async refreshInvoices(userId, cardId, options = {}) {
    const card = await CreditCardDao.findOwned(userId, cardId, options);
    if (!card) return;
    const [purchases, subscriptions, lines] = await Promise.all([
      CardPurchaseDao.listByCard(userId, cardId, options),
      RecurringItemDao.listByCards(userId, [cardId], options),
      MonthItemDao.listByCard(userId, cardId, { status: "PENDING" }, options),
    ]);
    for (const line of lines) {
      await MonthItemDao.updateById(line.id, this.invoiceValues(card, purchases, subscriptions, dbToYearMonth(line.month), line.extraCents), options);
    }
  }

  /** Total charged (installments + subscriptions) in the invoice of `cardId` for `ym`. */
  async chargesFor(userId, cardId, ym, options = {}) {
    const [purchases, subscriptions] = await Promise.all([CardPurchaseDao.listByCard(userId, cardId, options), RecurringItemDao.listByCards(userId, [cardId], options)]);
    return this.chargesTotal(purchases, subscriptions, ym);
  }

  /** Pending invoice lines about to be deleted must not have parts paid ahead. */
  async assertNoAdvances(userId, invoiceWhere, options) {
    if ((await AccountEntryDao.countInvoiceAdvances(userId, invoiceWhere, options)) > 0) {
      throw new ConflictError("Uma fatura em aberto deste cartão tem adiantamento. Desfaça o adiantamento na fatura antes.");
    }
  }

  /** A card with subscriptions still running can't be switched off or deleted. */
  async assertNoActiveSubscriptions(userId, cardId, options) {
    const today = currentYearMonth();
    const running = (await RecurringItemDao.listByCards(userId, [cardId], options)).filter((s) => !s.endMonth || dbToYearMonth(s.endMonth) >= today);
    if (running.length > 0) {
      throw new ConflictError(`Este cartão tem assinaturas (${running.map((s) => s.name).join(", ")}). Mude-as para outro cartão ou para Pix/débito antes.`);
    }
  }

  /** Status of each invoice month of a card: Map("YYYY-MM" → line). */
  linesByMonth(lines) {
    return new Map(lines.map((l) => [dbToYearMonth(l.month), l]));
  }

  /** Installment status: before the card was added to the app counts as paid. */
  installmentStatus(card, lines, ym) {
    if (ym < dbToYearMonth(card.startMonth)) return "PAID";
    return lines.get(ym)?.status ?? "PENDING";
  }

  purchaseDto(card, purchase, lines) {
    const plain = this.plain(purchase);
    const from = prepaidFrom(plain);
    const installments = installmentSchedule(plain).map((i) => ({ ...i, status: i.number >= from ? "PREPAID" : this.installmentStatus(card, lines, i.month) }));
    const paid = installments.filter((i) => i.status !== "PENDING");
    // A prepayment is still to pay while the invoice it went to is open.
    const openPrepaid = plain.prepayments.filter((p) => this.installmentStatus(card, lines, p.invoiceMonth) !== "PAID");
    const lockedByApp = plain.prepayments.length > 0 || installments.some((i) => i.status === "PAID" && i.month >= dbToYearMonth(card.startMonth));
    return {
      ...plain,
      cardId: purchase.cardId,
      purchaseDate: dbToCivilDate(purchase.purchaseDate),
      lastMonth: lastInstallmentMonth(plain),
      notes: purchase.notes,
      installments,
      paidCount: paid.length,
      remainingCents: installments.filter((i) => i.status === "PENDING").reduce((t, i) => t + i.amountCents, 0) + openPrepaid.reduce((t, p) => t + p.paidCents, 0),
      isFinished: paid.length === installments.length && openPrepaid.length === 0,
      discountCents: plain.prepayments.reduce((t, p) => t + p.discountCents, 0),
      /** Has installments in invoices paid in the app: only name, icon and notes can change. */
      isLocked: lockedByApp,
    };
  }

  /**
   * `advances`: INVOICE_ADVANCE entries of this card's invoice lines. An open
   * invoice shows what is left to pay; the credit in use goes down too.
   */
  cardDto(card, purchases, lines, subscriptions = [], today = currentYearMonth(), advances = []) {
    const byMonth = this.linesByMonth(lines);
    const advancedOn = (line) => (line ? advances.filter((a) => a.invoiceItemId === line.id).reduce((t, a) => t - a.amountCents, 0) : 0);
    const purchaseDtos = purchases.map((p) => this.purchaseDto(card, p, byMonth));
    const startMonth = dbToYearMonth(card.startMonth);
    const firstShown = today < startMonth ? startMonth : today;
    const upcoming = Array.from({ length: UPCOMING_MONTHS }, (_, i) => {
      const ym = addMonthsToYearMonth(firstShown, i);
      const line = byMonth.get(ym);
      const totalCents = line && line.status === "PAID" ? line.amountCents : this.chargesTotal(purchases, subscriptions, ym) + (line?.extraCents ?? 0);
      const advancedCents = line && line.status !== "PAID" ? advancedOn(line) : 0;
      // amountCents = what is left to pay (the total minus parts paid ahead)
      return { month: ym, amountCents: Math.max(0, totalCents - advancedCents), totalCents, advancedCents, status: line?.status ?? "PENDING", monthItemId: line?.id ?? null };
    });
    const openAdvances = lines.filter((l) => l.status === "PENDING").reduce((t, l) => t + advancedOn(l), 0);
    const unpaidInstallments = purchaseDtos.reduce((t, p) => t + p.remainingCents, 0);
    const pendingExtras = lines.filter((l) => l.status === "PENDING" && dbToYearMonth(l.month) >= today).reduce((t, l) => t + l.extraCents, 0);
    return {
      id: card.id,
      name: card.name,
      icon: card.icon,
      color: card.color,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      limitCents: card.limitCents,
      startMonth,
      isActive: card.isActive,
      /** Credit in use: installments not yet paid + other spending on open invoices. */
      usedCents: Math.max(0, unpaidInstallments + pendingExtras - openAdvances),
      upcoming,
      activePurchaseCount: purchaseDtos.filter((p) => !p.isFinished).length,
      purchases: purchaseDtos,
      /** Subscriptions charged on this card, still running. */
      subscriptions: subscriptions
        .filter((s) => !s.endMonth || dbToYearMonth(s.endMonth) >= today)
        .map((s) => ({ id: s.id, name: s.name, icon: s.icon, color: s.color, amountCents: s.amountCents, startMonth: dbToYearMonth(s.startMonth), endMonth: s.endMonth ? dbToYearMonth(s.endMonth) : null })),
    };
  }

  async findCardOrThrow(userId, id, options) {
    const card = await CreditCardDao.findOwned(userId, id, options);
    if (!card) throw new NotFoundError("Cartão não encontrado.");
    return card;
  }

  async list(userId, filters) {
    const cards = await CreditCardDao.list(userId, filters);
    if (cards.length === 0) return [];
    const ids = cards.map((c) => c.id);
    const [purchases, lines, subscriptions] = await Promise.all([
      CardPurchaseDao.listByCards(userId, ids),
      MonthItemDao.listByCards(userId, ids),
      RecurringItemDao.listByCards(userId, ids),
    ]);
    const advances = await AccountEntryDao.listInvoiceAdvances(userId, lines.map((l) => l.id));
    const today = currentYearMonth();
    return cards.map((card) =>
      this.cardDto(
        card,
        purchases.filter((p) => p.cardId === card.id),
        lines.filter((l) => l.cardId === card.id),
        subscriptions.filter((s) => s.cardId === card.id),
        today,
        advances,
      ),
    );
  }

  async get(userId, id, options = {}) {
    const card = await this.findCardOrThrow(userId, id, options);
    const [purchases, lines, subscriptions] = await Promise.all([
      CardPurchaseDao.listByCard(userId, id, options),
      MonthItemDao.listByCard(userId, id, {}, options),
      RecurringItemDao.listByCards(userId, [id], options),
    ]);
    const advances = await AccountEntryDao.listInvoiceAdvances(userId, lines.map((l) => l.id), options);
    return this.cardDto(card, purchases, lines, subscriptions, currentYearMonth(), advances);
  }

  async create(userId, input) {
    try {
      const card = await CreditCardDao.create(userId, {
        name: input.name,
        icon: input.icon,
        color: input.color,
        closingDay: input.closingDay,
        dueDay: input.dueDay,
        limitCents: input.limitCents ?? null,
        startMonth: yearMonthToDb(input.startMonth ?? currentYearMonth()),
      });
      return this.cardDto(card, [], []);
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName();
      throw error;
    }
  }

  /**
   * Edits a card. Deactivating removes its open invoices from this month on
   * (paid ones stay as history). Moving the start month later removes open
   * invoices before it.
   */
  async update(userId, id, input) {
    try {
      return await withTransaction(async (tx) => {
        const before = await this.findCardOrThrow(userId, id, { tx });
        if (before.isActive && input.isActive === false) await this.assertNoActiveSubscriptions(userId, id, { tx });
        const data = { ...input };
        if ("limitCents" in input) data.limitCents = input.limitCents ?? null;
        if (input.startMonth) {
          data.startMonth = yearMonthToDb(input.startMonth);
          const paidBefore = (await MonthItemDao.listByCard(userId, id, { status: "PAID" }, { tx })).find((l) => dbToYearMonth(l.month) < input.startMonth);
          if (paidBefore) {
            throw new ValidationError("Já existe fatura paga antes desse mês.", { startMonth: `A fatura de ${formatMonthShort(dbToYearMonth(paidBefore.month))} já está paga.` });
          }
          await this.assertNoAdvances(userId, { cardId: id, status: { not: "PAID" }, month: { lt: data.startMonth } }, { tx });
          await MonthItemDao.deleteManyOwned(userId, { cardId: id, status: { not: "PAID" }, month: { lt: data.startMonth } }, { tx });
        }
        await CreditCardDao.updateOwned(userId, id, data, { tx });
        if (before.isActive && input.isActive === false) {
          await this.assertNoAdvances(userId, { cardId: id, status: { not: "PAID" }, month: { gte: yearMonthToDb(currentYearMonth()) } }, { tx });
          await MonthItemDao.deleteManyOwned(userId, { cardId: id, status: { not: "PAID" }, month: { gte: yearMonthToDb(currentYearMonth()) } }, { tx });
        }
        await this.refreshInvoices(userId, id, { tx });
        return this.get(userId, id, { tx });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName();
      throw error;
    }
  }

  /** A card with paid invoices keeps its history: deactivate it instead. */
  async remove(userId, id) {
    await withTransaction(async (tx) => {
      const card = await this.findCardOrThrow(userId, id, { tx });
      const paid = await MonthItemDao.listByCard(userId, id, { status: "PAID" }, { tx });
      if (paid.length > 0) throw new ConflictError("Este cartão tem faturas pagas e não pode ser excluído. Desative-o.");
      await this.assertNoActiveSubscriptions(userId, id, { tx });
      if ((await RecurringItemDao.listByCards(userId, [id], { tx })).length > 0) {
        throw new ConflictError("Este cartão tem assinaturas antigas ligadas a ele. Desative-o em vez de excluir.");
      }
      await this.assertNoAdvances(userId, { cardId: id }, { tx });
      await MonthItemDao.deleteByCard(userId, id, { tx });
      await CardPurchaseDao.deleteByCard(userId, id, { tx });
      await CreditCardDao.deleteOwned(userId, id, { tx });
      await AuditService.record({ userId, action: "card.deleted", entityType: "credit_card", entityId: id, metadata: { name: card.name } }, { tx });
    });
  }

  // ───────────── Purchases ─────────────

  async findPurchaseOrThrow(userId, id, options) {
    const purchase = await CardPurchaseDao.findOwned(userId, id, options);
    if (!purchase) throw new NotFoundError("Compra não encontrada.");
    return purchase;
  }

  /** Refuses schedules that would change an invoice already paid in the app. */
  async assertInvoicesOpen(userId, card, schedule, options) {
    const start = dbToYearMonth(card.startMonth);
    const paid = new Set((await MonthItemDao.listByCard(userId, card.id, { status: "PAID" }, options)).map((l) => dbToYearMonth(l.month)));
    const hit = schedule.find((i) => i.month >= start && paid.has(i.month));
    if (hit) {
      throw new ConflictError(`A fatura de ${formatMonthShort(hit.month)} deste cartão já está paga. Desfaça o pagamento dela ou lance a compra em uma fatura seguinte.`, {
        firstMonth: "Fatura já paga.",
      });
    }
  }

  purchaseValues(card, input) {
    const firstMonth = input.firstMonth ?? invoiceMonthFor(input.purchaseDate, card.closingDay, card.dueDay);
    return {
      description: input.description,
      totalCents: input.totalCents,
      installmentCount: input.installmentCount,
      purchaseDate: civilDateToDb(input.purchaseDate),
      firstMonth: yearMonthToDb(firstMonth),
      icon: input.icon,
      color: input.color,
      notes: input.notes ?? null,
      categoryId: input.categoryId ?? null,
    };
  }

  async createPurchase(userId, cardId, input) {
    return withTransaction(async (tx) => {
      const card = await this.findCardOrThrow(userId, cardId, { tx });
      const data = this.purchaseValues(card, { ...input, categoryId: await CategoryService.resolveFor(userId, input.categoryId, "EXPENSE", { tx }) });
      await this.assertInvoicesOpen(userId, card, installmentSchedule({ ...data, firstMonth: dbToYearMonth(data.firstMonth) }), { tx });
      const purchase = await CardPurchaseDao.create(userId, { ...data, cardId }, { tx });
      if (input.wishId) {
        await WishService.recordPurchase(userId, input.wishId, { date: input.purchaseDate, actualCents: purchase.totalCents, paymentMethod: "CREDIT" }, { tx });
      }
      await this.refreshInvoices(userId, cardId, { tx });
      const lines = this.linesByMonth(await MonthItemDao.listByCard(userId, cardId, {}, { tx }));
      return this.purchaseDto(card, purchase, lines);
    });
  }

  /** Purchases with installments in paid invoices only accept cosmetic changes. */
  async updatePurchase(userId, id, input) {
    return withTransaction(async (tx) => {
      const purchase = await this.findPurchaseOrThrow(userId, id, { tx });
      const card = await this.findCardOrThrow(userId, purchase.cardId, { tx });
      const lines = this.linesByMonth(await MonthItemDao.listByCard(userId, card.id, {}, { tx }));
      const current = this.purchaseDto(card, purchase, lines);

      const money = ["totalCents", "installmentCount", "purchaseDate", "firstMonth"].some((k) => k in input);
      const data = {};
      for (const k of ["description", "icon", "color"]) if (k in input) data[k] = input[k];
      if ("notes" in input) data.notes = input.notes ?? null;
      if ("categoryId" in input) data.categoryId = await CategoryService.resolveFor(userId, input.categoryId, "EXPENSE", { tx });
      if (money) {
        if (current.isLocked) {
          throw new ConflictError("Esta compra já tem parcelas pagas ou adiantadas. Só dá para mudar nome, ícone e observações.");
        }
        const merged = {
          totalCents: input.totalCents ?? purchase.totalCents,
          installmentCount: input.installmentCount ?? purchase.installmentCount,
          purchaseDate: input.purchaseDate ?? dbToCivilDate(purchase.purchaseDate),
          firstMonth: input.firstMonth ?? (input.purchaseDate ? undefined : dbToYearMonth(purchase.firstMonth)),
        };
        if (merged.totalCents < merged.installmentCount) {
          throw new ValidationError("Valor menor que o número de parcelas.", { totalCents: "Cada parcela precisa ter pelo menos 1 centavo." });
        }
        const values = this.purchaseValues(card, { ...purchase, ...merged, notes: purchase.notes });
        await this.assertInvoicesOpen(userId, card, installmentSchedule({ ...values, firstMonth: dbToYearMonth(values.firstMonth) }), { tx });
        Object.assign(data, { totalCents: values.totalCents, installmentCount: values.installmentCount, purchaseDate: values.purchaseDate, firstMonth: values.firstMonth });
      }
      const updated = await CardPurchaseDao.updateOwned(userId, id, data, { tx });
      if (money) await this.refreshInvoices(userId, card.id, { tx });
      return this.purchaseDto(card, updated, lines);
    });
  }

  async removePurchase(userId, id) {
    await withTransaction(async (tx) => {
      const purchase = await this.findPurchaseOrThrow(userId, id, { tx });
      const card = await this.findCardOrThrow(userId, purchase.cardId, { tx });
      const lines = this.linesByMonth(await MonthItemDao.listByCard(userId, card.id, {}, { tx }));
      if (this.purchaseDto(card, purchase, lines).isLocked) {
        throw new ConflictError("Esta compra já tem parcelas pagas ou adiantadas e não pode ser excluída.");
      }
      await CardPurchaseDao.deleteOwned(userId, id, { tx });
      await this.refreshInvoices(userId, card.id, { tx });
    });
  }

  // ───────────── Paying installments ahead of time ─────────────

  /**
   * Pays the last `count` open installments of a purchase ahead of time. Like
   * the card issuers, the amount paid (with the discount) is charged in the
   * invoice open on `date` (default today) and those installments leave the
   * future invoices.
   */
  async prepayPurchase(userId, purchaseId, input) {
    return withTransaction(async (tx) => {
      const purchase = await this.findPurchaseOrThrow(userId, purchaseId, { tx });
      const card = await this.findCardOrThrow(userId, purchase.cardId, { tx });
      const date = input.date ?? todayIn();
      if (date > todayIn()) throw new ValidationError("A data não pode ser no futuro.", { date: "Escolha hoje ou um dia anterior." });
      const invoiceMonth = invoiceMonthFor(date, card.closingDay, card.dueDay);
      const lines = this.linesByMonth(await MonthItemDao.listByCard(userId, card.id, {}, { tx }));
      if (lines.get(invoiceMonth)?.status === "PAID") {
        throw new ConflictError(`A fatura de ${formatMonthShort(invoiceMonth)} deste cartão já está paga. Desfaça o pagamento dela para lançar o adiantamento.`);
      }

      const dto = this.purchaseDto(card, purchase, lines);
      // Only installments of later invoices, still open, can be paid ahead.
      const open = dto.installments.filter((i) => i.status === "PENDING" && i.month > invoiceMonth);
      if (open.length === 0) throw new ConflictError("Esta compra não tem parcelas futuras para adiantar.");
      if (input.count > open.length) {
        throw new ValidationError("Parcelas demais.", { count: `Dá para adiantar até ${open.length} ${open.length === 1 ? "parcela" : "parcelas"}.` });
      }
      const chosen = open.slice(-input.count);
      if (chosen.at(-1).number !== prepaidFrom(dto) - 1) throw new ConflictError("As últimas parcelas desta compra já estão pagas: não dá para adiantar.");
      const originalCents = chosen.reduce((t, i) => t + i.amountCents, 0);
      if (input.paidCents > originalCents) {
        throw new ValidationError("Valor maior que o das parcelas.", { paidCents: `As parcelas somam ${formatBRL(originalCents)}.` });
      }

      const created = await PrepaymentDao.create(
        userId,
        {
          purchaseId,
          fromNumber: chosen[0].number,
          toNumber: chosen.at(-1).number,
          originalCents,
          paidCents: input.paidCents,
          date: civilDateToDb(date),
          invoiceMonth: yearMonthToDb(invoiceMonth),
        },
        { tx },
      );
      await this.refreshInvoices(userId, card.id, { tx });
      await AuditService.record(
        { userId, action: "card_purchase.prepaid", entityType: "card_purchase", entityId: purchaseId, metadata: { prepaymentId: created.id, originalCents, paidCents: input.paidCents } },
        { tx },
      );
      return this.purchaseDto(card, await this.findPurchaseOrThrow(userId, purchaseId, { tx }), lines);
    });
  }

  /** Undoes the latest prepayment of a purchase, while its invoice is still open. */
  async removePrepayment(userId, purchaseId, prepaymentId) {
    return withTransaction(async (tx) => {
      const purchase = await this.findPurchaseOrThrow(userId, purchaseId, { tx });
      const prepayment = purchase.prepayments.find((p) => p.id === prepaymentId);
      if (!prepayment) throw new NotFoundError("Adiantamento não encontrado.");
      const card = await this.findCardOrThrow(userId, purchase.cardId, { tx });
      const lines = this.linesByMonth(await MonthItemDao.listByCard(userId, card.id, {}, { tx }));
      const invoiceMonth = dbToYearMonth(prepayment.invoiceMonth);
      if (lines.get(invoiceMonth)?.status === "PAID") {
        throw new ConflictError(`A fatura de ${formatMonthShort(invoiceMonth)} com esse adiantamento já está paga. Desfaça o pagamento dela antes.`);
      }
      if (prepayment.fromNumber !== prepaidFrom(purchase)) throw new ConflictError("Desfaça primeiro o adiantamento mais recente desta compra.");
      await PrepaymentDao.deleteOwned(userId, prepaymentId, { tx });
      await this.refreshInvoices(userId, card.id, { tx });
      await AuditService.record(
        { userId, action: "card_purchase.prepayment_undone", entityType: "card_purchase", entityId: purchaseId, metadata: { prepaymentId, paidCents: prepayment.paidCents } },
        { tx },
      );
      return this.purchaseDto(card, await this.findPurchaseOrThrow(userId, purchaseId, { tx }), lines);
    });
  }
}

export default new CardService();
