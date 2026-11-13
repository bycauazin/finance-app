import { BaseDao } from "./BaseDao.js";

/** Income/expense categories (two-level tree). */
class CategoryDao extends BaseDao {
  constructor() {
    super("category");
  }

  list(userId, { kind, includeArchived = false } = {}, options = {}) {
    return this.findAllOwned(
      userId,
      {
        where: { ...(kind ? { kind } : {}), ...(includeArchived ? {} : { isArchived: false }) },
        orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      },
      options,
    );
  }

  /** Sibling with the same name (case-insensitive) under the same parent/kind. */
  findSiblingByName(userId, { kind, parentId, name, exceptId }, options = {}) {
    return this.model(options).findFirst({
      where: {
        userId,
        kind,
        parentId: parentId ?? null,
        name: { equals: name, mode: "insensitive" },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
  }

  countChildren(userId, parentId, options = {}) {
    return this.countOwned(userId, { parentId }, options);
  }

  setChildrenArchived(userId, parentId, isArchived, options = {}) {
    return this.updateManyOwned(userId, { parentId }, { isArchived }, options);
  }

  createManyForUser(userId, categories, options = {}) {
    return this.model(options).createMany({ data: categories.map((c) => ({ ...c, userId })) });
  }
}

export default new CategoryDao();
