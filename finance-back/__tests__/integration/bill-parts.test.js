import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { currentYearMonth } from "../../src/utils/dateUtils.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const ym = currentYearMonth();

async function setup() {
  const ctx = await createLoggedInUser();
  const send = (method) => (path, body) => ctx.agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const t = { ...ctx, post: send("post"), patch: send("patch"), del: send("delete"), get: (path) => ctx.agent.get(`/api/v1${path}`) };
  t.month = async (m = ym) => (await t.get(`/months/${m}`)).body.data;
  t.balance = async () => (await t.get("/accounts")).body.meta.totalBalanceCents;
  t.account = (await t.post("/accounts", sampleAccount({ initialBalanceDate: "2026-01-01" }))).body.data;
  // Fixed bill: English teacher, R$ 90 every month.
  t.rule = (await t.post("/recurring", { kind: "EXPENSE", name: "Inglês", amountCents: 9_000, dayOfMonth: 28, startMonth: "2026-01", icon: "languages", color: "#7b8cde" })).body.data;
  t.line = async () => (await t.month()).items.find((i) => i.name === "Inglês");
  return t;
}

describe("a bill paid in parts", () => {
  it("R$ 45 of R$ 90: the money leaves now, the bill keeps its total and shows what is left", async () => {
    const t = await setup();
    const before = await t.balance();
    const line = await t.line();

    const res = await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_500 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ amountCents: 9_000, advancedCents: 4_500, status: "PENDING" });
    expect(await t.balance()).toBe(before - 4_500);

    const month = await t.month();
    expect(month.summary.expenses.remainingCents).toBe(4_500); // only what is left is still to pay
    expect(month.summary.expenses.outCents).toBe(4_500); // what left the account this month

    // The rest arrives (freela) and is paid: only R$ 45 leaves now, R$ 90 in total.
    await t.post(`/month-items/${line.id}/pay`, {});
    expect(await t.balance()).toBe(before - 9_000);
    const paid = await t.line();
    expect(paid).toMatchObject({ status: "PAID", amountCents: 9_000, advancedCents: 4_500 });
    expect((await t.month()).summary.expenses.outCents).toBe(9_000);
  });

  it("cannot pay more than what is left", async () => {
    const t = await setup();
    const line = await t.line();
    await t.post(`/month-items/${line.id}/advances`, { amountCents: 6_000 });
    const tooMuch = await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_000 });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.fields.amountCents).toContain("Falta R$ 30,00");
  });

  it("a part can be undone (the money goes back)", async () => {
    const t = await setup();
    const before = await t.balance();
    const line = await t.line();
    const part = (await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_500 })).body.data.advances[0];
    expect((await t.del(`/month-items/${line.id}/advances/${part.id}`)).status).toBe(200);
    expect(await t.balance()).toBe(before);
    expect(await t.line()).toMatchObject({ advancedCents: 0, status: "PENDING" });
  });

  it("a new value 'daqui pra frente' does not change a line already paid in part", async () => {
    const t = await setup();
    const line = await t.line();
    await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_500 });
    await t.patch(`/recurring/${t.rule.id}`, { fromMonth: ym, amountCents: 3_000 });
    expect(await t.line()).toMatchObject({ amountCents: 9_000, advancedCents: 4_500 });
  });

  it("ending the fixed bill keeps the line paid in part; 'não houve' and delete ask to undo the parts first", async () => {
    const t = await setup();
    const line = await t.line();
    await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_500 });

    expect((await t.post(`/month-items/${line.id}/skip`, {})).status).toBe(409);

    const res = await t.post(`/recurring/${t.rule.id}/end`, { fromMonth: ym });
    expect(res.status).toBeLessThan(300);
    expect(await t.line()).toMatchObject({ advancedCents: 4_500 });

    const oneOff = (await t.post(`/months/${ym}/items`, { kind: "EXPENSE", name: "Conserto", amountCents: 20_000, icon: "wrench", color: "#8a93a6" })).body.data;
    await t.post(`/month-items/${oneOff.id}/advances`, { amountCents: 5_000 });
    expect((await t.del(`/month-items/${oneOff.id}`)).status).toBe(409);
  });

  it("shows in the Histórico as a part paid", async () => {
    const t = await setup();
    const line = await t.line();
    await t.post(`/month-items/${line.id}/advances`, { amountCents: 4_500 });
    const history = (await t.get("/history")).body.data;
    const items = history.items ?? history;
    expect(items[0].summary).toContain("Pagou parte de R$ 45,00 em Inglês");
  });
});
