import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("financial accounts", () => {
  it("creates accounts and derives the total from active accounts only", async () => {
    const { agent } = await createLoggedInUser();
    await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount({ initialBalanceCents: 100_000 }));
    const savings = await agent
      .post("/api/v1/accounts")
      .set("Origin", ORIGIN)
      .send(sampleAccount({ name: "Poupança", type: "SAVINGS", initialBalanceCents: 50_050 }));
    await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount({ name: "Carteira", type: "CASH", initialBalanceCents: -2_000 }));

    let list = await agent.get("/api/v1/accounts");
    expect(list.body.data).toHaveLength(3);
    expect(list.body.meta.totalBalanceCents).toBe(148_050);

    await agent.patch(`/api/v1/accounts/${savings.body.data.id}`).set("Origin", ORIGIN).send({ isActive: false });
    list = await agent.get("/api/v1/accounts");
    expect(list.body.data).toHaveLength(2);
    expect(list.body.meta.totalBalanceCents).toBe(98_000);

    const all = await agent.get("/api/v1/accounts?includeInactive=true");
    expect(all.body.data).toHaveLength(3);
  });

  it("rejects float amounts and invalid dates with field errors", async () => {
    const { agent } = await createLoggedInUser();
    const res = await agent
      .post("/api/v1/accounts")
      .set("Origin", ORIGIN)
      .send(sampleAccount({ initialBalanceCents: 10.5, initialBalanceDate: "2025-02-30" }));
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty("initialBalanceCents");
    expect(res.body.fields).toHaveProperty("initialBalanceDate");
  });

  it("refuses duplicate names for the same user", async () => {
    const { agent } = await createLoggedInUser();
    await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount());
    const dup = await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount());
    expect(dup.status).toBe(409);
    expect(dup.body.fields).toHaveProperty("name");
  });

  it("audits changes to the initial balance instead of silently rewriting it", async () => {
    const { agent } = await createLoggedInUser();
    const created = await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount());
    const id = created.body.data.id;

    await agent.patch(`/api/v1/accounts/${id}`).set("Origin", ORIGIN).send({ name: "Corrente principal" });
    expect(await prisma.auditLog.count({ where: { entityId: id } })).toBe(0);

    await agent.patch(`/api/v1/accounts/${id}`).set("Origin", ORIGIN).send({ initialBalanceCents: 175_000 });
    const logs = await prisma.auditLog.findMany({ where: { entityId: id } });
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe("account.initial_balance_changed");
    expect(logs[0].metadata).toMatchObject({
      before: { initialBalanceCents: 150_000 },
      after: { initialBalanceCents: 175_000 },
    });
  });

  it("deletes an account without movements", async () => {
    const { agent } = await createLoggedInUser();
    const created = await agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount());
    const del = await agent.delete(`/api/v1/accounts/${created.body.data.id}`).set("Origin", ORIGIN);
    expect(del.status).toBe(204);
    expect((await agent.get("/api/v1/accounts")).body.data).toHaveLength(0);
  });
});

describe("categories", () => {
  it("seeds the default income and expense categories for new users", async () => {
    const { agent } = await createLoggedInUser();
    const income = await agent.get("/api/v1/categories?kind=INCOME");
    const expense = await agent.get("/api/v1/categories?kind=EXPENSE");
    expect(income.body.data.map((c) => c.name)).toContain("Salário");
    expect(income.body.data.map((c) => c.name)).toContain("Freelancer");
    expect(expense.body.data.map((c) => c.name)).toEqual(
      expect.arrayContaining(["Alimentação", "Transporte", "Moradia", "Lazer", "Assinaturas", "Dívidas e empréstimos", "Outros"]),
    );
    const food = expense.body.data.find((c) => c.name === "Alimentação");
    expect(food.children.map((c) => c.name)).toEqual(["Mercado", "Lanches e delivery"]);
    expect(expense.body.data.find((c) => c.name === "Transporte").children.map((c) => c.name)).toContain("Uber e 99");
    expect(income.body.data.map((c) => c.name)).toContain("Outros");
  });

  it("supports one level of subcategories with the same kind", async () => {
    const { agent } = await createLoggedInUser();
    const expense = await agent.get("/api/v1/categories?kind=EXPENSE");
    const income = await agent.get("/api/v1/categories?kind=INCOME");
    const moradia = expense.body.data.find((c) => c.name === "Moradia");

    const sub = await agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "EXPENSE", name: "Aluguel", color: "#c77d4f", icon: "key", parentId: moradia.id });
    expect(sub.status).toBe(201);

    const nested = await agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "EXPENSE", name: "Neto", color: "#c77d4f", icon: "key", parentId: sub.body.data.id });
    expect(nested.status).toBe(422);

    const wrongKind = await agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "INCOME", name: "Errada", color: "#c77d4f", icon: "key", parentId: moradia.id });
    expect(wrongKind.status).toBe(422);

    const dup = await agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "EXPENSE", name: "aluguel", color: "#c77d4f", icon: "key", parentId: moradia.id });
    expect(dup.status).toBe(409);

    const tree = await agent.get("/api/v1/categories?kind=EXPENSE");
    expect(tree.body.data.find((c) => c.id === moradia.id).children.map((c) => c.name)).toContain("Aluguel");
    expect(income.body.data.length).toBeGreaterThan(0);
  });

  it("archiving a category archives its subcategories; parents with children cannot be deleted", async () => {
    const { agent } = await createLoggedInUser();
    const expense = await agent.get("/api/v1/categories?kind=EXPENSE");
    const lazer = expense.body.data.find((c) => c.name === "Lazer");
    await agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "EXPENSE", name: "Cinema", color: "#d16fa8", icon: "film", parentId: lazer.id });

    const del = await agent.delete(`/api/v1/categories/${lazer.id}`).set("Origin", ORIGIN);
    expect(del.status).toBe(409);

    await agent.patch(`/api/v1/categories/${lazer.id}`).set("Origin", ORIGIN).send({ isArchived: true });
    const visible = await agent.get("/api/v1/categories?kind=EXPENSE");
    expect(visible.body.data.find((c) => c.id === lazer.id)).toBeUndefined();

    const all = await agent.get("/api/v1/categories?kind=EXPENSE&includeArchived=true");
    const archived = all.body.data.find((c) => c.id === lazer.id);
    expect(archived.isArchived).toBe(true);
    expect(archived.children.every((c) => c.isArchived)).toBe(true);
  });
});
