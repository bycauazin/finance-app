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

const card = (overrides = {}) => ({ name: "Nubank", icon: "credit-card", color: "#578cff", closingDay: 3, dueDay: 10, startMonth: "2026-01", ...overrides });
const bill = (overrides = {}) => ({ kind: "EXPENSE", name: "Spotify", amountCents: 2_190, dayOfMonth: 5, startMonth: "2026-01", icon: "music", color: "#d16fa8", ...overrides });
const invoiceOf = (month, cardId) => month.items.find((i) => i.cardId === cardId);
const lineOf = (month, name) => month.items.find((i) => i.source === "RECURRING" && i.name === name);

describe("subscriptions charged on a credit card", () => {
  it("go inside the card invoice every month, with no line of their own", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const res = await t.post("/recurring", bill({ cardId: c.id }));
    expect(res.status).toBe(201);
    expect(res.body.data.cardId).toBe(c.id);
    await t.post(`/cards/${c.id}/purchases`, { description: "Fone", totalCents: 20_000, installmentCount: 2, purchaseDate: "2026-01-02", icon: "music", color: "#d16fa8" });

    const jan = await t.month("2026-01");
    expect(lineOf(jan, "Spotify")).toBeUndefined();
    const inv = invoiceOf(jan, c.id);
    expect(inv.amountCents).toBe(10_000 + 2_190);
    expect(inv.invoice).toMatchObject({ installmentsCents: 10_000, subscriptionsCents: 2_190 });
    expect(inv.invoice.subscriptions).toEqual([expect.objectContaining({ name: "Spotify", amountCents: 2_190 })]);
    // the month total counts it once (inside the invoice)
    expect(jan.summary.expenses.plannedCents).toBe(12_190);

    // after the installments end, the invoice still has the subscription
    expect(invoiceOf(await t.month("2026-03"), c.id).amountCents).toBe(2_190);

    const cards = (await t.get("/cards")).body.data;
    expect(cards[0].subscriptions).toEqual([expect.objectContaining({ name: "Spotify", amountCents: 2_190 })]);
  });

  it("show in the month they hit the card (from the day and the closing day), paid in the invoice", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    // Day 5, closing day 3: charged on the 5th, goes to the next month's invoice.
    await t.post("/recurring", bill({ cardId: c.id, startMonth: "2026-01", endMonth: "2026-02" }));

    // Invoice of jan charges it: it hit the card on dec 5.
    expect((await t.month("2025-12")).cardPurchases).toEqual([
      expect.objectContaining({ type: "subscription", description: "Spotify", totalCents: 2_190, date: "2025-12-05", invoiceMonth: "2026-01", cardName: "Nubank" }),
    ]);
    expect((await t.month("2026-01")).cardPurchases).toEqual([expect.objectContaining({ date: "2026-01-05", invoiceMonth: "2026-02" })]);
    // Last invoice is feb: nothing charged in feb (it would go to march).
    expect((await t.month("2026-02")).cardPurchases).toEqual([]);
    // Only shown: the month's totals still count it once, inside the invoice.
    expect((await t.month("2026-01")).summary.expenses.plannedCents).toBe(2_190);
  });

  it("with no day saved, one is taken as charged the month before its invoice", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.post("/recurring", bill({ cardId: c.id, dayOfMonth: null, startMonth: "2026-02" }));
    expect((await t.month("2026-01")).cardPurchases).toEqual([expect.objectContaining({ description: "Spotify", date: null, invoiceMonth: "2026-02" })]);
  });

  it("typing the invoice total keeps subscriptions apart from other spending", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    await t.post("/recurring", bill({ cardId: c.id }));
    const inv = invoiceOf(await t.month("2026-01"), c.id);
    expect((await t.patch(`/month-items/${inv.id}`, { amountCents: 1_000 })).status).toBe(422);
    const res = await t.patch(`/month-items/${inv.id}`, { amountCents: 10_000 });
    expect(res.body.data).toMatchObject({ amountCents: 10_000, extraCents: 10_000 - 2_190 });
  });

  it("price changes from a month on update open invoices; ending stops it", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const rule = (await t.post("/recurring", bill({ cardId: c.id }))).body.data;
    await t.month("2026-02");
    await t.month("2026-03");
    const updated = (await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-03", amountCents: 2_390 })).body.data;
    expect(updated.cardId).toBe(c.id);
    expect(invoiceOf(await t.month("2026-02"), c.id).amountCents).toBe(2_190);
    expect(invoiceOf(await t.month("2026-03"), c.id).amountCents).toBe(2_390);

    await t.post(`/recurring/${updated.id}/end`, { fromMonth: "2026-04" });
    expect(invoiceOf(await t.month("2026-03"), c.id).amountCents).toBe(2_390);
    expect(invoiceOf(await t.month("2026-04"), c.id).amountCents).toBe(0);
  });

  it("moving a fixed bill onto a card replaces its own lines by the invoice, and back again", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    const rule = (await t.post("/recurring", bill())).body.data;
    expect(lineOf(await t.month("2026-02"), "Spotify")).toBeDefined();

    const onCard = (await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-02", cardId: c.id })).body.data;
    expect(onCard.cardId).toBe(c.id);
    const feb = await t.month("2026-02");
    expect(lineOf(feb, "Spotify")).toBeUndefined();
    expect(invoiceOf(feb, c.id).amountCents).toBe(2_190);
    expect(lineOf(await t.month("2026-01"), "Spotify")).toBeDefined(); // January stays a normal bill
    expect(invoiceOf(await t.month("2026-01"), c.id).amountCents).toBe(0);

    const offCard = (await t.patch(`/recurring/${onCard.id}`, { fromMonth: "2026-03", cardId: null })).body.data;
    expect(offCard.cardId).toBeNull();
    const mar = await t.month("2026-03");
    expect(lineOf(mar, "Spotify")).toBeDefined();
    expect(invoiceOf(mar, c.id).amountCents).toBe(0);
  });

  it("never counts a month twice when switching", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const c = (await t.post("/cards", card())).body.data;
    const rule = (await t.post("/recurring", bill())).body.data;
    const jan = await t.month("2026-01");
    await t.post(`/month-items/${lineOf(jan, "Spotify").id}/pay`, { paidAt: "2026-01-05" });
    // January was paid as a bill: moving onto the card must start later
    const res = await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-01", cardId: c.id });
    expect(res.status).toBe(422);
    expect(res.body.fields.fromMonth).toMatch(/fev/);

    const onCard = (await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-02", cardId: c.id })).body.data;
    const feb = await t.month("2026-02");
    await t.post(`/month-items/${invoiceOf(feb, c.id).id}/pay`, { paidAt: "2026-02-10" });
    // February's invoice (with Spotify) is paid: leaving the card must start later
    expect((await t.patch(`/recurring/${onCard.id}`, { fromMonth: "2026-02", cardId: null })).status).toBe(422);
    expect((await t.patch(`/recurring/${onCard.id}`, { fromMonth: "2026-03", cardId: null })).status).toBe(200);
  });

  it("a paid invoice is frozen: subscriptions cannot start, change price or stop inside it", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const c = (await t.post("/cards", card())).body.data;
    const nov = invoiceOf(await t.month("2026-01"), c.id);
    await t.post(`/month-items/${nov.id}/pay`, { paidAt: "2026-01-10" });

    const late = await t.post("/recurring", bill({ cardId: c.id, startMonth: "2026-01" }));
    expect(late.status).toBe(422);
    expect(late.body.fields.startMonth).toMatch(/fev/);

    const rule = (await t.post("/recurring", bill({ cardId: c.id, startMonth: "2026-02" }))).body.data;
    const feb = invoiceOf(await t.month("2026-02"), c.id);
    await t.post(`/month-items/${feb.id}/pay`, { paidAt: "2026-02-10" });
    expect((await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-02", amountCents: 2_390 })).status).toBe(422);
    expect((await t.post(`/recurring/${rule.id}/end`, { fromMonth: "2026-02" })).status).toBe(422);
    // details of the paid invoice still match what was paid
    const paidFeb = invoiceOf(await t.month("2026-02"), c.id);
    expect(paidFeb.amountCents).toBe(paidFeb.invoice.installmentsCents + paidFeb.invoice.subscriptionsCents + paidFeb.invoice.extraCents);

    expect((await t.patch(`/recurring/${rule.id}`, { fromMonth: "2026-03", amountCents: 2_390 })).status).toBe(200);
  });

  it("only bills go on a card, only active cards of the user, and cards with subscriptions stay", async () => {
    const t = await setup();
    const c = (await t.post("/cards", card())).body.data;
    expect((await t.post("/recurring", bill({ kind: "SALARY", name: "Salário", cardId: c.id }))).status).toBe(422);
    expect((await t.post("/recurring", bill({ cardId: "01a1c8a1-8afb-7719-bf7b-eaf6f2033faf" }))).status).toBe(422);

    await t.post("/recurring", bill({ cardId: c.id }));
    expect((await t.patch(`/cards/${c.id}`, { isActive: false })).status).toBe(409);
    expect((await t.del(`/cards/${c.id}`)).status).toBe(409);

    const other = await setup();
    const otherCard = (await other.post("/cards", card())).body.data;
    expect((await t.post("/recurring", bill({ cardId: otherCard.id }))).status).toBe(422);
  });
});
