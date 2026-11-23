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
import { todayIn } from "../../utils/dateUtils.js";
import AccountService from "../AccountService.js";
import CardService from "../CardService.js";
import HistoryService from "../HistoryService.js";
import logger from "../logger.js";
import MonthService from "../MonthService.js";
import AuthTokenService from "../security/AuthTokenService.js";
import * as msg from "./messages.js";
import { parseMessage } from "./parser.js";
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
    const ctx = { today, cards, accounts };
    let parsed = parseMessage(text.replace(/^\/\w+@\w+/, (c) => c.split("@")[0]), ctx);

    // The rules did not understand, or probably misread a typo ("gatei", "catão"): the AI gets a try.
    // When it fails too, the rules' reading (or "não entendi") stands.
    const needsAI = (parsed.type === "unknown" && parsed.reason !== "empty") || (parsed.type === "entry" && parsed.suspect);
    if (needsAI && aiEnabled() && !text.startsWith("/")) {
      const reading = await this.askAI(user.id, text, ctx);
      if (reading?.type === "limit") {
        if (parsed.type === "unknown") return telegramApi.sendMessage(chatId, msg.aiLimit());
      } else if (reading) parsed = reading;
    }

    if (parsed.type === "query") return telegramApi.sendMessage(chatId, await this.answer(user, parsed.query, today));
    if (parsed.type === "unknown") return telegramApi.sendMessage(chatId, msg.notUnderstood(parsed.reason, parsed.amountCents));
    return this.proposeEntry(chatId, user, { ...parsed, text }, ctx);
  }

  /** The AI's reading, null when it did not understand, or { type: "limit" } past the hourly limit. */
  async askAI(userId, text, ctx) {
    const now = Date.now();
    const used = await RequestCounterDao.increment(`telegram-ai:${userId}`, new Date(now - (now % 3_600_000)));
    if (used > AI_PER_HOUR) return { type: "limit" };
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

  async answer(user, query, today) {
    if (query === "help") return msg.help(user.name);
    if (query === "spent_today") {
      const [account, purchases] = await Promise.all([TelegramDao.paidOneOffOn(user.id, today, ["EXPENSE"]), TelegramDao.purchasesOn(user.id, today)]);
      return msg.spentToday(
        { account, cardOnce: purchases.filter((p) => p.installmentCount === 1), cardInstallments: purchases.filter((p) => p.installmentCount > 1) },
        today,
      );
    }
    if (query === "income_today") return msg.incomeToday(await TelegramDao.incomeOn(user.id, today), today);
    return msg.balance(await AccountService.list(user.id, {}));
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
      if (cards.length === 0) return telegramApi.sendMessage(chatId, "Você não tem cartão ativo no Finance. Cadastre em Configurações → Cartões, ou mande como Pix/débito.");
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

  /** Sends (or edits `messageId` into) the summary with Salvar / Cancelar. */
  async showDraft(chatId, messageId, userId, draft, today) {
    const row = await this.saveDraft(userId, draft);
    const buttons = [[{ text: "✅ Salvar", data: `save:${row.id}` }, { text: "✖️ Cancelar", data: `cancel:${row.id}` }]];
    // Read by the rules: "Não é isso" lets the AI read the original message again.
    if (aiEnabled() && !draft.viaAI && draft.text) buttons.push([{ text: "🤖 Não é isso", data: `ai:${row.id}` }]);
    const text = `${msg.draftSummary(draft, today)}\n\n<i>Algo errado? Cancele e mande de novo.</i>`;
    return messageId ? telegramApi.editMessage(chatId, messageId, text, buttons) : telegramApi.sendMessage(chatId, text, buttons);
  }

  async onButton(query) {
    const chatId = query.message?.chat?.id;
    const messageId = query.message?.message_id;
    const [action, draftId, extra] = String(query.data ?? "").split(":");
    const user = chatId ? await this.userOf(chatId) : null;
    if (!user) return telegramApi.answerCallback(query.id, "Chat não conectado ao Finance.");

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

    if (action === "ai" && draft.text) {
      if ((await TelegramDao.deleteDraft(user.id, row.id)) !== 1) return telegramApi.answerCallback(query.id);
      await telegramApi.answerCallback(query.id);
      await telegramApi.editMessage(chatId, messageId, msg.aiRereading(draft.text));
      const [cards, accounts] = await Promise.all([CreditCardDao.list(user.id), AccountDao.list(user.id)]);
      const ctx = { today, cards, accounts };
      const reading = await this.askAI(user.id, draft.text, ctx);
      if (reading?.type === "limit") return telegramApi.sendMessage(chatId, msg.aiLimit());
      if (!reading) return telegramApi.sendMessage(chatId, msg.aiFailed());
      if (reading.type === "query") return telegramApi.sendMessage(chatId, await this.answer(user, reading.query, today));
      return this.proposeEntry(chatId, user, { ...reading, text: draft.text }, ctx);
    }

    if (action === "cancel") {
      await TelegramDao.deleteDraft(user.id, row.id);
      await telegramApi.answerCallback(query.id, "Cancelado");
      return telegramApi.editMessage(chatId, messageId, draft.method === "card" && !draft.cardName ? "Cancelado." : msg.cancelled(msg.draftSummary(draft, today)));
    }

    if (action === "save") {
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
          paid: true,
          paidAt: d.date,
          // null = "no account" for the service; undefined = the primary account.
          accountId: d.accountId ?? undefined,
        });
      }
      await HistoryService.save(userId, changesOf(context)).catch((error) => logger.error("History not saved (Telegram)", { userId, error }));
    });
  }
}

export default new TelegramService();
