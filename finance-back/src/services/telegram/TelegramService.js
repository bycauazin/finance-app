import { env } from "../../config/env.js";
import AccountDao from "../../daos/AccountDao.js";
import CategoryDao from "../../daos/CategoryDao.js";
import CreditCardDao from "../../daos/CreditCardDao.js";
import RequestCounterDao from "../../daos/RequestCounterDao.js";
import TelegramDao from "../../daos/TelegramDao.js";
import { withTransaction } from "../../database/transaction.js";
import { AppError } from "../../shared/errors.js";
import { changesOf, runWithHistory } from "../../shared/history.js";
import { colorForIcon, suggestCategory, suggestIcon } from "../../shared/suggestions.js";
import { invoiceMonthFor } from "../../utils/cardUtils.js";
import { currentYearMonth, daysInMonth, dbToCivilDate, todayIn } from "../../utils/dateUtils.js";
import AccountService from "../AccountService.js";
import CardService from "../CardService.js";
import HistoryService from "../HistoryService.js";
import logger from "../logger.js";
import DebtService from "../DebtService.js";
import LoanService from "../LoanService.js";
import MonthService from "../MonthService.js";
import RecurringService from "../RecurringService.js";
import WishService from "../WishService.js";
import AuthTokenService from "../security/AuthTokenService.js";
import * as msg from "./messages.js";
import { paymentDetails, parseMessage, spendingFilter, wishPriority } from "./parser.js";
import { matchBills, paymentPlan } from "./bills.js";
import { aiEnabled, interpret } from "./ai.js";
import { telegramApi } from "./telegramApi.js";

const LINK_TTL_MINUTES = 15;
const DRAFT_TTL_MINUTES = 30;
/** AI readings per user per hour (keeps the bill predictable). */
const AI_PER_HOUR = 20;

/**
 * The Telegram bot: links a chat to a user, turns messages into a draft the
 * user confirms with "Salvar", and answers the quick questions. Lines are
 * created through the same services as the screens (same rules, same
 * Histórico), never written directly.
 */
class TelegramService {
  get enabled() {
    return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_USERNAME);
  }

  // ── Settings screen ──

  async status(userId) {
    const link = this.enabled ? await TelegramDao.findLinkByUser(userId) : null;
    return { enabled: this.enabled, botUsername: this.enabled ? env.TELEGRAM_BOT_USERNAME : null, linked: Boolean(link), username: link?.username ?? null, linkedAt: link?.linkedAt ?? null };
  }

  /** One-time t.me link that opens the bot already tied to this user. */
  async createLink(userId) {
    if (!this.enabled) throw new AppError("TELEGRAM_OFF", "O bot do Telegram não está configurado.", 503);
    const token = await AuthTokenService.issue(userId, "TELEGRAM_LINK", LINK_TTL_MINUTES);
    return { url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${token}`, expiresInMinutes: LINK_TTL_MINUTES };
  }

  async unlink(userId) {
    const link = await TelegramDao.findLinkByUser(userId);
    await TelegramDao.unlink(userId);
    if (link) await telegramApi.sendMessage(String(link.chatId), msg.unlinked()).catch(() => {});
  }

  // ── Webhook ──

  /** Handles one update. Never throws: Telegram would send it again and again. */
  async handleUpdate(update) {
    try {
      // Telegram resends an update when the answer was slow or failed. The same
      // update is handled once: no second summary, no line of the chat held up.
      if (Number.isInteger(update.update_id)) {
        const now = Date.now();
        const seen = await RequestCounterDao.increment(`telegram-update:${update.update_id}`, new Date(now - (now % 3_600_000)));
        if (seen > 1) return;
      }
      if (update.callback_query) await this.onButton(update.callback_query);
      else if (update.message?.text && update.message.chat?.type === "private") await this.onMessage(update.message);
    } catch (error) {
      logger.error("Telegram update failed", { updateId: update.update_id, error });
      const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
      if (chatId) await telegramApi.sendMessage(chatId, "Algo deu errado do meu lado 😕 Tente de novo daqui a pouco.").catch(() => {});
    }
  }

  /** The linked user of a chat, or null when not linked or no longer allowed in. */
  async userOf(chatId) {
    const link = await TelegramDao.findLinkByChat(chatId);
    const user = link?.user;
    if (!user || !user.approvedAt || !user.emailVerifiedAt || (user.demoExpiresAt && user.demoExpiresAt <= new Date())) return null;
    return user;
  }

  async onMessage(message) {
    const chatId = message.chat.id;
    const text = message.text.trim();

    const start = text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{43})$/);
    if (start) return this.linkChat(chatId, start[1], message.from?.username);

    const user = await this.userOf(chatId);
    if (!user) return telegramApi.sendMessage(chatId, msg.notLinked());

    if (/^\/desconectar\b/i.test(text)) {
      await TelegramDao.unlink(user.id);
      return telegramApi.sendMessage(chatId, msg.unlinked());
    }

    const today = todayIn();
    const [cards, accounts] = await Promise.all([CreditCardDao.list(user.id).then((cs) => cs.filter((c) => c.isActive)), AccountDao.list(user.id)]);
    const ctx = { today, cards, accounts, chatId };
    let parsed = parseMessage(text.replace(/^\/\w+@\w+/, (c) => c.split("@")[0]), ctx);
    if (parsed.type === "query") return telegramApi.sendMessage(chatId, await this.answer(user, parsed, today));
    if (parsed.type === "wish") return this.addWish(chatId, user.id, parsed);

    // "Paguei a internet", "paguei 45 da professora", "paguei a fatura do nubank": a bill of the month, not a new expense.
    const mayPayBill = (parsed.type === "entry" && parsed.kind === "EXPENSE") || (parsed.type === "unknown" && parsed.reason !== "empty");
    if (mayPayBill && !text.startsWith("/")) {
      const handled = await this.tryBill(chatId, user, text, parsed.type === "entry" ? parsed : null, ctx);
      if (handled) return handled;
    }

    // Decided on its own, no button: the rules did not understand, or probably misread
    // (a typo like "gatei"/"catão", or too many words left over), so the AI reads it.
    // When the AI fails too, the rules' reading (or "não entendi") stands.
    const needsAI = (parsed.type === "unknown" && parsed.reason !== "empty") || (parsed.type === "entry" && parsed.suspect);
    if (needsAI && aiEnabled() && !text.startsWith("/")) {
      const reading = await this.askAI(user.id, text, ctx);
      if (reading?.type === "limit") {
        if (parsed.type === "unknown") return telegramApi.sendMessage(chatId, msg.aiLimit());
      } else if (reading) {
        parsed = reading.query === "spent_month" ? { ...reading, filter: spendingFilter(text) }
          : reading.query === "wishes" ? { ...reading, priority: wishPriority(text) }
          : reading;
        // The AI's cleaner description may name a bill the typo hid ("profesora de ingles").
        if (parsed.type === "entry" && parsed.kind === "EXPENSE") {
          const handled = await this.tryBill(chatId, user, parsed.description, parsed, ctx, text);
          if (handled) return handled;
        }
      }
    }

    if (parsed.type === "query") return telegramApi.sendMessage(chatId, await this.answer(user, parsed, today));
    if (parsed.type === "wish") return this.addWish(chatId, user.id, parsed);
    if (parsed.type === "unknown") return telegramApi.sendMessage(chatId, msg.notUnderstood(parsed.reason, parsed.amountCents));
    return this.proposeEntry(chatId, user, parsed, ctx);
  }

  /** The AI's reading, null when it did not understand, or { type: "limit" } past the hourly limit. */
  async askAI(userId, text, ctx) {
    const now = Date.now();
    const used = await RequestCounterDao.increment(`telegram-ai:${userId}`, new Date(now - (now % 3_600_000)));
    if (used > AI_PER_HOUR) return { type: "limit" };
    // "digitando…" in the chat while the AI reads (it can take a few seconds).
    if (ctx.chatId) telegramApi.sendChatAction(ctx.chatId, "typing").catch(() => {});
    return interpret(text, ctx);
  }

  async linkChat(chatId, token, username) {
    try {
      const user = await withTransaction(async (tx) => {
        const record = await AuthTokenService.consume(token, "TELEGRAM_LINK", { tx });
        await TelegramDao.link(record.userId, chatId, username, { tx });
        return tx.user.findUnique({ where: { id: record.userId }, select: { name: true } });
      });
      return telegramApi.sendMessage(chatId, msg.linked(user?.name));
    } catch (error) {
      if (error instanceof AppError) return telegramApi.sendMessage(chatId, msg.linkInvalid());
      throw error;
    }
  }

  /** @param {{ query: string, date?: string, viaAI?: boolean }} q */
  async answer(user, q, today) {
    const text = await this.answerText(user, q, today);
    return q.viaAI ? msg.viaAI(text) : text;
  }

  async answerText(user, q, today) {
    const { query } = q;
    const date = q.date ?? today;
    if (query === "help") return msg.help(user.name);
    if (query === "spent_on") {
      const [account, purchases] = await Promise.all([TelegramDao.paidOneOffOn(user.id, date, ["EXPENSE"]), TelegramDao.purchasesOn(user.id, date)]);
      return msg.spentOn(
        { account, cardOnce: purchases.filter((p) => p.installmentCount === 1), cardInstallments: purchases.filter((p) => p.installmentCount > 1) },
        date,
        today,
      );
    }
    if (query === "spent_month") return msg.spentMonth(await this.monthSpending(user.id, q.month, today), q.month, q.filter ?? null, today);
    if (query === "wishes_fit") {
      const { leftCents } = await this.monthLeft(user.id);
      return msg.wishesFit((await WishService.list(user.id, { leftCents })).items, leftCents);
    }
    if (query === "income_month") return msg.incomeMonth((await MonthService.get(user.id, q.month)).items, q.month, today);
    if (query === "fixed_bills") {
      const rules = await RecurringService.list(user.id, { status: "active" });
      return msg.fixedBills(rules.filter((r) => r.kind === "EXPENSE" && r.isActive));
    }
    if (query === "debts") {
      const [debtList, loans] = await Promise.all([DebtService.list(user.id), LoanService.list(user.id)]);
      return msg.debts(debtList.items, loans);
    }
    if (query === "wishes") return msg.wishList((await WishService.list(user.id)).items, q.priority ?? null);
    if (query === "income_on") return msg.incomeOn(await TelegramDao.incomeOn(user.id, date), date, today);
    if (query === "to_pay") return msg.toPay({ bills: await this.openBills(user.id) }, today);
    if (query === "can_spend") return msg.canSpend(await this.monthLeft(user.id));
    if (query === "invoices") {
      const month = await MonthService.get(user.id, currentYearMonth());
      return msg.invoices([...month.carryOver, ...month.items].filter((i) => i.source === "CARD_INVOICE" && i.status !== "SKIPPED"), today);
    }
    return msg.balance(await AccountService.list(user.id, {}));
  }

  /** What was spent in a month (until today when it is the current one), split as the answer shows it. */
  async monthSpending(userId, ym, today) {
    const [year, month] = ym.split("-").map(Number);
    const last = `${ym}-${String(daysInMonth(year, month)).padStart(2, "0")}`;
    const to = last < today ? last : today;
    const [paid, purchases] = await Promise.all([TelegramDao.paidExpensesBetween(userId, `${ym}-01`, to), TelegramDao.purchasesBetween(userId, `${ym}-01`, to)]);
    const lines = paid.map((i) => ({ ...i, paidAt: dbToCivilDate(i.paidAt) }));
    const bought = purchases.map((p) => ({ ...p, purchaseDate: dbToCivilDate(p.purchaseDate) }));
    return {
      oneOff: lines.filter((i) => i.source === "ONE_OFF"),
      bills: lines.filter((i) => i.source !== "ONE_OFF"),
      cardOnce: bought.filter((p) => p.installmentCount === 1),
      cardInstallments: bought.filter((p) => p.installmentCount > 1),
    };
  }

  // ── Bills of the month ──

  /** Open bills to pay: this month's and the ones left open from earlier months, by due date. */
  async openBills(userId) {
    const month = await MonthService.get(userId, currentYearMonth());
    const seen = new Set();
    return [...month.carryOver, ...month.items]
      .filter((i) => i.kind === "EXPENSE" && i.status === "PENDING" && !seen.has(i.id) && seen.add(i.id))
      .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  }

  /** The "Sobra no mês" of the Início screen: everyday accounts + salary to come − bills to pay. */
  monthLeft(userId) {
    return MonthService.leftThisMonth(userId);
  }

  /**
   * When the message pays an open bill, shows the summary (or asks which one)
   * and returns truthy; otherwise returns null and the message goes on as usual.
   * `fallback` is the new-expense reading, offered by "Não, é um gasto novo".
   */
  async tryBill(chatId, user, matchText, fallback, ctx, originalText = matchText) {
    const bills = await this.openBills(user.id);
    if (bills.length === 0) return null;
    const matches = matchBills(matchText, bills);
    if (matches.length === 0) return null;
    const details = paymentDetails(originalText, ctx);
    if (fallback?.type === "entry") details.amountCents = fallback.amountCents;
    const top = matches.filter((m) => m.score === matches[0].score).map((m) => m.bill);
    if (top.length > 1) {
      const row = await this.saveDraft(user.id, { type: "billpick", candidates: top.slice(0, 6), details, fallback });
      const buttons = top.slice(0, 6).map((b, i) => [{ text: b.source === "CARD_INVOICE" ? `Fatura ${b.name}` : b.name, data: `bill:${row.id}:${i}` }]);
      buttons.push([{ text: "✖️ Cancelar", data: `cancel:${row.id}` }]);
      return telegramApi.sendMessage(chatId, msg.billPick(top), buttons);
    }
    return this.showBill(chatId, null, user.id, top[0], details, fallback, ctx);
  }

  /** Summary of paying `bill` (all or a part) with Confirmar / Cancelar. */
  async showBill(chatId, messageId, userId, bill, details, fallback, { today, accounts }) {
    const plan = paymentPlan(bill, details.amountCents);
    if (plan.mode === "site") {
      const text = msg.siteOnly(bill, `${env.APP_ORIGIN}/mes`);
      return messageId ? telegramApi.editMessage(chatId, messageId, text) : telegramApi.sendMessage(chatId, text);
    }
    const account = details.accountId ? accounts.find((a) => a.id === details.accountId) : accounts.find((a) => a.isPrimary);
    const draft = {
      type: "bill",
      bill: { id: bill.id, name: bill.name, source: bill.source, amountCents: bill.amountCents, advancedCents: bill.advancedCents ?? 0, dueDate: bill.dueDate },
      plan,
      date: details.date,
      accountId: account?.id ?? null,
      accountName: account?.name ?? null,
      fallback: fallback?.type === "entry" ? fallback : null,
    };
    const row = await this.saveDraft(userId, draft);
    const buttons = [[{ text: plan.mode === "part" ? "✅ Pagar parte" : "✅ Confirmar pagamento", data: `billpay:${row.id}` }, { text: "✖️ Cancelar", data: `cancel:${row.id}` }]];
    if (draft.fallback) buttons.push([{ text: "📝 Não, é um gasto novo", data: `asnew:${row.id}` }]);
    const text = msg.billSummary(draft, today);
    return messageId ? telegramApi.editMessage(chatId, messageId, text, buttons) : telegramApi.sendMessage(chatId, text, buttons);
  }

  /** Pays the bill (or a part) through the same service as the screens, recorded in the Histórico. */
  payBill(userId, d) {
    return runWithHistory(async (context) => {
      const accountId = d.accountId ?? undefined;
      if (d.plan.mode === "part") {
        await MonthService.addAdvance(userId, d.bill.id, { amountCents: d.plan.payCents, date: d.date, accountId });
      } else {
        const amountCents = d.plan.totalCents !== d.bill.amountCents ? d.plan.totalCents : undefined;
        await MonthService.pay(userId, d.bill.id, { amountCents, paidAt: d.date, accountId });
      }
      await HistoryService.save(userId, changesOf(context)).catch((error) => logger.error("History not saved (Telegram)", { userId, error }));
    });
  }

  // ── Draft → confirm → save ──

  /** Fills in category, icon, color and the account/card, and shows the summary with "Salvar". */
  async proposeEntry(chatId, user, parsed, { today, cards, accounts }) {
    const categoryKind = parsed.kind === "EXPENSE" ? "EXPENSE" : "INCOME";
    const categories = await CategoryDao.findAllOwned(user.id, { where: { kind: categoryKind, isArchived: false }, select: { id: true, name: true, icon: true, color: true } });
    const category = suggestCategory(parsed.description, categories, categoryKind);
    const typedIcon = suggestIcon(parsed.description);
    const icon = typedIcon ?? category?.icon ?? (parsed.kind === "EXPENSE" ? "receipt" : "plus-circle");
    const draft = {
      ...parsed,
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
      icon,
      color: !typedIcon && category ? category.color : colorForIcon(icon),
    };

    if (parsed.method === "card") {
      if (cards.length === 0) return telegramApi.sendMessage(chatId, "Você não tem cartão ativo no Cacau. Cadastre em Configurações → Cartões, ou mande como Pix/débito.");
      if (!draft.cardId && cards.length === 1) draft.cardId = cards[0].id;
      if (!draft.cardId) {
        const row = await this.saveDraft(user.id, draft);
        return telegramApi.sendMessage(
          chatId,
          `💳 ${msg.esc(draft.description)} · em qual cartão?`,
          cards.slice(0, 8).map((c, i) => [{ text: c.name, data: `card:${row.id}:${i}` }]).concat([[{ text: "✖️ Cancelar", data: `cancel:${row.id}` }]]),
        );
      }
    } else {
      const account = draft.accountId ? accounts.find((a) => a.id === draft.accountId) : accounts.find((a) => a.isPrimary);
      draft.accountId = account?.id ?? null;
      draft.accountName = account?.name ?? null;
    }
    return this.showDraft(chatId, null, user.id, await this.withCard(draft, cards), today);
  }

  withCard(draft, cards) {
    if (draft.method !== "card") return draft;
    const card = cards.find((c) => c.id === draft.cardId);
    return { ...draft, cardName: card.name, firstMonth: invoiceMonthFor(draft.date, card.closingDay, card.dueDay) };
  }

  async saveDraft(userId, payload) {
    await TelegramDao.deleteStaleDrafts(userId);
    return TelegramDao.createDraft(userId, payload, new Date(Date.now() + DRAFT_TTL_MINUTES * 60_000));
  }

  /** "quero comprar X": straight into the wish list (medium priority, no category; changed in the app). */
  async addWish(chatId, userId, { name, estimatedCents }) {
    const wish = await runWithHistory(async (context) => {
      const created = await WishService.create(userId, { name, priority: "MEDIUM", estimatedCents });
      await HistoryService.save(userId, changesOf(context)).catch((error) => logger.error("History not saved (Telegram)", { userId, error }));
      return created;
    });
    return telegramApi.sendMessage(chatId, msg.wishAdded(wish));
  }

  /** Sends (or edits `messageId` into) the summary with Salvar / Cancelar. */
  async showDraft(chatId, messageId, userId, draft, today) {
    // An expense that looks like a pending wish ("comprei a alexa 320"): offer to check it off.
    if (draft.kind === "EXPENSE" && draft.wishOffer === undefined) {
      const wish = await WishService.matchPending(userId, draft.description);
      draft = { ...draft, wishOffer: wish ? { id: wish.id, name: wish.name } : null };
    }
    const row = await this.saveDraft(userId, draft);
    const buttons = [[{ text: "✅ Salvar", data: `save:${row.id}` }, { text: "✖️ Cancelar", data: `cancel:${row.id}` }]];
    if (draft.wishOffer && !draft.wishId) buttons.push([{ text: `⭐ É o desejo “${draft.wishOffer.name.slice(0, 30)}”`, data: `wish:${row.id}` }]);
    const text = `${msg.draftSummary(draft, today)}${draft.wishId ? `\n⭐ Vai para as conquistas: <b>${msg.esc(draft.wishOffer.name)}</b>` : ""}\n\n<i>Algo errado? Cancele e mande de novo.</i>`;
    return messageId ? telegramApi.editMessage(chatId, messageId, text, buttons) : telegramApi.sendMessage(chatId, text, buttons);
  }

  async onButton(query) {
    const chatId = query.message?.chat?.id;
    const messageId = query.message?.message_id;
    const [action, draftId, extra] = String(query.data ?? "").split(":");
    const user = chatId ? await this.userOf(chatId) : null;
    if (!user) return telegramApi.answerCallback(query.id, "Chat não conectado ao Cacau.");

    const row = /^[0-9a-f-]{36}$/.test(draftId ?? "") ? await TelegramDao.findDraft(user.id, draftId) : null;
    if (!row) {
      await telegramApi.answerCallback(query.id);
      return telegramApi.editMessage(chatId, messageId, msg.expired());
    }
    const draft = row.payload;
    const today = todayIn();

    if (action === "card") {
      const cards = (await CreditCardDao.list(user.id)).filter((c) => c.isActive);
      const card = cards[Number(extra)];
      await TelegramDao.deleteDraft(user.id, row.id);
      await telegramApi.answerCallback(query.id);
      if (!card) return telegramApi.editMessage(chatId, messageId, msg.expired());
      return this.showDraft(chatId, messageId, user.id, this.withCard({ ...draft, cardId: card.id }, cards), today);
    }

    if (action === "wish" && draft.wishOffer) {
      if ((await TelegramDao.deleteDraft(user.id, row.id)) !== 1) return telegramApi.answerCallback(query.id);
      await telegramApi.answerCallback(query.id, "Ligado ao desejo");
      return this.showDraft(chatId, messageId, user.id, { ...draft, wishId: draft.wishOffer.id }, today);
    }

    if (action === "bill" && draft.type === "billpick") {
      const bill = draft.candidates[Number(extra)];
      await TelegramDao.deleteDraft(user.id, row.id);
      await telegramApi.answerCallback(query.id);
      if (!bill) return telegramApi.editMessage(chatId, messageId, msg.expired());
      const accounts = await AccountDao.list(user.id);
      return this.showBill(chatId, messageId, user.id, bill, draft.details, draft.fallback, { today, accounts });
    }

    if (action === "billpay" && draft.type === "bill") {
      if ((await TelegramDao.deleteDraft(user.id, row.id)) !== 1) return telegramApi.answerCallback(query.id);
      const summary = msg.billSummary(draft, today);
      try {
        await this.payBill(user.id, draft);
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        await telegramApi.answerCallback(query.id, "Não deu para pagar");
        return telegramApi.editMessage(chatId, messageId, `${summary}\n\n⚠️ Não paguei: ${msg.esc(error.message)}`);
      }
      await telegramApi.answerCallback(query.id, draft.plan.mode === "part" ? "Parte paga!" : "Paga!");
      return telegramApi.editMessage(chatId, messageId, msg.billPaid(summary, draft.plan));
    }

    if (action === "asnew" && draft.type === "bill" && draft.fallback) {
      await TelegramDao.deleteDraft(user.id, row.id);
      await telegramApi.answerCallback(query.id);
      await telegramApi.editMessage(chatId, messageId, "Certo, lanço como um gasto novo 👇");
      const [cards, accounts] = await Promise.all([CreditCardDao.list(user.id), AccountDao.list(user.id)]);
      return this.proposeEntry(chatId, user, draft.fallback, { today, cards, accounts });
    }

    if (action === "cancel") {
      await TelegramDao.deleteDraft(user.id, row.id);
      await telegramApi.answerCallback(query.id, "Cancelado");
      if (draft.type === "billpick") return telegramApi.editMessage(chatId, messageId, "Cancelado.");
      if (draft.type === "bill") return telegramApi.editMessage(chatId, messageId, msg.cancelled(msg.billSummary(draft, today)));
      return telegramApi.editMessage(chatId, messageId, draft.method === "card" && !draft.cardName ? "Cancelado." : msg.cancelled(msg.draftSummary(draft, today)));
    }

    if (action === "save" && draft.type !== "bill" && draft.type !== "billpick") {
      // The delete decides who saves when "Salvar" is tapped twice.
      if ((await TelegramDao.deleteDraft(user.id, row.id)) !== 1) return telegramApi.answerCallback(query.id);
      try {
        await this.saveEntry(user.id, draft);
      } catch (error) {
        // Rule errors (paid invoice, inactive account…) are shown to the user; anything else is a bug.
        if (!(error instanceof AppError)) throw error;
        await telegramApi.answerCallback(query.id, "Não deu para salvar");
        return telegramApi.editMessage(chatId, messageId, `${msg.draftSummary(draft, today)}\n\n⚠️ Não salvei: ${msg.esc(error.message)}`);
      }
      await telegramApi.answerCallback(query.id, "Salvo!");
      return telegramApi.editMessage(chatId, messageId, msg.saved(msg.draftSummary(draft, today)));
    }
    return telegramApi.answerCallback(query.id);
  }

  /** Creates the line or the purchase through the same services as the screens, recorded in the Histórico. */
  saveEntry(userId, d) {
    return runWithHistory(async (context) => {
      if (d.method === "card") {
        await CardService.createPurchase(userId, d.cardId, {
          description: d.description,
          totalCents: d.amountCents,
          installmentCount: d.installments,
          purchaseDate: d.date,
          icon: d.icon,
          color: d.color,
          categoryId: d.categoryId,
          wishId: d.wishId ?? undefined,
        });
      } else {
        await MonthService.createItem(userId, d.date.slice(0, 7), {
          kind: d.kind,
          name: d.description,
          amountCents: d.amountCents,
          dueDate: d.date,
          icon: d.icon,
          color: d.color,
          categoryId: d.categoryId,
          // A date still ahead becomes a line to pay / to receive (the money did not move yet).
          ...(d.date <= todayIn() ? { paid: true, paidAt: d.date } : { paid: false }),
          // null = "no account" for the service; undefined = the primary account.
          accountId: d.accountId ?? undefined,
          wishId: d.kind === "EXPENSE" ? (d.wishId ?? undefined) : undefined,
        });
      }
      await HistoryService.save(userId, changesOf(context)).catch((error) => logger.error("History not saved (Telegram)", { userId, error }));
    });
  }
}

export default new TelegramService();
