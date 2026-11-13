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
  t.balance = async (id) => (await t.get("/accounts")).body.data.find((a) => a.id === id).currentBalanceCents;
  t.debts = async () => (await t.get("/debts")).body;
  return t;
}

describe("debts to people", () => {
  it("registers what is owed, with what was paid before and an optional deadline", async () => {
    const t = await setup();
    const res = await t.post("/debts", { person: "João", description: "Splitwise · viagem", amountCents: 80_000, paidOutsideCents: 30_000 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ person: "João", remainingCents: 50_000, dueDate: null, isOverdue: false, isSettled: false });

    await t.post("/debts", { person: "Pai", amountCents: 100_000, dueDate: "2020-01-10" });
    const { data, meta } = await t.debts();
    expect(data.find((d) => d.person === "Pai")).toMatchObject({ isOverdue: true });
    expect(meta.totals).toMatchObject({ owedCents: 150_000, openCount: 2, people: 2 });

    expect((await t.post("/debts", { person: "Irmã", amountCents: 1_000, paidOutsideCents: 1_001 })).status).toBe(422);
    // already fully paid before the app: kept as history, settled
    expect((await t.post("/debts", { person: "Irmã", amountCents: 1_000, paidOutsideCents: 1_000 })).body.data).toMatchObject({ isSettled: true, remainingCents: 0 });
  });

  it("paying leaves the account as an expense of that month and lowers the debt", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }))).body.data;
    const debt = (await t.post("/debts", { person: "Pai", amountCents: 60_000 })).body.data;

    const paid = await t.post(`/debts/${debt.id}/payments`, { amountCents: 20_000, date: "2026-01-15" });
    expect(paid.status).toBe(201);
    expect(paid.body.data).toMatchObject({ paidInAppCents: 20_000, remainingCents: 40_000 });
    expect(await t.balance(acc.id)).toBe(80_000);

    const jan = await t.month("2026-01");
    const line = jan.items.find((i) => i.name === "Pago a Pai");
    expect(line).toMatchObject({ kind: "EXPENSE", source: "ONE_OFF", status: "PAID", amountCents: 20_000, paidAt: "2026-01-15" });

    // more than what is left is refused
    expect((await t.post(`/debts/${debt.id}/payments`, { amountCents: 50_000, date: "2026-01-16" })).status).toBe(422);
    // pays the rest → settled
    const rest = await t.post(`/debts/${debt.id}/payments`, { amountCents: 40_000, date: "2026-01-20" });
    expect(rest.body.data).toMatchObject({ remainingCents: 0, isSettled: true });
    expect((await t.debts()).meta.totals.owedCents).toBe(0);
  });

  it("undoing a payment (or its month line) gives the money back and reopens the debt", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }))).body.data;
    const debt = (await t.post("/debts", { person: "Irmã", amountCents: 30_000 })).body.data;
    const p1 = (await t.post(`/debts/${debt.id}/payments`, { amountCents: 10_000, date: "2026-01-05" })).body.data.payments[0];

    expect((await t.del(`/debt-payments/${p1.id}`)).status).toBe(204);
    expect(await t.balance(acc.id)).toBe(100_000);
    expect((await t.debts()).data[0].remainingCents).toBe(30_000);

    // undoing the payment from the month sheet also counts
    const p2 = (await t.post(`/debts/${debt.id}/payments`, { amountCents: 10_000, date: "2026-01-06" })).body.data.payments[0];
    await t.post(`/month-items/${p2.monthItemId}/unpay`);
    expect((await t.debts()).data[0].remainingCents).toBe(30_000);
    // deleting the month line removes the payment
    await t.del(`/month-items/${p2.monthItemId}`);
    expect((await t.debts()).data[0].payments).toEqual([]);
  });

  it("a debt with payments can't be deleted; other users' debts are 404", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceDate: "2026-01-01" }));
    const debt = (await t.post("/debts", { person: "Pai", amountCents: 30_000 })).body.data;
    await t.post(`/debts/${debt.id}/payments`, { amountCents: 10_000, date: "2026-01-05" });
    expect((await t.del(`/debts/${debt.id}`)).status).toBe(409);

    const other = await setup();
    expect((await other.patch(`/debts/${debt.id}`, { person: "X" })).status).toBe(404);
    expect((await other.post(`/debts/${debt.id}/payments`, { amountCents: 1_000 })).status).toBe(404);

    const empty = (await t.post("/debts", { person: "Amigo", amountCents: 5_000 })).body.data;
    expect((await t.patch(`/debts/${empty.id}`, { dueDate: "2026-02-01", amountCents: 6_000 })).body.data).toMatchObject({ dueDate: "2026-02-01", remainingCents: 6_000 });
    expect((await t.del(`/debts/${empty.id}`)).status).toBe(204);
  });
});
