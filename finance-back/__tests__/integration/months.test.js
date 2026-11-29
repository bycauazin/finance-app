import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { addMonthsToYearMonth, currentYearMonth } from "../../src/utils/dateUtils.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const bill = (overrides = {}) => ({
  kind: "EXPENSE",
  name: "Internet",
  amountCents: 11_000,
  dayOfMonth: 10,
  startMonth: "2026-01",
  icon: "wifi",
  color: "#4fa3a3",
  ...overrides,
});

const salary = (overrides = {}) => bill({ kind: "SALARY", name: "Salário", amountCents: 193_100, dayOfMonth: 5, icon: "briefcase", ...overrides });

async function setup() {
  const ctx = await createLoggedInUser();
  const post = (path, body) => ctx.agent.post(`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const patch = (path, body) => ctx.agent.patch(`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const get = (path) => ctx.agent.get(`/api/v1${path}`);
  const del = (path) => ctx.agent.delete(`/api/v1${path}`).set("Origin", ORIGIN);
  const month = async (ym) => (await get(`/months/${ym}`)).body.data;
  const balance = async () => (await get("/accounts")).body.meta.totalBalanceCents;
  return { ...ctx, post, patch, get, del, month, balance };
}

describe("fixed bills appear every month (materialization)", () => {
  it("shows the bill in every month of its period, with the due day clamped", async () => {
    const t = await setup();
    await t.post("/recurring", bill({ dayOfMonth: 31 }));

    const feb = await t.month("2026-02");
    expect(feb.items).toHaveLength(1);
    expect(feb.items[0]).toMatchObject({ name: "Internet", amountCents: 11_000, dueDate: "2026-02-28", status: "PENDING" });

    const before = await t.month("2025-12");
    expect(before.items).toHaveLength(0);
  });

  it("required #8: opening a month many times (even concurrently) never duplicates bills", async () => {
    const t = await setup();
    await t.post("/recurring", bill());
    await Promise.all([t.month("2026-03"), t.month("2026-03"), t.month("2026-03")]);
    await t.month("2026-03");
    expect(await prisma.monthItem.count()).toBe(1);
  });

  it("required #9: ending a fixed bill stops it from that month on, keeping paid history", async () => {
    const t = await setup();
    const { body } = await t.post("/recurring", bill());
    const id = body.data.id;

    const march = await t.month("2026-03");
    await t.post(`/month-items/${march.items[0].id}/pay`, {});
    await t.month("2026-05"); // materialize a future month too

    const end = await t.post(`/recurring/${id}/end`, { fromMonth: "2026-04" });
    expect(end.body.data.endMonth).toBe("2026-03");

    expect((await t.month("2026-03")).items).toHaveLength(1);
    expect((await t.month("2026-04")).items).toHaveLength(0);
    expect((await t.month("2026-05")).items).toHaveLength(0);
    expect((await t.month("2027-01")).items).toHaveLength(0);
  });

  it("ending before anything was paid deletes the whole series", async () => {
    const t = await setup();
    const { body } = await t.post("/recurring", bill());
    await t.month("2026-02");
    const res = await t.post(`/recurring/${body.data.id}/end`, { fromMonth: "2026-01" });
    expect(res.body.meta.deleted).toBe(true);
    expect(await prisma.recurringItem.count()).toBe(0);
    expect(await prisma.monthItem.count()).toBe(0);
  });
});

describe("editing", () => {
  it("'only this month' changes one line and the rule keeps the other months", async () => {
    const t = await setup();
    await t.post("/recurring", bill());
    const march = await t.month("2026-03");
    await t.patch(`/month-items/${march.items[0].id}`, { amountCents: 13_500 });

    expect((await t.month("2026-03")).items[0].amountCents).toBe(13_500);
    expect((await t.month("2026-04")).items[0].amountCents).toBe(11_000);
  });

  it("'from this month on' updates future months and keeps past months unchanged", async () => {
    const t = await setup();
    const { body } = await t.post("/recurring", bill());
    // Materialize Jan–Jun; pay February; edit May only.
    for (const ym of ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]) await t.month(ym);
    const feb = await t.month("2026-02");
    await t.post(`/month-items/${feb.items[0].id}/pay`, {});
    const may = await t.month("2026-05");
    await t.patch(`/month-items/${may.items[0].id}`, { amountCents: 9_900 });

    const res = await t.patch(`/recurring/${body.data.id}`, { fromMonth: "2026-04", amountCents: 12_000, dayOfMonth: 15 });
    expect(res.status).toBe(200);
    expect(res.body.data.startMonth).toBe("2026-04");

    expect((await t.month("2026-02")).items[0]).toMatchObject({ amountCents: 11_000, status: "PAID" });
    expect((await t.month("2026-03")).items[0]).toMatchObject({ amountCents: 11_000, dueDate: "2026-03-10" });
    expect((await t.month("2026-04")).items[0]).toMatchObject({ amountCents: 12_000, dueDate: "2026-04-15" });
    expect((await t.month("2026-05")).items[0].amountCents).toBe(9_900); // edited individually: untouched
    expect((await t.month("2026-06")).items[0].amountCents).toBe(12_000);
    expect((await t.month("2026-09")).items[0].amountCents).toBe(12_000); // never opened before

    // Still exactly one line per month.
    expect(await prisma.monthItem.count({ where: { month: new Date("2026-04-01") } })).toBe(1);
    const rules = (await t.get("/recurring?status=all")).body.data;
    expect(rules.map((r) => [r.startMonth, r.endMonth])).toEqual(
      expect.arrayContaining([["2026-01", "2026-03"], ["2026-04", null]]),
    );
  });
});

describe("paying and balances", () => {
  it("required #10: expected salary does not change the balance until it is received", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ name: "Nubank", initialBalanceCents: 50_000, initialBalanceDate: "2026-01-01" }));
    await t.post("/recurring", salary());

    const jan = await t.month("2026-01");
    expect(jan.summary.salary).toEqual({ plannedCents: 193_100, receivedCents: 0 });
    expect(await t.balance()).toBe(50_000);

    await t.post(`/month-items/${jan.items[0].id}/pay`, { paidAt: "2026-01-05" });
    expect(await t.balance()).toBe(243_100);
    expect((await t.month("2026-01")).summary.salary.receivedCents).toBe(193_100);
  });

  it("paying a bill uses the primary account; un-paying restores the balance (audited)", async () => {
    const t = await setup();
    const acc = await t.post("/accounts", sampleAccount({ name: "Nubank", initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }));
    expect(acc.body.data.isPrimary).toBe(true);
    await t.post("/recurring", bill());
    const item = (await t.month("2026-01")).items[0];

    const paid = await t.post(`/month-items/${item.id}/pay`, { paidAt: "2026-01-10" });
    expect(paid.body.data).toMatchObject({ status: "PAID", paidAt: "2026-01-10", accountId: acc.body.data.id });
    expect(await t.balance()).toBe(89_000);

    expect((await t.post(`/month-items/${item.id}/pay`, {})).status).toBe(409); // no double payment

    await t.post(`/month-items/${item.id}/unpay`, {});
    expect(await t.balance()).toBe(100_000);
    expect(await prisma.accountEntry.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "month_item.unpaid" } })).toBe(1);
  });

  it("paying a different amount updates the line and the balance", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }));
    await t.post("/recurring", bill());
    const item = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${item.id}/pay`, { paidAt: "2026-01-10", amountCents: 11_990 });
    expect(await t.balance()).toBe(88_010);

    // Editing the amount of a paid line keeps the ledger in sync.
    await t.patch(`/month-items/${item.id}`, { amountCents: 12_000 });
    expect(await t.balance()).toBe(88_000);
  });

  it("can pay without moving any balance (accountId: null)", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }));
    await t.post("/recurring", bill());
    const item = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${item.id}/pay`, { accountId: null });
    expect(await t.balance()).toBe(100_000);
  });

  it("movements before the initial balance date are already in it", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-02-01" }));
    await t.post("/recurring", bill());
    const jan = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${jan.id}/pay`, { paidAt: "2026-01-10" });
    expect(await t.balance()).toBe(100_000);
  });

  it("accounts with movements cannot be deleted", async () => {
    const t = await setup();
    const acc = await t.post("/accounts", sampleAccount({ initialBalanceDate: "2026-01-01" }));
    await t.post("/recurring", bill());
    const item = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${item.id}/pay`, {});
    expect((await t.del(`/accounts/${acc.body.data.id}`)).status).toBe(409);
  });
});

describe("one-off lines, extras and 'não houve'", () => {
  it("extras are recorded as received and never change the salary result", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 0, initialBalanceDate: "2026-01-01" }));
    await t.post("/recurring", salary());
    await t.post("/recurring", bill());

    const extra = await t.post("/months/2026-01/items", {
      kind: "EXTRA_INCOME", name: "Freela", amountCents: 30_000, icon: "laptop", color: "#578cff", paid: true, paidAt: "2026-01-18",
    });
    expect(extra.status).toBe(201);
    expect(extra.body.data.status).toBe("PAID");

    const jan = await t.month("2026-01");
    expect(jan.summary.resultCents).toBe(193_100 - 11_000);
    expect(jan.summary.extras.receivedCents).toBe(30_000);
    expect(await t.balance()).toBe(30_000);
  });

  it("one-off dates must be inside the month", async () => {
    const t = await setup();
    const res = await t.post("/months/2026-01/items", {
      kind: "EXPENSE", name: "Conserto", amountCents: 5_000, dueDate: "2026-02-03", icon: "wrench", color: "#8a93a6",
    });
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty("dueDate");
  });

  it("'não houve' removes a fixed bill from the month without recreating it", async () => {
    const t = await setup();
    await t.post("/recurring", bill());
    const item = (await t.month("2026-01")).items[0];
    await t.post(`/month-items/${item.id}/skip`, {});
    const jan = await t.month("2026-01");
    expect(jan.items).toHaveLength(1);
    expect(jan.items[0].status).toBe("SKIPPED");
    expect(jan.summary.expenses.plannedCents).toBe(0);

    // Fixed-bill lines cannot be deleted (they would come back).
    expect((await t.del(`/month-items/${item.id}`)).status).toBe(409);
  });

  it("deleting a paid one-off line removes its movement", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 10_000, initialBalanceDate: "2026-01-01" }));
    const res = await t.post("/months/2026-01/items", {
      kind: "EXPENSE", name: "Presente", amountCents: 4_000, icon: "gift", color: "#d16fa8", paid: true, paidAt: "2026-01-20",
    });
    expect(await t.balance()).toBe(6_000);
    await t.del(`/month-items/${res.body.data.id}`);
    expect(await t.balance()).toBe(10_000);
  });
});

describe("current month and reports", () => {
  it("lists bills left open in previous months when viewing the current month", async () => {
    const t = await setup();
    const now = currentYearMonth();
    const last = addMonthsToYearMonth(now, -1);
    await t.post("/recurring", bill({ startMonth: last }));
    await t.month(last);

    const current = await t.month(now);
    expect(current.timing).toBe("current");
    expect(current.carryOver).toHaveLength(1);
    expect(current.carryOver[0]).toMatchObject({ month: last, name: "Internet" });

    expect((await t.month(last)).carryOver).toEqual([]);
  });

  it("summarizes a range of months, including future forecasts", async () => {
    const t = await setup();
    await t.post("/recurring", salary({ startMonth: "2026-01" }));
    await t.post("/recurring", bill({ startMonth: "2026-01", endMonth: "2026-02" }));
    const res = await t.get("/months?from=2026-01&to=2026-03");
    expect(res.body.data.map((m) => [m.month, m.summary.resultCents])).toEqual([
      ["2026-01", 182_100],
      ["2026-02", 182_100],
      ["2026-03", 193_100],
    ]);
    expect((await t.get("/months?from=2026-01&to=2028-12")).status).toBe(422);
  });
});

describe("required #15: isolation", () => {
  it("users cannot see, pay, edit, skip or delete another user's lines and rules", async () => {
    const alice = await setup();
    const bob = await setup();
    const rule = await alice.post("/recurring", bill());
    const item = (await alice.month("2026-01")).items[0];

    expect((await bob.month("2026-01")).items).toEqual([]);
    expect((await bob.post(`/month-items/${item.id}/pay`, {})).status).toBe(404);
    expect((await bob.patch(`/month-items/${item.id}`, { amountCents: 1 })).status).toBe(404);
    expect((await bob.post(`/month-items/${item.id}/skip`, {})).status).toBe(404);
    expect((await bob.del(`/month-items/${item.id}`)).status).toBe(404);
    expect((await bob.patch(`/recurring/${rule.body.data.id}`, { fromMonth: "2026-01", amountCents: 1 })).status).toBe(404);
    expect((await bob.post(`/recurring/${rule.body.data.id}/end`, { fromMonth: "2026-01" })).status).toBe(404);
    expect((await bob.get("/recurring")).body.data).toEqual([]);

    // Paying into someone else's account is refused too.
    const bobAcc = await bob.post("/accounts", sampleAccount());
    expect((await alice.post(`/month-items/${item.id}/pay`, { accountId: bobAcc.body.data.id })).status).toBe(422);
    expect((await alice.month("2026-01")).items[0].status).toBe("PENDING");
  });
});

describe("one-off income planned ahead (a receber)", () => {
  // "Dei 5 aulas, R$ 250 cai no dia 18 do mês que vem."
  const next = addMonthsToYearMonth(currentYearMonth(), 1);
  const lessons = (overrides = {}) => ({ kind: "EXTRA_INCOME", name: "5 aulas", amountCents: 25_000, dueDate: `${next}-18`, icon: "laptop", color: "#3fae74", ...overrides });

  it("stays pending: counts in that month's forecast and moves no money until 'Recebi'", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }));
    const res = await t.post(`/months/${next}/items`, lessons());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: "PENDING", paidAt: null });
    expect(await t.balance()).toBe(100_000);

    const m = await t.month(next);
    expect(m.summary.extras).toEqual({ plannedCents: 25_000, receivedCents: 0 });
    expect(m.summary.balanceCents).toBe(25_000);
    // it is a one-off: nothing the month after
    expect((await t.month(addMonthsToYearMonth(next, 1))).items.filter((i) => i.kind === "EXTRA_INCOME")).toHaveLength(0);

    // the day it arrives: "Recebi" puts it in the account
    expect((await t.post(`/month-items/${res.body.data.id}/pay`, {})).status).toBe(200);
    expect(await t.balance()).toBe(125_000);
    expect((await t.month(next)).summary.extras).toEqual({ plannedCents: 25_000, receivedCents: 25_000 });
  });

  it("refuses to create it as already received with a date that has not come yet", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount({ initialBalanceCents: 100_000, initialBalanceDate: "2026-01-01" }));
    const res = await t.post(`/months/${next}/items`, lessons({ paid: true, paidAt: `${next}-18` }));
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty("paidAt");
    expect(await t.balance()).toBe(100_000);
    expect((await t.month(next)).items.filter((i) => i.kind === "EXTRA_INCOME")).toHaveLength(0);
  });
});
