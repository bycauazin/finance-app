/**
 * Read-only: lists everything a user created or changed since a moment —
 * month lines, account movements (payments, transfers), card purchases,
 * prepayments and the audit log — to review a mix-up before undoing it.
 * Each row has a short tag ([L1], [M2]…) to point at when asking for a revert.
 *
 *   npm run db:changes:prod -- voce@email.com                 (since today 00:00, São Paulo)
 *   npm run db:changes:prod -- voce@email.com 2026-11-18 14:30
 *   node --env-file=.env scripts/recent-changes.js voce@email.com   (local)
 */
import { prisma } from "../src/database/prisma.js";
import CardService from "../src/services/CardService.js";

const [email, day, time = "00:00"] = process.argv.slice(2);
if (!email) {
  console.error("Uso: npm run db:changes:prod -- seu@email.com [AAAA-MM-DD] [HH:MM]");
  process.exit(1);
}
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const since = new Date(`${day ?? today}T${time}:00-03:00`);

const brl = (c) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (d) => (d ? d.toISOString().slice(0, 10).split("-").reverse().join("/") : "—");
const month = (d) => d.toISOString().slice(0, 7);
const at = (d) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
if (!user) {
  console.error(`Nenhum usuário com o e-mail ${email}.`);
  process.exit(1);
}
const uid = user.id;
const accounts = new Map((await prisma.financialAccount.findMany({ where: { userId: uid } })).map((a) => [a.id, a.name]));
const cards = new Map((await prisma.creditCard.findMany({ where: { userId: uid } })).map((c) => [c.id, c.name]));
const acc = (id) => (id ? (accounts.get(id) ?? id) : "—");

console.log(`\nMudanças de ${email} desde ${at(since)}\n`);

// Month lines created or changed
const items = await prisma.monthItem.findMany({
  where: { userId: uid, OR: [{ createdAt: { gte: since } }, { updatedAt: { gte: since } }] },
  orderBy: { updatedAt: "asc" },
});
console.log(`LINHAS DO MÊS (${items.length})`);
for (const [i, it] of items.entries()) {
  const created = it.createdAt >= since;
  console.log(
    `[L${i + 1}] ${created ? "CRIADA " : "ALTERADA"} ${at(created ? it.createdAt : it.updatedAt)} · mês ${month(it.month)} · ${it.kind}/${it.source} · "${it.name}" · ${brl(it.amountCents)} · ${it.status}` +
      `${it.paidAt ? ` em ${date(it.paidAt)}` : ""} · conta ${acc(it.accountId)}${it.cardId ? ` · cartão ${cards.get(it.cardId)}` : ""}${it.extraCents ? ` · extra ${brl(it.extraCents)}` : ""}  (id ${it.id})`,
  );
  if (it.source === "CARD_INVOICE") {
    const charges = await CardService.chargesFor(uid, it.cardId, month(it.month));
    console.log(`       fatura: parcelas + assinaturas lançadas = ${brl(charges)}; com o extra salvo = ${brl(charges + it.extraCents)}`);
  }
}

// Account movements
const entries = await prisma.accountEntry.findMany({ where: { userId: uid, createdAt: { gte: since } }, orderBy: { createdAt: "asc" } });
console.log(`\nMOVIMENTOS NAS CONTAS (${entries.length})`);
for (const [i, e] of entries.entries()) {
  console.log(
    `[M${i + 1}] ${at(e.createdAt)} · ${e.kind} · ${acc(e.accountId)} · ${e.amountCents > 0 ? "+" : ""}${brl(e.amountCents)} · data ${date(e.date)} · "${e.description}"` +
      `${e.transferGroupId ? ` · transferência ${e.transferGroupId.slice(0, 8)}` : ""}${e.monthItemId ? " · de uma linha do mês" : ""}  (id ${e.id})`,
  );
}

// Card purchases
const purchases = await prisma.cardPurchase.findMany({
  where: { userId: uid, OR: [{ createdAt: { gte: since } }, { updatedAt: { gte: since } }] },
  orderBy: { updatedAt: "asc" },
});
console.log(`\nCOMPRAS NO CARTÃO (${purchases.length})`);
for (const [i, p] of purchases.entries()) {
  const created = p.createdAt >= since;
  console.log(
    `[C${i + 1}] ${created ? "CRIADA " : "ALTERADA"} ${at(created ? p.createdAt : p.updatedAt)} · ${cards.get(p.cardId)} · "${p.description}" · ${brl(p.totalCents)} em ${p.installmentCount}x · compra ${date(p.purchaseDate)} · 1ª fatura ${month(p.firstMonth)}  (id ${p.id})`,
  );
}

// Prepayments
const prepayments = await prisma.installmentPrepayment.findMany({ where: { userId: uid, createdAt: { gte: since } }, orderBy: { createdAt: "asc" } });
console.log(`\nADIANTAMENTOS DE PARCELAS (${prepayments.length})`);
for (const [i, p] of prepayments.entries()) {
  console.log(`[A${i + 1}] ${at(p.createdAt)} · parcelas ${p.fromNumber}–${p.toNumber} · pago ${brl(p.paidCents)} (valia ${brl(p.originalCents)}) · data ${date(p.date)}  (id ${p.id})`);
}

// Audit log
const logs = await prisma.auditLog.findMany({ where: { userId: uid, createdAt: { gte: since } }, orderBy: { createdAt: "asc" } });
console.log(`\nREGISTRO DE AÇÕES (${logs.length})`);
for (const l of logs) console.log(`· ${at(l.createdAt)} · ${l.action}${l.metadata ? ` · ${JSON.stringify(l.metadata)}` : ""}`);

console.log("\nNada foi alterado: este comando só lê.\n");
await prisma.$disconnect();
