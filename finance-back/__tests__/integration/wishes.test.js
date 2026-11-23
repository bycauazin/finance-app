import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const wish = { name: "Armário com espelho", priority: "HIGH", estimatedCents: 35_000 };
const expense = {
  name: wish.name, kind: "EXPENSE", amountCents: 31_000, dueDate: "2026-11-15",
  paidAt: "2026-11-15", paid: true, icon: "receipt", color: "#578cff",
};

async function setup() {
  const { agent } = await createLoggedInUser();
  return {
    get: (path) => agent.get(`/api/v1${path}`),
    send: (method, path, body) => agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body),
  };
}

describe("wish list", () => {
  it("sorts by priority, totals only planned items and lets owners mark and reopen without spending", async () => {
    const owner = await setup();
    const other = await setup();
    await owner.send("post", "/wishes", { ...wish, name: "Saco de pancadas", priority: "LOW", estimatedCents: null });
    const { body: { data: item } } = await owner.send("post", "/wishes", wish).expect(201);
    const { body } = await owner.get("/wishes").expect(200);
    expect(body.data.map((row) => row.priority)).toEqual(["HIGH", "LOW"]);
    expect(body.meta.totals).toMatchObject({ pendingCount: 2, estimatedCount: 1, estimatedCents: 35_000 });
    expect((await other.get("/wishes")).body.data).toEqual([]);
    await other.send("patch", `/wishes/${item.id}`, { name: "Outro" }).expect(404);
    await other.send("post", "/months/2026-11/items", { ...expense, wishId: item.id }).expect(404);
    await owner.send("patch", `/wishes/${item.id}/purchased`, { purchased: true }).expect(200);
    expect((await owner.get("/wishes")).body.meta.totals).toMatchObject({ pendingCount: 1, estimatedCount: 0, estimatedCents: 0 });
    expect(await prisma.monthItem.count()).toBe(0);
    await owner.send("patch", `/wishes/${item.id}/purchased`, { purchased: false }).expect(200);
    await owner.send("delete", `/wishes/${item.id}`).expect(204);
  });

  it("registers one paid expense, rolls back retries and lets history undo the purchase together", async () => {
    const owner = await setup();
    const { body: { data: item } } = await owner.send("post", "/wishes", wish).expect(201);
    const { body: { data: account } } = await owner.send("post", "/accounts", sampleAccount()).expect(201);
    const postExpense = () => owner.send("post", "/months/2026-11/items", { ...expense, accountId: account.id, wishId: item.id });
    const responses = await Promise.all([postExpense(), postExpense()]);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    expect((await owner.get("/accounts")).body.data.find((row) => row.id === account.id).currentBalanceCents).toBe(119_000);
    expect((await owner.get("/wishes")).body.data[0]).toMatchObject({
      purchasedOn: "2026-11-15", actualCents: 31_000, estimatedCents: 35_000, paymentMethod: "DEBIT",
    });
    const action = responses.find((res) => res.status === 201).headers["x-history-action"];
    await owner.send("post", `/history/${action}/undo`).expect(200);
    expect((await owner.get("/wishes")).body.data[0]).toMatchObject({ purchasedOn: null, actualCents: null });
    expect((await owner.get("/accounts")).body.data.find((row) => row.id === account.id).currentBalanceCents).toBe(150_000);
  });

  it("uses the owner's wish categories and retains archived assignments", async () => {
    const owner = await setup();
    const other = await setup();
    const { body: { data: category } } = await owner.send("post", "/categories", {
      kind: "WISH", name: "Reforma", icon: "house", color: "#578cff",
    }).expect(201);
    const expenseCategory = (await owner.get("/categories?kind=EXPENSE").expect(200)).body.data[0];
    await owner.send("post", "/wishes", { ...wish, categoryId: expenseCategory.id }).expect(422);
    await other.send("post", "/wishes", { ...wish, categoryId: category.id }).expect(422);
    const { body: { data: item } } = await owner.send("post", "/wishes", { ...wish, categoryId: category.id }).expect(201);
    await owner.send("delete", `/categories/${category.id}`).expect(409);
    await owner.send("patch", `/categories/${category.id}`, { isArchived: true }).expect(200);
    await owner.send("post", "/wishes", { ...wish, categoryId: category.id }).expect(422);
    const edited = await owner.send("patch", `/wishes/${item.id}`, { name: "Armário revisado", categoryId: category.id }).expect(200);
    expect(edited.body.data.categoryId).toBe(category.id);
  });

  it("marks what fits in the month's leftover by priority and compares paid with estimated", async () => {
    const owner = await setup();
    // sampleAccount: R$ 1.500,00 available, nothing to pay → leftover R$ 1.500,00.
    const { body: { data: account } } = await owner.send("post", "/accounts", sampleAccount()).expect(201);
    const add = async (o) => (await owner.send("post", "/wishes", { ...wish, ...o }).expect(201)).body.data;
    await add({ name: "PS5", priority: "HIGH", estimatedCents: 400_000 });
    await add({ name: "Bica", priority: "HIGH", estimatedCents: 13_000 });
    await add({ name: "Alexa", priority: "LOW", estimatedCents: 35_000 });
    const sem = await add({ name: "Saco", priority: "MEDIUM", estimatedCents: null });

    const { body } = await owner.get("/wishes").expect(200);
    const byName = Object.fromEntries(body.data.map((row) => [row.name, row]));
    expect(body.meta.totals).toMatchObject({ leftCents: 150_000, fitCount: 2, boughtDifferenceCents: null });
    expect([byName.PS5.fitsInLeftover, byName.Bica.fitsInLeftover, byName.Alexa.fitsInLeftover, byName.Saco.fitsInLeftover]).toEqual([false, true, true, null]);
    expect(byName.Bica.addedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sem.differenceCents).toBeNull();

    await owner.send("post", "/months/2026-11/items", { ...expense, name: "Bica", amountCents: 11_000, accountId: account.id, wishId: byName.Bica.id }).expect(201);
    const after = (await owner.get("/wishes")).body;
    expect(after.data.find((row) => row.name === "Bica").differenceCents).toBe(-2_000);
    expect(after.meta.totals.boughtDifferenceCents).toBe(-2_000);
  });

  it("records a card purchase for an item already marked as bought", async () => {
    const owner = await setup();
    const { body: { data: item } } = await owner.send("post", "/wishes", { ...wish, name: "PS5" }).expect(201);
    const { body: { data: card } } = await owner.send("post", "/cards", {
      name: "Cartão", icon: "credit-card", color: "#578cff", closingDay: 3, dueDay: 10, startMonth: "2026-11",
    }).expect(201);
    await owner.send("patch", `/wishes/${item.id}/purchased`, { purchased: true }).expect(200);
    const body = { description: "PS5", totalCents: 300_000, installmentCount: 3, purchaseDate: "2026-11-02", icon: "receipt", color: "#578cff", wishId: item.id };
    const purchase = await owner.send("post", `/cards/${card.id}/purchases`, body).expect(201);
    expect(purchase.body.data).toMatchObject({ installmentCount: 3, firstMonth: "2026-11" });
    expect((await owner.get("/wishes")).body.data[0]).toMatchObject({ purchasedOn: "2026-11-02", actualCents: 300_000, paymentMethod: "CREDIT" });
    await owner.send("post", `/cards/${card.id}/purchases`, body).expect(409);
    expect(await prisma.cardPurchase.count()).toBe(1);
  });
});
