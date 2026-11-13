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
  const flat = (list) => list.flatMap((c) => [c, ...(c.children ?? [])]);
  t.cat = async (kind, name) => flat((await t.get(`/categories?kind=${kind}`)).body.data).find((c) => c.name === name);
  return t;
}

describe("categories on lines, fixed bills and card purchases", () => {
  it("a one-off expense takes an expense category; an income category is refused", async () => {
    const t = await setup();
    const delivery = await t.cat("EXPENSE", "Lanches e delivery");
    const salary = await t.cat("INCOME", "Salário");
    const ok = await t.post("/months/2026-11/items", { kind: "EXPENSE", name: "iFood", amountCents: 3500, icon: "utensils", color: "#e0843c", categoryId: delivery.id });
    expect(ok.status).toBe(201);
    expect(ok.body.data.categoryId).toBe(delivery.id);

    const wrong = await t.post("/months/2026-11/items", { kind: "EXPENSE", name: "iFood", amountCents: 3500, icon: "utensils", color: "#e0843c", categoryId: salary.id });
    expect(wrong.status).toBe(422);
    expect(wrong.body.fields.categoryId).toMatch(/saída/);

    const app = await t.cat("EXPENSE", "Uber e 99");
    const moved = await t.patch(`/month-items/${ok.body.data.id}`, { categoryId: app.id });
    expect(moved.body.data.categoryId).toBe(app.id);
    expect((await t.patch(`/month-items/${ok.body.data.id}`, { categoryId: null })).body.data.categoryId).toBeNull();
  });

  it("fixed bills pass their category to every month; changing the line's category keeps it following the rule", async () => {
    const t = await setup();
    const house = await t.cat("EXPENSE", "Contas da casa");
    const rule = (await t.post("/recurring", { kind: "EXPENSE", name: "Internet", amountCents: 10_000, dayOfMonth: 10, startMonth: "2026-11", icon: "wifi", color: "#d4a03f", categoryId: house.id }))
      .body.data;
    expect(rule.categoryId).toBe(house.id);
    const line = (await t.month("2026-12")).items.find((i) => i.recurringItemId === rule.id);
    expect(line.categoryId).toBe(house.id);
    const other = await t.cat("EXPENSE", "Outros");
    const edited = (await t.patch(`/month-items/${line.id}`, { categoryId: other.id })).body.data;
    expect(edited).toMatchObject({ categoryId: other.id, isOverridden: false });
  });

  it("card installments and subscriptions carry their category inside the invoice", async () => {
    const t = await setup();
    const shopping = await t.cat("EXPENSE", "Compras");
    const subs = await t.cat("EXPENSE", "Assinaturas");
    const card = (await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-11" })).body.data;
    const p = await t.post(`/cards/${card.id}/purchases`, { description: "Tênis", totalCents: 30_000, installmentCount: 3, purchaseDate: "2026-11-01", icon: "shirt", color: "#d16570", categoryId: shopping.id });
    expect(p.body.data.categoryId).toBe(shopping.id);
    await t.post("/recurring", { kind: "EXPENSE", name: "Spotify", amountCents: 2190, startMonth: "2026-11", icon: "music", color: "#d16fa8", cardId: card.id, categoryId: subs.id });
    const invoice = (await t.month("2026-11")).items.find((i) => i.cardId === card.id);
    expect(invoice.invoice.installments[0].categoryId).toBe(shopping.id);
    expect(invoice.invoice.subscriptions[0].categoryId).toBe(subs.id);
  });

  it("debt payments and loan installments go to “Dívidas e empréstimos”", async () => {
    const t = await setup();
    const debts = await t.cat("EXPENSE", "Dívidas e empréstimos");
    const account = (await t.post("/accounts", sampleAccount())).body.data;
    const debt = (await t.post("/debts", { person: "Pai", amountCents: 10_000 })).body.data;
    await t.post(`/debts/${debt.id}/payments`, { amountCents: 5000, date: "2026-11-10", accountId: account.id });
    const loan = (await t.post("/loans", { name: "Empréstimo", icon: "hand-coins", color: "#5b8fd1", installmentCents: 30_000, installmentCount: 3, firstMonth: "2026-11" })).body.data;
    const nov = await t.month("2026-11");
    expect(nov.items.find((i) => i.name === "Pago a Pai").categoryId).toBe(debts.id);
    expect(nov.items.find((i) => i.loanId === loan.id).categoryId).toBe(debts.id);
  });

  it("a category in use can't be deleted (archive instead)", async () => {
    const t = await setup();
    const delivery = await t.cat("EXPENSE", "Lanches e delivery");
    await t.post("/months/2026-11/items", { kind: "EXPENSE", name: "Pastel", amountCents: 1600, icon: "utensils", color: "#e0843c", categoryId: delivery.id });
    expect((await t.del(`/categories/${delivery.id}`)).status).toBe(409);
  });
});
