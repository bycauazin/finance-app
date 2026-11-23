import CategoryDao from "../daos/CategoryDao.js";
import WishDao from "../daos/WishDao.js";
import { withTransaction } from "../database/transaction.js";
import { ConflictError, NotFoundError, ValidationError } from "../shared/errors.js";
import { civilDateToDb, dbToCivilDate, todayIn } from "../utils/dateUtils.js";

const strip = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

class WishService {
  dto(row) {
    return {
      id: row.id,
      name: row.name,
      categoryId: row.categoryId,
      priority: row.priority,
      estimatedCents: row.estimatedCents,
      purchasedOn: row.purchasedOn ? dbToCivilDate(row.purchasedOn) : null,
      actualCents: row.actualCents,
      paymentMethod: row.paymentMethod,
      addedOn: todayIn(undefined, row.createdAt),
      // Bought with the price recorded: paid − estimate (negative = paid less than planned).
      differenceCents: row.actualCents !== null && row.estimatedCents !== null ? row.actualCents - row.estimatedCents : null,
    };
  }

  /**
   * "Dá para comprar?": going down the list (priority first, then the oldest),
   * the pending items with an estimate that still fit in the month's leftover
   * get `fitsInLeftover: true`. One that does not fit is skipped and the next,
   * cheaper ones may still fit. Without an estimate, `null`.
   */
  async list(userId, { leftCents = null } = {}) {
    const rows = await WishDao.findAllOwned(userId, {
      orderBy: [{ purchasedOn: { sort: "desc", nulls: "first" } }, { priority: "asc" }, { createdAt: "asc" }],
    });
    const pending = rows.filter((row) => !row.purchasedOn);
    const fits = new Map();
    let room = leftCents ?? 0;
    for (const row of pending) {
      if (row.estimatedCents === null || leftCents === null) continue;
      fits.set(row.id, row.estimatedCents <= room);
      if (row.estimatedCents <= room) room -= row.estimatedCents;
    }
    const bought = rows.filter((row) => row.actualCents !== null && row.estimatedCents !== null);
    return {
      items: rows.map((row) => ({ ...this.dto(row), fitsInLeftover: fits.get(row.id) ?? null })),
      totals: {
        pendingCount: pending.length,
        estimatedCount: pending.filter((row) => row.estimatedCents !== null).length,
        estimatedCents: pending.reduce((sum, row) => sum + (row.estimatedCents ?? 0), 0),
        leftCents,
        fitCount: [...fits.values()].filter(Boolean).length,
        // Conquests with both values: how far the real prices were from the estimates, all together.
        boughtDifferenceCents: bought.length ? bought.reduce((sum, row) => sum + row.actualCents - row.estimatedCents, 0) : null,
      },
    };
  }

  /** Pending wish whose name matches an expense description ("PS5" in "PS5 slim"), or null. */
  async matchPending(userId, description, options) {
    const words = (s) => strip(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const text = strip(description);
    const rows = await WishDao.findAllOwned(userId, { where: { purchasedOn: null }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }] }, options);
    const said = new Set(words(description));
    return rows.find((row) => {
      const name = strip(row.name);
      if (name.length >= 3 && (text.includes(name) || name.includes(text))) return true;
      const key = words(row.name).filter((w) => w.length >= 4);
      return key.length > 0 && key.every((w) => said.has(w));
    }) ?? null;
  }

  async assertCategory(userId, categoryId, options) {
    if (!categoryId) return;
    const category = await CategoryDao.findOwned(userId, categoryId, options);
    if (!category || category.kind !== "WISH" || category.isArchived) {
      const message = "Escolha uma categoria ativa de desejos.";
      throw new ValidationError(message, { categoryId: message });
    }
  }

  async create(userId, input) {
    return withTransaction(async (tx) => {
      await this.assertCategory(userId, input.categoryId, { tx });
      return this.dto(await WishDao.create(userId, input, { tx }));
    });
  }

  async change(userId, id, operation, options) {
    try {
      return await operation();
    } catch (error) {
      if (error.code !== "P2025") throw error;
      const row = await WishDao.findOwned(userId, id, options);
      if (!row) throw new NotFoundError("Desejo não encontrado.");
      throw new ConflictError("Este desejo já tem uma saída registrada. Use o Histórico para desfazer o lançamento.");
    }
  }

  async update(userId, id, input) {
    return withTransaction(async (tx) => {
      const current = await WishDao.findOwned(userId, id, { tx });
      if (!current) throw new NotFoundError("Desejo não encontrado.");
      if (input.categoryId !== current.categoryId) await this.assertCategory(userId, input.categoryId, { tx });
      return this.dto(await this.change(userId, id, () => WishDao.updateOwned(userId, id, input, { tx }), { tx }));
    });
  }

  remove(userId, id) {
    return this.change(userId, id, () => WishDao.deleteOwned(userId, id));
  }

  async setPurchased(userId, id, purchased) {
    const where = { id, userId, actualCents: null, purchasedOn: purchased ? null : { not: null } };
    const data = { purchasedOn: purchased ? civilDateToDb(todayIn()) : null };
    await WishDao.updateManyOwned(userId, where, data);
    const row = await WishDao.findOwned(userId, id);
    if (!row) throw new NotFoundError("Desejo não encontrado.");
    if (!purchased && row.actualCents !== null) {
      throw new ConflictError("Use o Histórico para desfazer a saída deste desejo.");
    }
    return this.dto(row);
  }

  /** The caller writes the expense in the same transaction. The predicate prevents duplicate charges on retries. */
  async recordPurchase(userId, id, { date, actualCents, paymentMethod }, options) {
    await this.change(userId, id, () => WishDao.model(options).update({
      where: { id_userId: { id, userId }, actualCents: null },
      data: { purchasedOn: civilDateToDb(date), actualCents, paymentMethod },
    }), options);
  }
}

export default new WishService();
