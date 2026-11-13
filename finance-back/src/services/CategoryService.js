import CategoryDao from "../daos/CategoryDao.js";
import { withTransaction } from "../database/transaction.js";
import { ConflictError, NotFoundError, ValidationError, isForeignKeyViolation } from "../shared/errors.js";
import AuditService from "./AuditService.js";

/** Category of the automatic lines (debt payments, loan installments and prepayments). */
export const DEBTS_CATEGORY = "Dívidas e empréstimos";

class CategoryService {
  /**
   * Category for a line, fixed bill or purchase: `undefined` = unchanged,
   * `null` = none. It must be the user's and of the right kind (bills use
   * EXPENSE categories; salary and other money in, INCOME ones).
   */
  async resolveFor(userId, categoryId, lineKind, options = {}) {
    if (categoryId === undefined || categoryId === null) return categoryId;
    const kind = lineKind === "EXPENSE" ? "EXPENSE" : "INCOME";
    const category = await CategoryDao.findOwned(userId, categoryId, options);
    if (!category || category.kind !== kind) {
      throw new ValidationError("Categoria inválida.", { categoryId: kind === "EXPENSE" ? "Escolha uma categoria de saída." : "Escolha uma categoria de entrada." });
    }
    return category.id;
  }

  /** The user's active category with this exact name (case-insensitive), or null. */
  async findIdByName(userId, kind, name, options = {}) {
    const found = await CategoryDao.findAllOwned(userId, { where: { kind, isArchived: false, name: { equals: name, mode: "insensitive" } }, select: { id: true }, take: 1 }, options);
    return found[0]?.id ?? null;
  }

  toDto(c) {
    return { id: c.id, parentId: c.parentId, kind: c.kind, name: c.name, color: c.color, icon: c.icon, isArchived: c.isArchived, sortOrder: c.sortOrder };
  }

  /** Two-level tree: top-level categories with their `children`. */
  toTree(categories) {
    const roots = [];
    const byId = new Map(categories.map((c) => [c.id, { ...this.toDto(c), children: [] }]));
    for (const c of categories) {
      const node = byId.get(c.id);
      if (c.parentId && byId.has(c.parentId)) byId.get(c.parentId).children.push(node);
      else if (!c.parentId) roots.push(node);
    }
    return roots;
  }

  async list(userId, filters) {
    return this.toTree(await CategoryDao.list(userId, filters));
  }

  async findOwnedOrThrow(userId, id, options) {
    const category = await CategoryDao.findOwned(userId, id, options);
    if (!category) throw new NotFoundError("Categoria não encontrada.");
    return category;
  }

  async assertUniqueName(userId, params, options) {
    if (await CategoryDao.findSiblingByName(userId, params, options)) {
      const message = "Já existe uma categoria com esse nome aqui.";
      throw new ConflictError(message, { name: message });
    }
  }

  async create(userId, input) {
    return withTransaction(async (tx) => {
      if (input.parentId) {
        const parent = await this.findOwnedOrThrow(userId, input.parentId, { tx });
        if (parent.parentId) throw new ValidationError("Subcategorias não podem ter subcategorias.", { parentId: "Escolha uma categoria principal." });
        if (parent.kind !== input.kind) {
          throw new ValidationError("A subcategoria deve ser do mesmo tipo da categoria principal.", { parentId: "Tipo diferente da categoria principal." });
        }
      }
      await this.assertUniqueName(userId, input, { tx });
      return this.toDto(await CategoryDao.create(userId, { ...input, parentId: input.parentId ?? null }, { tx }));
    });
  }

  /** Archiving a top-level category also archives its subcategories. */
  async update(userId, id, input) {
    return withTransaction(async (tx) => {
      const current = await this.findOwnedOrThrow(userId, id, { tx });
      if (input.name !== undefined) {
        await this.assertUniqueName(userId, { kind: current.kind, parentId: current.parentId, name: input.name, exceptId: id }, { tx });
      }
      if (input.isArchived === false && current.parentId) {
        const parent = await this.findOwnedOrThrow(userId, current.parentId, { tx });
        if (parent.isArchived) throw new ValidationError("Reative primeiro a categoria principal.");
      }
      const updated = await CategoryDao.updateOwned(userId, id, input, { tx });
      if (input.isArchived !== undefined && !current.parentId) await CategoryDao.setChildrenArchived(userId, id, input.isArchived, { tx });
      return this.toDto(updated);
    });
  }

  /** Deletes a category not used anywhere and without subcategories. */
  async remove(userId, id) {
    try {
      await withTransaction(async (tx) => {
        const category = await this.findOwnedOrThrow(userId, id, { tx });
        if ((await CategoryDao.countChildren(userId, id, { tx })) > 0) {
          throw new ConflictError("Exclua ou mova as subcategorias antes, ou arquive a categoria.");
        }
        await CategoryDao.deleteOwned(userId, id, { tx });
        await AuditService.record({ userId, action: "category.deleted", entityType: "category", entityId: id, metadata: { name: category.name, kind: category.kind } }, { tx });
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new ConflictError("Esta categoria está em uso e não pode ser excluída. Arquive-a.");
      throw error;
    }
  }
}

export default new CategoryService();
