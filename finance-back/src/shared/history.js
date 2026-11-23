import { AsyncLocalStorage } from "node:async_hooks";

/**
 * "Histórico" capture: while a request that changes money data runs, every
 * write made through a DAO records each touched row before and after. At the
 * end of the request the changes become one HistoryAction (see
 * HistoryService), which can be undone later.
 *
 * Only the user's money data is recorded (accounts, movements, month lines,
 * cards, purchases, loans, debts, categories, fixed bills). Login, password,
 * sessions and security never are.
 */
const storage = new AsyncLocalStorage();

/** Prisma delegates whose rows are recorded. All have an `id` primary key. */
export const TRACKED_MODELS = new Set([
  "financialAccount",
  "accountEntry",
  "category",
  "recurringItem",
  "monthItem",
  "creditCard",
  "cardPurchase",
  "loan",
  "installmentPrepayment",
  "debt",
  "debtPayment",
  "wish",
]);

/** Starts recording for the rest of this async flow (one request). */
export function runWithHistory(fn) {
  const context = { paused: false, changes: new Map() };
  return storage.run(context, () => fn(context));
}

/** Runs `fn` without recording (automatic work, e.g. filling a month's lines when it is opened). */
export function withoutHistory(fn) {
  const context = storage.getStore();
  if (!context) return fn();
  return storage.run({ ...context, paused: true }, fn);
}

function current() {
  const context = storage.getStore();
  return context && !context.paused ? context : null;
}

/** Same row touched twice in one action: keep its first "before" and its last "after". */
function record(context, model, id, before, after) {
  const key = `${model}:${id}`;
  const previous = context.changes.get(key);
  if (previous) previous.after = after;
  else context.changes.set(key, { model, id, before, after });
}

/** Changes of the action, without rows created and deleted inside it. */
export function changesOf(context) {
  return [...context.changes.values()].filter((c) => c.before !== null || c.after !== null);
}

/**
 * Wraps a Prisma model delegate (of the client or of a transaction) so its
 * writes are recorded. Reads pass through untouched.
 */
export function tracked(delegate, model) {
  const context = current();
  if (!context || !TRACKED_MODELS.has(model)) return delegate;
  const byId = (id) => delegate.findUnique({ where: { id } });
  const writes = {
    async create(args) {
      const row = await delegate.create(args);
      record(context, model, row.id, null, await byId(row.id));
      return row;
    },
    async createMany(args) {
      const rows = await delegate.createManyAndReturn({ data: args.data, ...(args.skipDuplicates ? { skipDuplicates: true } : {}) });
      for (const row of rows) record(context, model, row.id, null, row);
      return { count: rows.length };
    },
    async update(args) {
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.update(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async updateMany(args) {
      const before = await delegate.findMany({ where: args.where });
      const result = await delegate.updateMany(args);
      const after = await delegate.findMany({ where: { id: { in: before.map((r) => r.id) } } });
      for (const b of before) record(context, model, b.id, b, after.find((a) => a.id === b.id) ?? null);
      return result;
    },
    async upsert(args) {
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.upsert(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async delete(args) {
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.delete(args);
      if (before) record(context, model, before.id, before, null);
      return row;
    },
    async deleteMany(args) {
      const before = await delegate.findMany({ where: args.where });
      const result = await delegate.deleteMany(args);
      for (const b of before) record(context, model, b.id, b, null);
      return result;
    },
  };
  return new Proxy(delegate, {
    get(target, prop) {
      if (Object.hasOwn(writes, prop)) return writes[prop];
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
