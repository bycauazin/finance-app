import { prisma } from "../database/prisma.js";
import { civilDateToDb } from "../utils/dateUtils.js";

/**
 * Telegram link and drafts, plus the small reads the bot answers with.
 * Every read of money data is filtered by `userId`.
 */
class TelegramDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  // ── Link ──

  findLinkByUser(userId, options = {}) {
    return this.db(options).telegramLink.findUnique({ where: { userId } });
  }

  /** The linked user of a chat (with what the bot needs to know about them), or null. */
  findLinkByChat(chatId, options = {}) {
    return this.db(options).telegramLink.findUnique({
      where: { chatId: BigInt(chatId) },
      include: { user: { select: { id: true, name: true, approvedAt: true, emailVerifiedAt: true, demoExpiresAt: true } } },
    });
  }

  /** Links `chatId` to the user. A chat or a user linked before loses the old link (one each way). */
  async link(userId, chatId, username, options = {}) {
    const db = this.db(options);
    await db.telegramLink.deleteMany({ where: { OR: [{ userId }, { chatId: BigInt(chatId) }] } });
    return db.telegramLink.create({ data: { userId, chatId: BigInt(chatId), username: username ?? null } });
  }

  unlink(userId, options = {}) {
    return this.db(options).telegramLink.deleteMany({ where: { userId } });
  }

  // ── Drafts ──

  createDraft(userId, payload, expiresAt, options = {}) {
    return this.db(options).telegramDraft.create({ data: { userId, payload, expiresAt } });
  }

  /** The draft, only if it is this user's and still valid. */
  findDraft(userId, id, options = {}) {
    return this.db(options).telegramDraft.findFirst({ where: { id, userId, expiresAt: { gt: new Date() } } });
  }

  /** Returns how many rows were deleted (1 = this call used the draft; a double tap on "Salvar" gets 0). */
  async deleteDraft(userId, id, options = {}) {
    const { count } = await this.db(options).telegramDraft.deleteMany({ where: { id, userId } });
    return count;
  }

  /** Housekeeping: old drafts of this user and expired ones of everybody. */
  deleteStaleDrafts(userId, options = {}) {
    return this.db(options).telegramDraft.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } });
  }

  // ── Reads for the answers ──

  /** One-off lines paid on `date` (Pix, débito, dinheiro, extras), of the given kinds. */
  paidOneOffOn(userId, date, kinds, options = {}) {
    return this.db(options).monthItem.findMany({
      where: { userId, source: "ONE_OFF", status: "PAID", kind: { in: kinds }, paidAt: civilDateToDb(date) },
      select: { name: true, amountCents: true, kind: true },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Lines of any source received on `date` (salary included). */
  incomeOn(userId, date, options = {}) {
    return this.db(options).monthItem.findMany({
      where: { userId, status: "PAID", kind: { in: ["SALARY", "EXTRA_INCOME"] }, paidAt: civilDateToDb(date) },
      select: { name: true, amountCents: true, kind: true },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Card purchases made on `date`. */
  purchasesOn(userId, date, options = {}) {
    return this.db(options).cardPurchase.findMany({
      where: { userId, purchaseDate: civilDateToDb(date) },
      select: { description: true, totalCents: true, installmentCount: true, card: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });
  }
}

export default new TelegramDao();
