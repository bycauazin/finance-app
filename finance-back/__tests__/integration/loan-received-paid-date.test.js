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
  return t;
}

const loan = (overrides = {}) => ({
  name: "Empréstimo Nubank",
  icon: "hand-coins",
  color: "#578cff",
  principalCents: 200_000,
  installmentCents: 28_874,
  installmentCount: 8,
  firstMonth: "2026-02",
  dueDay: 9,
  ...overrides,
});

describe("money received from a loan", () => {
  it("registering a loan with the money received puts it in the account and in that month, outside the result", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 10_000, initialBalanceDate: "2026-01-01" }))).body.data;
    const res = await t.post("/loans", loan({ received: { accountId: acc.id, date: "2026-01-13" } }));
    expect(res.status).toBe(201);
    expect(await t.balance(acc.id)).toBe(210_000);

    const jan = await t.month("2026-01");
    const line = jan.items.find((i) => i.kind === "LOAN_RECEIVED");
    expect(line).toMatchObject({ name: "Empréstimo Nubank", amountCents: 200_000, status: "PAID", paidAt: "2026-01-13", source: "ONE_OFF" });
    expect(jan.summary.loansReceived.receivedCents).toBe(200_000);
    expect(jan.summary.extras.receivedCents).toBe(0);
    expect(jan.summary.resultCents).toBe(0);
    // installments still start in February
    expect((await t.month("2026-02")).items.find((i) => i.source === "LOAN").amountCents).toBe(28_874);
  });

  it("the money received needs the amount; without it nothing is created", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const res = await t.post("/loans", loan({ principalCents: null, received: { date: "2026-01-13" } }));
    expect(res.status).toBe(422);
    expect(await prisma.loan.count()).toBe(0);
  });

  it("an FGTS advance can be recorded as a loan received from the Entrada form (one-off line)", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }))).body.data;
    const res = await t.post("/months/2026-01/items", {
      kind: "LOAN_RECEIVED",
      name: "Antecipação FGTS",
      amountCents: 150_000,
      dueDate: "2026-01-12",
      icon: "banknote",
      color: "#3fae74",
      paid: true,
      paidAt: "2026-01-12",
      accountId: acc.id,
    });
    expect(res.status).toBe(201);
    expect(await t.balance(acc.id)).toBe(150_000);
    expect((await t.month("2026-01")).summary).toMatchObject({ loansReceived: { receivedCents: 150_000 }, extras: { receivedCents: 0 } });
  });
});

describe("changing the date something was paid or received", () => {
  it("moves the date of the line and of the account movement", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }))).body.data;
    await t.post("/recurring", { kind: "SALARY", name: "Salário", amountCents: 195_000, dayOfMonth: 7, startMonth: "2026-01", icon: "briefcase", color: "#3fae74" });
    const salary = (await t.month("2026-01")).items.find((i) => i.kind === "SALARY");
    await t.post(`/month-items/${salary.id}/pay`, { paidAt: "2026-01-13" });

    const res = await t.patch(`/month-items/${salary.id}`, { paidAt: "2026-01-07" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ paidAt: "2026-01-07", isOverridden: false });
    const [entry] = (await t.get(`/accounts/${acc.id}/entries`)).body.data;
    expect(entry).toMatchObject({ date: "2026-01-07", amountCents: 195_000 });
  });

  it("a date before the account's starting balance stops counting it (the balance already had it)", async () => {
    const t = await setup();
    const acc = (await t.post("/accounts", sampleAccount({ initialBalanceCents: 34_271, initialBalanceDate: "2026-01-11" }))).body.data;
    await t.post("/recurring", { kind: "SALARY", name: "Salário", amountCents: 195_000, dayOfMonth: 7, startMonth: "2026-01", icon: "briefcase", color: "#3fae74" });
    const salary = (await t.month("2026-01")).items.find((i) => i.kind === "SALARY");
    await t.post(`/month-items/${salary.id}/pay`, { paidAt: "2026-01-13" });
    expect(await t.balance(acc.id)).toBe(34_271 + 195_000);
    await t.patch(`/month-items/${salary.id}`, { paidAt: "2026-01-07" });
    expect(await t.balance(acc.id)).toBe(34_271);
  });

  it("only paid lines, and never in the future", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const item = (await t.post("/months/2026-01/items", { kind: "EXPENSE", name: "Conserto", amountCents: 5_000, icon: "wrench", color: "#8a93a6" })).body.data;
    expect((await t.patch(`/month-items/${item.id}`, { paidAt: "2026-01-05" })).status).toBe(409);
    await t.post(`/month-items/${item.id}/pay`, { paidAt: "2026-01-05" });
    expect((await t.patch(`/month-items/${item.id}`, { paidAt: "2999-01-01" })).status).toBe(422);
  });
});
