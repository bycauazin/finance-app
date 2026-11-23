import { prisma } from "../database/prisma.js";
import HistoryDao from "../daos/HistoryDao.js";
import { withTransaction } from "../database/transaction.js";
import { ConflictError, NotFoundError } from "../shared/errors.js";
import { formatBRL } from "../utils/moneyUtils.js";
import { formatMonthShort } from "../utils/monthLabel.js";

const LIST_LIMIT = 60;
const ym = (date) => (date ? (date instanceof Date ? date.toISOString() : String(date)).slice(0, 7) : null);
const brDate = (date) =>
  new Date(date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** Fields that are not restored on an update (they describe the row itself). */
const KEEP_ON_UPDATE = new Set(["id", "createdAt", "updatedAt"]);

/**
 * "Histórico": each user action on money data, in words, with "Desfazer".
 * Undoing puts every row the action touched back as it was before (rows it
 * created are removed, rows it deleted come back), in one transaction. It is
 * refused when a later action, still in effect, touched any of the same rows:
 * that one must be undone first (or both, with "desfazer tudo a partir daqui").
 */
class HistoryService {
  // ───────────── Recording ─────────────

  /** Saves the changes of one request as an action; returns its id (or null when nothing changed). */
  async save(userId, changes) {
    if (changes.length === 0) return null;
    const summary = await this.describe(userId, changes);
    const row = await HistoryDao.create(userId, { summary, changes: JSON.parse(JSON.stringify(changes)) });
    return row.id;
  }

  /** One sentence for an action, from the rows it touched. */
  async describe(userId, changes) {
    const accountIds = [...new Set(changes.flatMap((c) => [c.before?.accountId, c.after?.accountId]).filter(Boolean))];
    const accounts = accountIds.length ? await prisma.financialAccount.findMany({ where: { userId, id: { in: accountIds } }, select: { id: true, name: true } }) : [];
    const accountName = (id) => accounts.find((a) => a.id === id)?.name ?? "conta";
    const of = (model) => changes.filter((c) => c.model === model);
    const created = (c) => c.before === null;
    const deleted = (c) => c.after === null;
    const month = (row) => (row?.month ? ` (${formatMonthShort(ym(row.month))})` : "");

    // Movements first: they say best what happened to the money.
    const entries = of("accountEntry");
    const transfer = entries.filter((c) => created(c) && c.after.kind === "TRANSFER");
    if (transfer.length === 2) {
      const out = transfer.find((c) => c.after.amountCents < 0).after;
      const into = transfer.find((c) => c.after.amountCents > 0).after;
      return `Transferiu ${formatBRL(into.amountCents)} de ${accountName(out.accountId)} para ${accountName(into.accountId)}`;
    }
    const advance = entries.find((c) => c.after?.kind === "INVOICE_ADVANCE" || c.before?.kind === "INVOICE_ADVANCE");
    if (advance) {
      const row = advance.after ?? advance.before;
      if (!row.description?.startsWith("Adiantamento da fatura ")) {
        // A bill paid in parts ("Parte de Inglês (nov/26)").
        return `${created(advance) ? "Pagou parte" : "Desfez a parte paga"} de ${formatBRL(-row.amountCents)} em ${row.description.replace(/^Parte de /, "")}`;
      }
      return `${created(advance) ? "Adiantou" : "Desfez adiantamento de"} ${formatBRL(-row.amountCents)} na fatura ${row.description.replace(/^Adiantamento da fatura /, "")}`;
    }

    const items = of("monthItem");
    const item = items.find(created) ?? items.find(deleted) ?? items[0];
    if (item) {
      const b = item.before;
      const a = item.after;
      const row = a ?? b;
      const name = `“${row.name}”${month(row)}`;
      if (created(item)) {
        const what = row.kind === "EXPENSE" ? "saída" : row.kind === "SALARY" ? "salário" : row.kind === "LOAN_RECEIVED" ? "empréstimo recebido" : "entrada";
        return `Lançou ${what} ${name} ${formatBRL(row.amountCents)}`;
      }
      if (deleted(item)) return `Excluiu ${name} ${formatBRL(row.amountCents)}`;
      const amount = b.amountCents !== a.amountCents ? ` · ${formatBRL(b.amountCents)} → ${formatBRL(a.amountCents)}` : "";
      if (b.status !== "PAID" && a.status === "PAID") return `${a.kind === "EXPENSE" ? "Pagou" : "Recebeu"} ${name}${amount || ` ${formatBRL(a.amountCents)}`}`;
      if (b.status === "PAID" && a.status !== "PAID") return `Desfez o pagamento de ${name}`;
      if (a.status === "SKIPPED" && b.status !== "SKIPPED") return `Marcou ${name} como “não houve”`;
      if (b.status === "SKIPPED" && a.status !== "SKIPPED") return `Restaurou ${name}`;
      if (amount) return `Mudou o valor de ${name}${amount}`;
      return `Editou ${name}`;
    }

    const adjust = entries.find((c) => created(c) && ["ADJUSTMENT", "BENEFIT_CREDIT"].includes(c.after.kind));
    if (adjust) {
      const e = adjust.after;
      return e.kind === "ADJUSTMENT" ? `Ajustou o saldo de ${accountName(e.accountId)} (${formatBRL(e.amountCents, { signed: true })})` : `Crédito de ${formatBRL(e.amountCents)} em ${accountName(e.accountId)}`;
    }
    const removedEntry = entries.find(deleted);
    if (removedEntry) return `Desfez a movimentação “${removedEntry.before.description}”`;

    const wish = of("wish")[0];
    if (wish?.before && wish.after && Boolean(wish.before.purchasedOn) !== Boolean(wish.after.purchasedOn)) {
      return wish.after.purchasedOn ? `Conquistou “${wish.after.name}”` : `Reabriu o desejo “${wish.after.name}”`;
    }

    const named = [
      ["cardPurchase", "compra", (r) => `${r.description} ${formatBRL(r.totalCents)}${r.installmentCount > 1 ? ` em ${r.installmentCount}×` : ""}`],
      ["installmentPrepayment", "adiantamento de parcelas", (r) => `${formatBRL(r.paidCents)}`],
      ["creditCard", "cartão", (r) => r.name],
      ["financialAccount", "conta", (r) => r.name],
      ["recurringItem", "conta fixa", (r) => r.name],
      ["loan", "empréstimo", (r) => r.name ?? r.description ?? ""],
      ["debtPayment", "pagamento de dívida", (r) => formatBRL(r.amountCents ?? 0)],
      ["debt", "dívida", (r) => r.name ?? r.description ?? ""],
      ["category", "categoria", (r) => r.name],
      ["wish", "desejo", (r) => r.name],
    ];
    for (const [model, label, text] of named) {
      const change = of(model)[0];
      if (!change) continue;
      const row = change.after ?? change.before;
      const verb = created(change) ? "Criou" : deleted(change) ? "Excluiu" : "Editou";
      return `${verb} ${label} “${text(row)}”`.replace(/ “”$/, "");
    }
    return "Alteração nos dados";
  }

  // ───────────── Reading ─────────────

  async list(userId) {
    const rows = await HistoryDao.listRecent(userId, LIST_LIMIT);
    return rows.map((r) => ({ id: r.id, summary: r.summary, createdAt: r.createdAt.toISOString(), undoneAt: r.undoneAt?.toISOString() ?? null, changes: r.changes.length }));
  }

  // ───────────── Undoing ─────────────

  /** Undoes one action. */
  async undo(userId, id) {
    return this.undoActions(userId, id, false);
  }

  /** Undoes this action and every one after it that is still in effect (newest first). */
  async undoFrom(userId, id) {
    return this.undoActions(userId, id, true);
  }

  async undoActions(userId, id, fromHere) {
    return withTransaction(async (tx) => {
      const action = await HistoryDao.findOwned(userId, id, { tx });
      if (!action) throw new NotFoundError("Ação não encontrada no histórico.");
      if (action.undoneAt) throw new ConflictError("Esta ação já foi desfeita.");
      const targets = fromHere ? await HistoryDao.listActiveFrom(userId, action.createdAt, { tx }) : [action];
      const ids = new Set(targets.map((t) => t.id));

      // A later action (not being undone now) that touched the same rows blocks it.
      const keys = new Set(targets.flatMap((t) => t.changes.map((c) => `${c.model}:${c.id}`)));
      const later = (await HistoryDao.listActiveAfter(userId, action.createdAt, { tx })).filter((a) => !ids.has(a.id));
      const blocker = later.reverse().find((a) => a.changes.some((c) => keys.has(`${c.model}:${c.id}`)));
      if (blocker) {
        throw new ConflictError(
          `Não dá para desfazer sozinho: “${blocker.summary}” (${brDate(blocker.createdAt)}) mexeu nos mesmos dados depois. Desfaça essa primeiro, ou use “Desfazer tudo a partir daqui”.`,
          { blockedBy: blocker.id },
        );
      }

      try {
        for (const target of targets) {
          for (const change of [...target.changes].reverse()) await this.revert(tx, change);
        }
      } catch (error) {
        if (error?.code === "P2003" || error?.code === "P2002" || error?.code === "P2025") {
          throw new ConflictError("Não dá para desfazer: outros dados do app já dependem disso agora (por exemplo, linhas de meses abertos depois).");
        }
        throw error;
      }
      await HistoryDao.markUndone(userId, [...ids], { tx });
      return { undone: targets.map((t) => ({ id: t.id, summary: t.summary })) };
    });
  }

  /** Puts one row back as it was before the action. */
  async revert(tx, { model, id, before, after }) {
    const delegate = tx[model];
    if (before === null) {
      await delegate.deleteMany({ where: { id } }); // it was created by the action
      return;
    }
    if (after === null) {
      await delegate.create({ data: before }); // it was deleted by the action
      return;
    }
    const data = Object.fromEntries(Object.entries(before).filter(([k]) => !KEEP_ON_UPDATE.has(k)));
    await delegate.update({ where: { id }, data });
  }
}

export default new HistoryService();
