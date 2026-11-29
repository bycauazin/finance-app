import AccountEntryDao from "../daos/AccountEntryDao.js";
import CardPurchaseDao from "../daos/CardPurchaseDao.js";
import CreditCardDao from "../daos/CreditCardDao.js";
import LoanDao from "../daos/LoanDao.js";
import MonthItemDao from "../daos/MonthItemDao.js";
import PrepaymentDao from "../daos/PrepaymentDao.js";
import RecurringItemDao from "../daos/RecurringItemDao.js";
import { withTransaction } from "../database/transaction.js";
import WishService from "./WishService.js";
import { MAX_REPORT_MONTHS } from "../shared/constants.js";
import { withoutHistory } from "../shared/history.js";
import { ConflictError, NotFoundError, ValidationError } from "../shared/errors.js";
import { invoiceMonthFor } from "../utils/cardUtils.js";
import { addMonthsToYearMonth, civilDateToDb, currentYearMonth, daysInMonth, dbToCivilDate, dbToYearMonth, monthRange, todayIn, yearMonthToDb } from "../utils/dateUtils.js";
import { formatMonthShort } from "../utils/monthLabel.js";
import { formatBRL } from "../utils/moneyUtils.js";
import { summarizeMonth } from "../utils/monthSummary.js";
import AccountService from "./AccountService.js";
import AuditService from "./AuditService.js";
import CategoryService from "./CategoryService.js";
import CardService from "./CardService.js";
import LedgerService from "./LedgerService.js";
import LoanService from "./LoanService.js";
import RecurringService from "./RecurringService.js";

/** Bills by due day (no day last), then name — a stable checklist order. */
function sortItems(a, b) {
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return a.name.localeCompare(b.name, "pt-BR");
}

const timingOf = (ym, current) => (ym < current ? "past" : ym > current ? "future" : "current");

/** The monthly sheet: what to pay and receive, and whether it already was. */
class MonthService {
  toItemDto(item) {
    return {
      id: item.id,
      month: dbToYearMonth(item.month),
      kind: item.kind,
      source: item.source,
      recurringItemId: item.recurringItemId,
      cardId: item.cardId,
      loanId: item.loanId,
      installmentNumber: item.installmentNumber,
      extraCents: item.extraCents,
      name: item.name,
      icon: item.icon,
      color: item.color,
      amountCents: item.amountCents,
      dueDate: item.dueDate ? dbToCivilDate(item.dueDate) : null,
      status: item.status,
      paidAt: item.paidAt ? dbToCivilDate(item.paidAt) : null,
      accountId: item.accountId,
      categoryId: item.categoryId ?? null,
      isOverridden: item.isOverridden,
      notes: item.notes,
      // When the line was registered: breaks ties between one-off lines of the same day.
      createdAt: item.createdAt ? item.createdAt.toISOString() : null,
    };
  }

  /**
   * Fills month `ym` with the lines of fixed bills/salary, card invoices and
   * loan installments. Idempotent: unique keys (rule|card|loan, month) +
   * skipDuplicates mean it never duplicates, even when called concurrently.
   * No cron needed — a month fills when viewed.
   */
  async materialize(userId, ym, options = {}) {
    // Filling a month is automatic, not something the user did: it never goes to the Histórico.
    return withoutHistory(() => this.fillMonth(userId, ym, options));
  }

  async fillMonth(userId, ym, options = {}) {
    const month = yearMonthToDb(ym);
    const rules = await RecurringItemDao.findActiveInMonth(userId, month, options);
    const rows = [
      ...rules.map((rule) => ({ userId, month, source: "RECURRING", recurringItemId: rule.id, ...RecurringService.occurrenceValues(rule, ym) })),
      ...(await CardService.invoiceRows(userId, ym, options)),
      ...(await LoanService.installmentRows(userId, ym, options)),
    ];
    if (rows.length === 0) return 0;
    const { count } = await MonthItemDao.createOccurrences(rows, options);
    return count;
  }

  /**
   * Adds details to lines: the installments and subscriptions inside each
   * card invoice and the "n of N" of loan installments.
   */
  async enrich(userId, items) {
    const cardIds = [...new Set(items.filter((i) => i.cardId).map((i) => i.cardId))];
    const loanIds = [...new Set(items.filter((i) => i.loanId).map((i) => i.loanId))];
    const partIds = items.filter((i) => this.allowsParts(i)).map((i) => i.id);
    const [purchases, subscriptions, loans, advances] = await Promise.all([
      cardIds.length ? CardPurchaseDao.listByCards(userId, cardIds) : [],
      cardIds.length ? RecurringItemDao.listByCards(userId, cardIds) : [],
      loanIds.length ? LoanDao.findAllOwned(userId, { where: { id: { in: loanIds } }, select: { id: true, installmentCount: true } }) : [],
      AccountEntryDao.listInvoiceAdvances(userId, partIds),
    ]);
    const countByLoan = new Map(loans.map((l) => [l.id, l.installmentCount]));
    const partsOf = (item) => {
      const paidAhead = advances
        .filter((a) => a.invoiceItemId === item.id)
        .map((a) => ({ id: a.id, accountId: a.accountId, amountCents: -a.amountCents, date: dbToCivilDate(a.date) }));
      /** Parts already paid (card invoice paid ahead, or a bill paid in parts), and their total. */
      return { advances: paidAhead, advancedCents: paidAhead.reduce((t, a) => t + a.amountCents, 0) };
    };
    return items.map((item) => {
      if (item.cardId) {
        const breakdown = CardService.breakdown(purchases.filter((p) => p.cardId === item.cardId), item.month);
        const subs = CardService.subscriptionsIn(subscriptions.filter((s) => s.cardId === item.cardId), item.month);
        return {
          ...item,
          ...partsOf(item),
          invoice: {
            installments: breakdown,
            installmentsCents: breakdown.reduce((t, r) => t + r.amountCents, 0),
            subscriptions: subs,
            subscriptionsCents: subs.reduce((t, s) => t + s.amountCents, 0),
            extraCents: item.extraCents,
          },
        };
      }
      if (item.loanId) return { ...item, installment: { number: item.installmentNumber, count: countByLoan.get(item.loanId) ?? null } };
      return this.allowsParts(item) ? { ...item, ...partsOf(item) } : item;
    });
  }

  /**
   * Lines that can be paid in parts: bills to pay (fixed, one-off) and card
   * invoices. The money of each part leaves the account when it is paid; the
   * line keeps its total and, when marked paid, only the rest leaves. Loan
   * installments have their own "adiantar parcelas" instead.
   */
  allowsParts(item) {
    return item.kind === "EXPENSE" && (item.source === "CARD_INVOICE" || item.source === "RECURRING" || item.source === "ONE_OFF");
  }

  /** What the app knows is charged in the invoice of `item` (installments + subscriptions). */
  invoiceCharges(userId, item, options) {
    return CardService.chargesFor(userId, item.cardId, dbToYearMonth(item.month), options);
  }

  /** Lines, summary and — for the current month — bills left open in earlier months. */
  /** "Sobra no mês" of today: everyday accounts + salary and extras to come − bills to pay (this month's and the ones left open). */
  async leftThisMonth(userId) {
    const [accounts, month] = await Promise.all([AccountService.list(userId, {}), this.get(userId, currentYearMonth())]);
    const availableCents = accounts.items.filter((a) => a.isActive && a.group === "available").reduce((t, a) => t + a.currentBalanceCents, 0);
    const { salary, extras } = month.summary;
    const toReceiveCents = Math.max(0, salary.plannedCents - salary.receivedCents) + Math.max(0, extras.plannedCents - extras.receivedCents);
    const carryCents = month.carryOver
      .filter((i) => i.kind === "EXPENSE" && i.status === "PENDING")
      .reduce((t, i) => t + Math.max(0, i.amountCents - (i.advancedCents ?? 0)), 0);
    const toPayCents = month.summary.expenses.remainingCents + carryCents;
    return { availableCents, toReceiveCents, toPayCents, leftCents: availableCents + toReceiveCents - toPayCents };
  }

  async get(userId, ym) {
    await this.materialize(userId, ym);
    const items = await this.enrich(userId, (await MonthItemDao.listByMonth(userId, yearMonthToDb(ym))).map((i) => this.toItemDto(i)).sort(sortItems));
    const current = currentYearMonth();
    const carryOver =
      ym === current ? await this.enrich(userId, (await MonthItemDao.listOpenBillsBefore(userId, yearMonthToDb(ym))).map((i) => this.toItemDto(i))) : [];
    const [advancesOut, cardPurchases] = await Promise.all([this.advancesIn(userId, ym), this.cardPurchasesIn(userId, ym)]);
    return { month: ym, timing: timingOf(ym, current), items, summary: summarizeMonth(items, todayIn(), advancesOut), carryOver, advancesOut, cardPurchases };
  }

  /**
   * What was charged on cards in month `ym`: purchases made in it and subscriptions
   * charged in it (`type: "subscription"`). Spent this month, paid in the card's
   * invoice (`invoiceMonth`, usually the next one). Shown only; not part of the month's totals.
   */
  async cardPurchasesIn(userId, ym) {
    const [rows, cards] = await Promise.all([
      CardPurchaseDao.listMadeBetween(userId, yearMonthToDb(ym), yearMonthToDb(addMonthsToYearMonth(ym, 1))),
      CreditCardDao.list(userId, { includeInactive: true }),
    ]);
    const purchases = rows.map((p) => ({
      id: p.id,
      type: "purchase",
      cardId: p.cardId,
      cardName: p.card?.name ?? null,
      description: p.description,
      totalCents: p.totalCents,
      installmentCount: p.installmentCount,
      date: dbToCivilDate(p.purchaseDate),
      invoiceMonth: dbToYearMonth(p.firstMonth),
      icon: p.icon,
      color: p.color,
    }));
    const subscriptions = cards.length ? await this.subscriptionsChargedIn(userId, ym, cards) : [];
    // Newest first; subscriptions with no day at the end.
    const key = (x) => x.date ?? "";
    return [...purchases, ...subscriptions].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
  }

  /**
   * A subscription is kept by the invoice months it is charged in. The day it hits
   * the card in month `ym` (its day of the month) and the card's closing day tell
   * which invoice that charge goes to; it counts when the subscription runs in that invoice.
   * `date` is null when the subscription has no day.
   */
  async subscriptionsChargedIn(userId, ym, cards) {
    const byId = new Map(cards.map((c) => [c.id, c]));
    const rules = await RecurringItemDao.listByCards(userId, cards.map((c) => c.id));
    const [year, month] = ym.split("-").map(Number);
    return rules.flatMap((rule) => {
      const card = byId.get(rule.cardId);
      if (!card) return [];
      // No day saved: taken as charged after the card closes (the usual case), with no date shown.
      const day = Math.min(rule.dayOfMonth ?? card.closingDay, daysInMonth(year, month));
      const invoiceMonth = invoiceMonthFor(`${ym}-${String(day).padStart(2, "0")}`, card.closingDay, card.dueDay);
      const date = rule.dayOfMonth ? `${ym}-${String(day).padStart(2, "0")}` : null;
      const runs = dbToYearMonth(rule.startMonth) <= invoiceMonth && (!rule.endMonth || dbToYearMonth(rule.endMonth) >= invoiceMonth);
      if (!runs) return [];
      return [{
        id: `${rule.id}:${ym}`,
        type: "subscription",
        cardId: card.id,
        cardName: card.name,
        description: rule.name,
        totalCents: rule.amountCents,
        installmentCount: 1,
        date,
        invoiceMonth,
        icon: rule.icon,
        color: rule.color,
      }];
    });
  }

  /** Parts paid (invoice advances and bills paid in parts) whose money left in month `ym` (they show in that month's "Saiu"). */
  async advancesIn(userId, ym) {
    const rows = await AccountEntryDao.listInvoiceAdvancesBetween(userId, yearMonthToDb(ym), yearMonthToDb(addMonthsToYearMonth(ym, 1)));
    return rows.map((e) => ({
      id: e.id,
      accountId: e.accountId,
      amountCents: -e.amountCents,
      date: dbToCivilDate(e.date),
      invoiceItemId: e.invoiceItemId,
      invoiceName: e.invoiceItem?.name ?? "Fatura",
      /** false = a bill paid in parts ("Parte paga · Inglês"). */
      isInvoice: (e.invoiceItem?.source ?? "CARD_INVOICE") === "CARD_INVOICE",
      invoiceMonth: e.invoiceItem ? dbToYearMonth(e.invoiceItem.month) : null,
      icon: e.invoiceItem?.icon ?? "credit-card",
      color: e.invoiceItem?.color ?? "#8b6fd1",
    }));
  }

  /** Summaries for a range of months (report / comparison). */
  async summaries(userId, from, to) {
    const months = monthRange(from, to);
    if (months.length > MAX_REPORT_MONTHS) throw new ValidationError(`Consulte no máximo ${MAX_REPORT_MONTHS} meses por vez.`);
    for (const ym of months) await this.materialize(userId, ym);
    const rows = await MonthItemDao.listInRange(userId, yearMonthToDb(from), yearMonthToDb(to));
    // Open lines paid in parts: what is left to pay is what counts (same as GET /months/:ym).
    const advances = await AccountEntryDao.listInvoiceAdvances(
      userId,
      rows.filter((r) => this.allowsParts(r) && r.status === "PENDING").map((r) => r.id),
    );
    const advancedOf = (id) => advances.filter((a) => a.invoiceItemId === id).reduce((t, a) => t - a.amountCents, 0);
    const byMonth = new Map(months.map((m) => [m, []]));
    for (const row of rows) {
      const dto = this.toItemDto(row);
      if (this.allowsParts(row) && row.status === "PENDING") dto.advancedCents = advancedOf(row.id);
      byMonth.get(dbToYearMonth(row.month))?.push(dto);
    }
    const today = todayIn();
    const current = currentYearMonth();
    return months.map((ym) => ({ month: ym, timing: timingOf(ym, current), summary: summarizeMonth(byMonth.get(ym), today) }));
  }

  async findItemOrThrow(userId, id, options) {
    const item = await MonthItemDao.findOwned(userId, id, options);
    if (!item) throw new NotFoundError("Item não encontrado.");
    return item;
  }

  assertDateInMonth(date, ym) {
    if (date && date.slice(0, 7) !== ym) {
      throw new ValidationError("A data precisa estar dentro do mês.", { dueDate: "Escolha uma data deste mês." });
    }
  }

  /** Adds a one-off line (a bill that happens once, or an extra income). */
  async createItem(userId, ym, input) {
    this.assertDateInMonth(input.dueDate, ym);
    return withTransaction(async (tx) => {
      const paid = input.paid ?? false;
      const paidAt = paid ? (input.paidAt ?? input.dueDate ?? todayIn()) : null;
      // Money that has not happened yet cannot be paid/received: send it as pending (a pagar / a receber).
      if (paidAt && paidAt > todayIn()) {
        throw new ValidationError("A data ainda não chegou.", { paidAt: "Para uma data futura, registre como a receber ou a pagar." });
      }
      const accountId = paid ? await AccountService.resolvePaymentAccount(userId, input.accountId, { tx }) : null;
      const item = await MonthItemDao.create(
        userId,
        {
          month: yearMonthToDb(ym),
          kind: input.kind,
          source: "ONE_OFF",
          name: input.name,
          icon: input.icon,
          color: input.color,
          amountCents: input.amountCents,
          dueDate: input.dueDate ? civilDateToDb(input.dueDate) : null,
          notes: input.notes ?? null,
          categoryId: (await CategoryService.resolveFor(userId, input.categoryId, input.kind, { tx })) ?? null,
          status: paid ? "PAID" : "PENDING",
          paidAt: paidAt ? civilDateToDb(paidAt) : null,
          accountId,
        },
        { tx },
      );
      if (paid) await LedgerService.recordItemEntry(item, paidAt, { tx });
      if (input.wishId) {
        await WishService.recordPurchase(userId, input.wishId, { date: paidAt, actualCents: item.amountCents, paymentMethod: "DEBIT" }, { tx });
      }
      return this.toItemDto(item);
    });
  }

  /** Edits only this month's line; lines from a fixed bill stop following the rule. */
  async updateItem(userId, id, input) {
    return withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      this.assertDateInMonth(input.dueDate, dbToYearMonth(item.month));
      if (input.amountCents !== undefined && input.amountCents !== item.amountCents && (await PrepaymentDao.findByMonthItem(userId, id, { tx }))) {
        throw new ConflictError("Este é um adiantamento de empréstimo: para mudar o valor, desfaça-o em Empréstimos e lance de novo.");
      }
      const data = { ...input };
      if ("dueDate" in input) data.dueDate = input.dueDate ? civilDateToDb(input.dueDate) : null;
      if (input.paidAt !== undefined) {
        if (item.status !== "PAID") throw new ConflictError("Só dá para mudar a data de algo já pago ou recebido.");
        if (input.paidAt > todayIn()) throw new ValidationError("A data não pode ser no futuro.", { paidAt: "Escolha hoje ou um dia anterior." });
        data.paidAt = civilDateToDb(input.paidAt);
      }
      if ("notes" in input) data.notes = input.notes ?? null;
      if ("categoryId" in input) data.categoryId = await CategoryService.resolveFor(userId, input.categoryId, item.kind, { tx });
      // Date and category don't make a fixed-bill line stop following its rule.
      const onlyDate = Object.keys(input).every((k) => k === "paidAt" || k === "categoryId");
      if ((item.source === "RECURRING" || item.source === "LOAN") && !onlyDate) data.isOverridden = true;
      if (item.source === "CARD_INVOICE" && input.amountCents !== undefined) {
        // The invoice total the user typed: what is not installments/subscriptions is "other spending".
        const charges = await this.invoiceCharges(userId, item, { tx });
        if (input.amountCents < charges && item.status !== "PAID") {
          throw new ValidationError("A fatura não pode ser menor que as parcelas e assinaturas lançadas.", {
            amountCents: `Parcelas e assinaturas deste mês somam ${formatBRL(charges)}.`,
          });
        }
        data.extraCents = Math.max(0, input.amountCents - charges);
      }
      const advanced = this.allowsParts(item) ? await AccountEntryDao.sumInvoiceAdvances(userId, id, { tx }) : 0;
      if (input.amountCents !== undefined && input.amountCents < advanced) {
        throw new ValidationError("O valor não pode ficar menor que o que já foi pago.", { amountCents: `Já foram pagos ${formatBRL(advanced)}.` });
      }

      const updated = await MonthItemDao.updateOwned(userId, id, data, { tx });
      if (updated.status === "PAID" && (input.amountCents !== undefined || input.name !== undefined || input.paidAt !== undefined)) {
        await LedgerService.syncItemEntry(updated, { tx }, advanced);
      }
      return this.toItemDto(updated);
    });
  }

  /** Marks a line as paid/received and moves the account balance. */
  async pay(userId, id, input) {
    return withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.status === "PAID") throw new ConflictError("Este item já está pago.");
      if (item.status === "SKIPPED") throw new ConflictError("Este item foi marcado como “não houve” neste mês.");

      const paidAt = input.paidAt ?? todayIn();
      const accountId = await AccountService.resolvePaymentAccount(userId, input.accountId, { tx });
      const data = { status: "PAID", paidAt: civilDateToDb(paidAt), accountId };
      if (input.amountCents !== undefined && input.amountCents !== item.amountCents) {
        data.amountCents = input.amountCents;
        if (item.source === "RECURRING" || item.source === "LOAN") data.isOverridden = true;
        if (item.source === "CARD_INVOICE") data.extraCents = Math.max(0, input.amountCents - (await this.invoiceCharges(userId, item, { tx })));
      }
      // Paid in parts before: only what is left leaves the account now.
      const advanced = this.allowsParts(item) ? await AccountEntryDao.sumInvoiceAdvances(userId, id, { tx }) : 0;
      if ((data.amountCents ?? item.amountCents) < advanced) {
        throw new ValidationError("O total não pode ser menor que o que já foi pago.", { amountCents: `Já foram pagos ${formatBRL(advanced)}.` });
      }
      const updated = await MonthItemDao.updateOwned(userId, id, data, { tx });
      await LedgerService.recordItemEntry(updated, paidAt, { tx }, advanced);
      return this.toItemDto(updated);
    });
  }

  /**
   * Pays part of a line: a card invoice ahead of time, or a bill in parts
   * ("paguei 45 dos 90 da professora"). The money leaves the account now, the
   * line keeps its total and shows what is left; when paid, only the rest leaves.
   */
  async addAdvance(userId, id, input) {
    await withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      const invoice = item.source === "CARD_INVOICE";
      if (!this.allowsParts(item)) throw new ConflictError("Só dá para pagar em partes contas a pagar e faturas de cartão.");
      if (item.status === "PAID") throw new ConflictError(invoice ? "Esta fatura já está paga." : "Esta conta já está paga.");
      if (item.status === "SKIPPED") throw new ConflictError(invoice ? "Esta fatura foi marcada como “não houve”." : "Esta conta foi marcada como “não houve”.");
      const date = input.date ?? todayIn();
      if (date > todayIn()) throw new ValidationError("A data não pode ser no futuro.", { date: "Escolha hoje ou um dia anterior." });
      const accountId = await AccountService.resolvePaymentAccount(userId, input.accountId, { tx });
      if (!accountId) throw new ValidationError("Escolha a conta.", { accountId: "Escolha de qual conta saiu o dinheiro." });
      const account = await AccountService.findActiveOrThrow(userId, accountId, { tx });
      AccountService.assertAfterReference(account, date);
      const advanced = await AccountEntryDao.sumInvoiceAdvances(userId, id, { tx });
      const left = item.amountCents - advanced;
      if (input.amountCents > left) {
        throw new ValidationError(invoice ? "O adiantamento passa do que falta na fatura." : "O valor passa do que falta nesta conta.", {
          amountCents: `Falta ${formatBRL(Math.max(left, 0))}.`,
        });
      }
      const ym = formatMonthShort(dbToYearMonth(item.month));
      const entry = await LedgerService.recordInvoiceAdvance(
        userId,
        { accountId, amountCents: input.amountCents, date, invoiceItemId: id, description: invoice ? `Adiantamento da fatura ${item.name} (${ym})` : `Parte de ${item.name} (${ym})` },
        { tx },
      );
      // A fixed bill paid in parts stops following its rule (a new value "daqui pra frente" won't change it).
      if (item.source === "RECURRING" && !item.isOverridden) await MonthItemDao.updateOwned(userId, id, { isOverridden: true }, { tx });
      await AuditService.record(
        { userId, action: "invoice.advance_added", entityType: "month_item", entityId: id, metadata: { entryId: entry.id, amountCents: input.amountCents, accountId, date } },
        { tx },
      );
    });
    return this.itemWithDetails(userId, id);
  }

  /** Undoes an advance (the money goes back to the account). The invoice must still be open. */
  async removeAdvance(userId, id, entryId) {
    await withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.status === "PAID") throw new ConflictError("Já está pago: desfaça o pagamento antes de desfazer uma parte.");
      const entry = await AccountEntryDao.findInvoiceAdvance(userId, id, entryId, { tx });
      if (!entry) throw new NotFoundError("Parte paga não encontrada.");
      await AccountEntryDao.deleteById(entry.id, { tx });
      await AuditService.record(
        { userId, action: "invoice.advance_removed", entityType: "month_item", entityId: id, metadata: { amountCents: -entry.amountCents, accountId: entry.accountId, date: dbToCivilDate(entry.date) } },
        { tx },
      );
    });
    return this.itemWithDetails(userId, id);
  }

  /** One line with its invoice/installment details (after a change). */
  async itemWithDetails(userId, id) {
    const item = await this.findItemOrThrow(userId, id);
    return (await this.enrich(userId, [this.toItemDto(item)]))[0];
  }

  /** Reverts a payment (a correction): removes the movement, audited. */
  async unpay(userId, id) {
    return withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.status !== "PAID") throw new ConflictError("Este item não está pago.");
      if (await PrepaymentDao.findByMonthItem(userId, id, { tx })) {
        throw new ConflictError("Este é um adiantamento de empréstimo: para desfazer, exclua a linha ou use Empréstimos.");
      }
      await LedgerService.removeItemEntry(userId, id, { tx });
      const updated = await MonthItemDao.updateOwned(userId, id, { status: "PENDING", paidAt: null, accountId: null }, { tx });
      await AuditService.record(
        { userId, action: "month_item.unpaid", entityType: "month_item", entityId: id, metadata: { name: item.name, amountCents: item.amountCents, paidAt: dbToCivilDate(item.paidAt) } },
        { tx },
      );
      return this.toItemDto(updated);
    });
  }

  /** "Didn't happen this month" — kept as SKIPPED so it is not recreated. */
  async skip(userId, id) {
    return withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.status === "PAID") throw new ConflictError("Desfaça o pagamento antes de marcar como “não houve”.");
      if (this.allowsParts(item) && (await AccountEntryDao.sumInvoiceAdvances(userId, id, { tx })) > 0) {
        throw new ConflictError("Já tem parte paga: desfaça as partes antes de marcar como “não houve”.");
      }
      return this.toItemDto(await MonthItemDao.updateOwned(userId, id, { status: "SKIPPED" }, { tx }));
    });
  }

  async unskip(userId, id) {
    return withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.status !== "SKIPPED") throw new ConflictError("Este item não está marcado como “não houve”.");
      return this.toItemDto(await MonthItemDao.updateOwned(userId, id, { status: "PENDING" }, { tx }));
    });
  }

  /** Deletes a one-off line. Fixed-bill lines would come back: skip or end the rule instead. */
  async removeItem(userId, id) {
    await withTransaction(async (tx) => {
      const item = await this.findItemOrThrow(userId, id, { tx });
      if (item.source !== "ONE_OFF") {
        const where = { RECURRING: "encerre a conta fixa", CARD_INVOICE: "gerencie o cartão em Cartões", LOAN: "ajuste o empréstimo em Empréstimos" }[item.source];
        throw new ConflictError(`Este item é gerado automaticamente: use “não houve este mês” ou ${where}.`);
      }
      const prepayment = await PrepaymentDao.findByMonthItem(userId, id, { tx });
      if (prepayment) {
        const latest = await PrepaymentDao.latestFor(userId, { loanId: prepayment.loanId }, { tx });
        if (latest.id !== prepayment.id) throw new ConflictError("Desfaça primeiro o adiantamento mais recente deste empréstimo.");
      }
      if ((await AccountEntryDao.sumInvoiceAdvances(userId, id, { tx })) > 0) {
        throw new ConflictError("Já tem parte paga: desfaça as partes antes de excluir.");
      }
      await LedgerService.removeItemEntry(userId, id, { tx });
      await MonthItemDao.deleteOwned(userId, id, { tx });
      if (item.status === "PAID") {
        await AuditService.record(
          { userId, action: "month_item.deleted", entityType: "month_item", entityId: id, metadata: { name: item.name, amountCents: item.amountCents, kind: item.kind } },
          { tx },
        );
      }
    });
  }
}

export default new MonthService();
