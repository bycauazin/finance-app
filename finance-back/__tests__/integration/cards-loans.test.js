import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function setup() {
  const ctx = await createLoggedInUser();
  const send = (method) => (path, body) => ctx.agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const t = { ...ctx, post: send("post"), patch: send("patch"), del: send("delete"), get: (path) => ctx.agent.get(`/api/v1${path}`) };
  t.month = async (ym) => (await t.get(`/months/${ym}`)).body.data;
  return t;
}

const card = (overrides = {}) => ({ name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-01", ...overrides });
const purchase = (overrides = {}) => ({
  description: "Geladeira",
  totalCents: 300_000,
  installmentCount: 3,
  purchaseDate: "2026-01-02", // before closing day 3 → invoice of jan
  icon: "shopping-bag",
  color: "#b07fc7",
  ...overrides,
});
const invoiceOf = (month, cardId) => month.items.find((i) => i.cardId === cardId);

describe("credit cards: monthly invoice with installments", () => {
  it("shows one invoice per month whose total is the installments of that month", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const p = await t.post(`/cards/${c.id}/purchases`, purchase());
    expect(p.status).toBe(201);
    expect(p.body.data).toMatchObject({ firstMonth: "2026-01", lastMonth: "2026-03", paidCount: 0, remainingCents: 300_000 });

    const jan = await t.month("2026-01");
    const inv = invoiceOf(jan, c.id);
    expect(inv).toMatchObject({ source: "CARD_INVOICE", name: "Nubank", amountCents: 100_000, dueDate: "2026-01-10", kind: "EXPENSE" });
    expect(inv.invoice.installments).toEqual([expect.objectContaining({ description: "Geladeira", number: 1, count: 3, amountCents: 100_000 })]);

    expect(invoiceOf(await t.month("2026-03"), c.id).amountCents).toBe(100_000);
    expect(invoiceOf(await t.month("2026-04"), c.id).amountCents).toBe(0);
    expect(await prisma.monthItem.count({ where: { cardId: c.id } })).toBe(3); // jan, mar, apr opened
  });

  it("a purchase shows in the month it was made (spent) and is charged in the invoice", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.post(`/cards/${c.id}/purchases`, purchase({ description: "Mercado", totalCents: 7_000, installmentCount: 1, purchaseDate: "2026-01-20" }));

    const jan = await t.month("2026-01");
    expect(jan.cardPurchases).toEqual([
      expect.objectContaining({ description: "Mercado", cardName: "Nubank", totalCents: 7_000, date: "2026-01-20", invoiceMonth: "2026-02" }),
    ]);
    // Only shown here: the invoice of feb is what charges it.
    expect(invoiceOf(jan, c.id).amountCents).toBe(0);
    expect(invoiceOf(await t.month("2026-02"), c.id).amountCents).toBe(7_000);
    expect((await t.month("2026-02")).cardPurchases).toEqual([]);
  });

  it("a purchase added later updates invoices already opened (pending ones)", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.month("2026-02");
    await t.post(`/cards/${c.id}/purchases`, purchase({ purchaseDate: "2026-01-20", totalCents: 50_000, installmentCount: 2 }));
    expect(invoiceOf(await t.month("2026-02"), c.id).amountCents).toBe(25_000);
  });

  it("paying the invoice marks the installment as paid and the purchase goes down", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const c = (await t.post("/cards", card())).body.data;
    await t.post(`/cards/${c.id}/purchases`, purchase());

    const inv = invoiceOf(await t.month("2026-01"), c.id);
    expect((await t.post(`/month-items/${inv.id}/pay`, { paidAt: "2026-01-10" })).status).toBe(200);

    const detail = (await t.get(`/cards/${c.id}`)).body.data;
    const p = detail.purchases[0];
    expect(p.paidCount).toBe(1);
    expect(p.remainingCents).toBe(200_000);
    expect(p.installments.map((i) => i.status)).toEqual(["PAID", "PENDING", "PENDING"]);
    expect(p.isLocked).toBe(true);
    expect(detail.usedCents).toBe(200_000);
  });

  it("typing the invoice total keeps the difference as other spending; it cannot be below the installments", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.post(`/cards/${c.id}/purchases`, purchase());
    const inv = invoiceOf(await t.month("2026-01"), c.id);

    const low = await t.patch(`/month-items/${inv.id}`, { amountCents: 50_000 });
    expect(low.status).toBe(422);
    expect(low.body.fields.amountCents).toMatch(/1\.000,00/);

    const ok = await t.patch(`/month-items/${inv.id}`, { amountCents: 145_000 });
    expect(ok.body.data).toMatchObject({ amountCents: 145_000, extraCents: 45_000 });

    // A new purchase keeps the typed "other spending" on top.
    await t.post(`/cards/${c.id}/purchases`, purchase({ description: "Tênis", totalCents: 20_000, installmentCount: 1 }));
    expect(invoiceOf(await t.month("2026-01"), c.id)).toMatchObject({ amountCents: 165_000, extraCents: 45_000 });
  });

  it("refuses purchases that would change an invoice already paid, and money edits on locked purchases", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const p = (await t.post(`/cards/${c.id}/purchases`, purchase())).body.data;
    const inv = invoiceOf(await t.month("2026-01"), c.id);
    await t.post(`/month-items/${inv.id}/pay`, { accountId: null });

    const late = await t.post(`/cards/${c.id}/purchases`, purchase({ description: "Late" }));
    expect(late.status).toBe(409);
    expect(late.body.message).toMatch(/jan\/26/);

    expect((await t.patch(`/card-purchases/${p.id}`, { totalCents: 330_000 })).status).toBe(409);
    expect((await t.patch(`/card-purchases/${p.id}`, { description: "Geladeira Brastemp" })).body.data.description).toBe("Geladeira Brastemp");
    expect((await t.del(`/card-purchases/${p.id}`)).status).toBe(409);
  });

  it("installments before the card was added to the app count as already paid", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card({ startMonth: "2026-03" }))).body.data;
    const p = (await t.post(`/cards/${c.id}/purchases`, purchase({ installmentCount: 6, totalCents: 600_000 }))).body.data;
    expect(p.paidCount).toBe(2); // jan and feb were before the app
    expect(p.isLocked).toBe(false);
    expect((await t.month("2026-02")).items).toHaveLength(0);
    expect(invoiceOf(await t.month("2026-03"), c.id).amountCents).toBe(100_000);
  });

  it("editing a purchase moves its installments; deleting it empties the invoices", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const p = (await t.post(`/cards/${c.id}/purchases`, purchase())).body.data;
    await t.month("2026-01");
    await t.month("2026-04");

    await t.patch(`/card-purchases/${p.id}`, { firstMonth: "2026-02" });
    expect(invoiceOf(await t.month("2026-01"), c.id).amountCents).toBe(0);
    expect(invoiceOf(await t.month("2026-04"), c.id).amountCents).toBe(100_000);

    expect((await t.del(`/card-purchases/${p.id}`)).status).toBe(204);
    expect(invoiceOf(await t.month("2026-04"), c.id).amountCents).toBe(0);
  });

  it("a card with paid invoices cannot be deleted; deactivating stops future invoices", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const inv = invoiceOf(await t.month("2026-01"), c.id);
    await t.patch(`/month-items/${inv.id}`, { amountCents: 10_000 });
    await t.post(`/month-items/${inv.id}/pay`, { accountId: null });

    expect((await t.del(`/cards/${c.id}`)).status).toBe(409);
    expect((await t.patch(`/cards/${c.id}`, { isActive: false })).status).toBe(200);
    expect(invoiceOf(await t.month("2027-06"), c.id)).toBeUndefined();
    expect(invoiceOf(await t.month("2026-01"), c.id).status).toBe("PAID");
  });

  it("card invoice lines cannot be deleted from the month (they come back)", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const inv = invoiceOf(await t.month("2026-01"), c.id);
    const res = await t.del(`/month-items/${inv.id}`);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Cartões/);
  });

  it("card names are unique per user and other users' cards are 404", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    expect((await t.post("/cards", card())).status).toBe(409);

    const other = await setup();
    expect((await other.get(`/cards/${c.id}`)).status).toBe(404);
    expect((await other.post(`/cards/${c.id}/purchases`, purchase())).status).toBe(404);
    expect((await other.get("/cards")).body.data).toHaveLength(0);
  });
});

describe("loans: monthly installments", () => {
  const loan = (overrides = {}) => ({
    name: "Empréstimo carro",
    icon: "car",
    color: "#5b8fd1",
    principalCents: 1_000_000,
    installmentCents: 100_000,
    installmentCount: 12,
    firstMonth: "2026-01",
    dueDay: 15,
    ...overrides,
  });

  it("puts installment n/N in each month and skips those paid before the app", async () => {
    const t = await setup();
    const l = (await t.post("/loans", loan({ paidOutsideCount: 2 }))).body.data;
    expect(l).toMatchObject({ totalCents: 1_200_000, interestCents: 200_000, paidCount: 2, remainingCount: 10, remainingCents: 1_000_000, lastMonth: "2026-12" });

    expect((await t.month("2026-02")).items).toHaveLength(0);
    const mar = (await t.month("2026-03")).items[0];
    expect(mar).toMatchObject({ source: "LOAN", amountCents: 100_000, dueDate: "2026-03-15", installment: { number: 3, count: 12 } });
    expect((await t.month("2027-01")).items).toHaveLength(0);
  });

  it("paying an installment lowers the remaining balance", async () => {
    const t = await setup();
    const l = (await t.post("/loans", loan())).body.data;
    const jan = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${jan.id}/pay`, { accountId: null });
    const after = (await t.get(`/loans/${l.id}`)).body.data;
    expect(after).toMatchObject({ paidCount: 1, remainingCount: 11, remainingCents: 1_100_000 });
  });

  it("editing the installment amount updates open months, not paid nor individually edited ones", async () => {
    const t = await setup();
    const l = (await t.post("/loans", loan())).body.data;
    const jan = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${jan.id}/pay`, { accountId: null });
    const feb = (await t.month("2026-02")).items[0];
    await t.patch(`/month-items/${feb.id}`, { amountCents: 90_000 });
    await t.month("2026-03");

    await t.patch(`/loans/${l.id}`, { installmentCents: 110_000, name: "Carro" });
    expect((await t.month("2026-01")).items[0]).toMatchObject({ amountCents: 100_000, name: "Empréstimo carro" });
    expect((await t.month("2026-02")).items[0]).toMatchObject({ amountCents: 90_000, name: "Carro" });
    expect((await t.month("2026-03")).items[0]).toMatchObject({ amountCents: 110_000, name: "Carro" });
  });

  it("shortening the loan (payoff) removes open installments, but never below a paid one", async () => {
    const t = await setup();
    const l = (await t.post("/loans", loan())).body.data;
    const mar = (await t.month("2026-03")).items[0];
    await t.post(`/month-items/${mar.id}/pay`, { accountId: null });
    await t.month("2026-06");

    expect((await t.patch(`/loans/${l.id}`, { installmentCount: 2 })).status).toBe(422);
    const res = await t.patch(`/loans/${l.id}`, { installmentCount: 5 });
    expect(res.body.data).toMatchObject({ installmentCount: 5, lastMonth: "2026-05" });
    expect((await t.month("2026-06")).items).toHaveLength(0);
    expect((await t.del(`/loans/${l.id}`)).status).toBe(409);
  });

  it("a loan without paid installments can be deleted with its lines", async () => {
    const t = await setup();
    const l = (await t.post("/loans", loan())).body.data;
    await t.month("2026-01");
    expect((await t.del(`/loans/${l.id}`)).status).toBe(204);
    expect(await prisma.monthItem.count()).toBe(0);
  });

  it("the month summary splits bills by origin", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.post(`/cards/${c.id}/purchases`, purchase());
    await t.post("/loans", loan());
    await t.post("/recurring", { kind: "EXPENSE", name: "Internet", amountCents: 11_000, startMonth: "2026-01", icon: "wifi", color: "#4fa3a3" });
    await t.post("/months/2026-01/items", { kind: "EXPENSE", name: "Presente", amountCents: 5_000, icon: "gift", color: "#d16fa8" });

    const { summary } = await t.month("2026-01");
    expect(summary.expenses.bySource).toEqual({ recurring: 11_000, cards: 100_000, loans: 100_000, oneOff: 5_000 });
    expect(summary.expenses.plannedCents).toBe(216_000);
  });
});

describe("money between accounts", () => {
  async function twoAccounts(t) {
    const main = (await t.post("/accounts", sampleAccount({ name: "Nubank", initialBalanceCents: 300_000, initialBalanceDate: "2026-01-01" }))).body.data;
    const reserve = (await t.post("/accounts", sampleAccount({ name: "Reserva", type: "EMERGENCY_RESERVE", initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }))).body.data;
    return { main, reserve };
  }
  const totals = async (t) => (await t.get("/accounts")).body.meta;

  it("a transfer moves the balance but not the net worth; removing it undoes both legs", async () => {
    const t = await setup();
    const { main, reserve } = await twoAccounts(t);
    const res = await t.post("/accounts/transfer", { fromAccountId: main.id, toAccountId: reserve.id, amountCents: 50_000, date: "2026-01-05" });
    expect(res.status).toBe(201);
    expect(res.body.data.from.currentBalanceCents).toBe(250_000);
    expect(res.body.data.to.currentBalanceCents).toBe(50_000);
    expect(await totals(t)).toMatchObject({ totalBalanceCents: 250_000, reserveCents: 50_000, netWorthCents: 300_000 });

    const entries = (await t.get(`/accounts/${main.id}/entries`)).body.data;
    expect(entries[0]).toMatchObject({ kind: "TRANSFER", amountCents: -50_000, counterpart: { name: "Reserva" }, canRemove: true });

    expect((await t.del(`/account-entries/${entries[0].id}`)).status).toBe(204);
    expect(await prisma.accountEntry.count()).toBe(0);
  });

  it("rejects transfers to the same account and dates before the reference balance", async () => {
    const t = await setup();
    const { main, reserve } = await twoAccounts(t);
    expect((await t.post("/accounts/transfer", { fromAccountId: main.id, toAccountId: main.id, amountCents: 100 })).status).toBe(422);
    const early = await t.post("/accounts/transfer", { fromAccountId: main.id, toAccountId: reserve.id, amountCents: 100, date: "2025-12-31" });
    expect(early.status).toBe(422);
    expect(early.body.fields.date).toBeDefined();
  });

  it("adjusting the balance records the difference and is audited", async () => {
    const t = await setup();
    const { main } = await twoAccounts(t);
    const res = await t.post(`/accounts/${main.id}/adjust`, { balanceCents: 287_550, date: "2026-02-01" });
    expect(res.body.data.currentBalanceCents).toBe(287_550);
    const [entry] = (await t.get(`/accounts/${main.id}/entries`)).body.data;
    expect(entry).toMatchObject({ kind: "ADJUSTMENT", amountCents: -12_450 });
    expect(await prisma.auditLog.count({ where: { action: "account.balance_adjusted" } })).toBe(1);
    expect((await t.post(`/accounts/${main.id}/adjust`, { balanceCents: 287_550, date: "2026-02-01" })).status).toBe(422);
  });

  it("an adjustment can be removed from the account history (balance goes back)", async () => {
    const t = await setup();
    const { main } = await twoAccounts(t);
    const before = (await t.get("/accounts")).body.data.find((a) => a.id === main.id).currentBalanceCents;
    await t.post(`/accounts/${main.id}/adjust`, { balanceCents: before + 5_000 });
    const [entry] = (await t.get(`/accounts/${main.id}/entries`)).body.data;
    expect(entry.kind).toBe("ADJUSTMENT");
    expect((await t.del(`/account-entries/${entry.id}`)).status).toBe(204);
    expect((await t.get("/accounts")).body.data.find((a) => a.id === main.id).currentBalanceCents).toBe(before);
  });

  it("month payments cannot be removed from the account history", async () => {
    const t = await setup();
    const { main } = await twoAccounts(t);
    const item = (await t.post("/months/2026-01/items", { kind: "EXPENSE", name: "Mercado", amountCents: 1_000, icon: "shopping-cart", color: "#d4a03f", paid: true, paidAt: "2026-01-10" })).body.data;
    const [entry] = (await t.get(`/accounts/${main.id}/entries`)).body.data;
    expect(entry.monthItemId).toBe(item.id);
    expect((await t.del(`/account-entries/${entry.id}`)).status).toBe(409);
  });

  it("benefit credits are typed by hand, add up in the month and stay outside net worth", async () => {
    const t = await setup();
    const caju = (await t.post("/accounts", sampleAccount({ name: "Caju", type: "BENEFIT", initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }))).body.data;
    const res = await t.post(`/accounts/${caju.id}/benefit-credit`, { amountCents: 36_000 });
    expect(res.status).toBe(200);
    expect(res.body.data.currentBalanceCents).toBe(36_000);
    // a second credit in the same month is allowed (e.g. a correction)
    expect((await t.post(`/accounts/${caju.id}/benefit-credit`, { amountCents: 2_000, description: "Ajuste Caju" })).status).toBe(200);
    expect(await totals(t)).toMatchObject({ benefitCents: 38_000, netWorthCents: 0 });

    const listed = (await t.get("/accounts")).body.data.find((a) => a.id === caju.id);
    expect(listed.benefit).toMatchObject({ creditedCents: 38_000 });
    const entries = (await t.get(`/accounts/${caju.id}/entries`)).body.data;
    expect(entries.map((e) => e.kind)).toEqual(["BENEFIT_CREDIT", "BENEFIT_CREDIT"]);
    expect(entries.some((e) => e.description.startsWith("Caju · "))).toBe(true);
    expect((await t.post(`/accounts/${caju.id}/benefit-credit`, {})).status).toBe(422);
  });

  it("only one benefit account per user", async () => {
    const t = await setup();
    expect((await t.post("/accounts", sampleAccount({ name: "Caju", type: "BENEFIT", initialBalanceCents: 0 }))).status).toBe(201);
    expect((await t.post("/accounts", sampleAccount({ name: "VR", type: "BENEFIT", initialBalanceCents: 0 }))).status).toBe(409);
    const other = (await t.post("/accounts", sampleAccount({ name: "Itaú" }))).body.data;
    expect((await t.patch(`/accounts/${other.id}`, { type: "BENEFIT" })).status).toBe(409);
  });

  it("a benefit account works like a normal account for income and spending", async () => {
    const t = await setup();
    const caju = (await t.post("/accounts", sampleAccount({ name: "Caju", type: "BENEFIT", initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }))).body.data;
    await t.post("/months/2026-01/items", { kind: "EXTRA_INCOME", name: "Caju", amountCents: 38_000, icon: "cooking-pot", color: "#e0843c", paid: true, paidAt: "2026-01-05", accountId: caju.id });
    await t.post("/months/2026-01/items", { kind: "EXPENSE", name: "Mercado", amountCents: 12_000, icon: "shopping-cart", color: "#e0843c", paid: true, paidAt: "2026-01-10", accountId: caju.id });
    expect((await t.get("/accounts")).body.data.find((a) => a.id === caju.id).currentBalanceCents).toBe(26_000);
    const jan = (await t.get("/months/2026-01")).body.data.summary;
    expect(jan.extras.receivedCents).toBe(38_000);
    expect(jan.expenses.paidCents).toBe(12_000);
  });

  it("only benefit accounts accept benefit credits", async () => {
    const t = await setup();
    const { main } = await twoAccounts(t);
    expect((await t.post(`/accounts/${main.id}/benefit-credit`, { amountCents: 1_000 })).status).toBe(422);
  });
});
