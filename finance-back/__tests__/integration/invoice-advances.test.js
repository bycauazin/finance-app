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
  t.balance = async (id) => {
    const { data } = (await t.get("/accounts")).body;
    return (data.items ?? data).find((a) => a.id === id).currentBalanceCents;
  };
  return t;
}

/** A card whose December invoice is R$ 1.200,00 (one purchase in 1x after the November closing). */
async function withInvoice(t) {
  const account = (await t.post("/accounts", sampleAccount())).body.data; // R$ 1.500,00 from 01/11
  const card = (await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-11" })).body.data;
  await t.post(`/cards/${card.id}/purchases`, { description: "Mercado", totalCents: 120_000, installmentCount: 1, purchaseDate: "2026-11-05", icon: "shopping-cart", color: "#3cc9b0" });
  const invoice = (await t.month("2026-12")).items.find((i) => i.cardId === card.id);
  return { account, card, invoice };
}

describe("card invoice paid ahead in parts", () => {
  it("takes the money out now, keeps the invoice total and leaves only the rest to pay", async () => {
    const t = await setup();
    const { account, invoice } = await withInvoice(t);
    expect(invoice.amountCents).toBe(120_000);

    const res = await t.post(`/month-items/${invoice.id}/advances`, { amountCents: 36_404, date: "2026-11-17" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ amountCents: 120_000, advancedCents: 36_404, status: "PENDING" });
    expect(res.body.data.advances).toEqual([expect.objectContaining({ amountCents: 36_404, accountId: account.id, date: "2026-11-17" })]);
    expect(await t.balance(account.id)).toBe(150_000 - 36_404);

    const dec = await t.month("2026-12");
    expect(dec.summary.expenses).toMatchObject({ plannedCents: 120_000, advancedCents: 36_404, remainingCents: 120_000 - 36_404 });

    // The reports (month summaries by range) count the same thing.
    const range = (await t.get("/months?from=2026-12&to=2026-12")).body.data[0];
    expect(range.summary.expenses).toMatchObject({ plannedCents: 120_000, advancedCents: 36_404, remainingCents: 120_000 - 36_404 });

    // The cards screen shows the same: the invoice minus the advance, and less credit in use.
    const card = (await t.get(`/cards/${invoice.cardId}`)).body.data;
    expect(card.upcoming.find((u) => u.month === "2026-12")).toMatchObject({ amountCents: 120_000 - 36_404, totalCents: 120_000, advancedCents: 36_404 });
    expect(card.usedCents).toBe(120_000 - 36_404);

    // Paying the invoice takes out only what is left: the account ends 1.200 lower in total.
    expect((await t.post(`/month-items/${invoice.id}/pay`, { paidAt: "2026-11-18" })).status).toBe(200);
    expect(await t.balance(account.id)).toBe(150_000 - 120_000);
    const entries = await prisma.accountEntry.findMany({ where: { accountId: account.id }, orderBy: { createdAt: "asc" } });
    expect(entries.map((e) => [e.kind, e.amountCents])).toEqual([
      ["INVOICE_ADVANCE", -36_404],
      ["MONTH_ITEM", -(120_000 - 36_404)],
    ]);
  });

  it("counts the advance as money out in the month it left, and only the rest in the invoice month", async () => {
    const t = await setup();
    const { invoice } = await withInvoice(t);
    await t.post(`/month-items/${invoice.id}/advances`, { amountCents: 36_404, date: "2026-11-17" });

    const nov = await t.month("2026-11");
    expect(nov.advancesOut).toEqual([expect.objectContaining({ amountCents: 36_404, invoiceItemId: invoice.id, invoiceMonth: "2026-12", date: "2026-11-17" })]);
    expect(nov.summary.expenses).toMatchObject({ outCents: 36_404, advancedOutCents: 36_404 });

    await t.post(`/month-items/${invoice.id}/pay`, { paidAt: "2026-11-18" });
    const dec = await t.month("2026-12");
    expect(dec.advancesOut).toEqual([]);
    expect(dec.summary.expenses).toMatchObject({ plannedCents: 120_000, paidCents: 120_000, outCents: 120_000 - 36_404, remainingCents: 0 });
  });

  it("refuses more than what is left, an invoice total under the advances, and advances on other lines", async () => {
    const t = await setup();
    const { invoice } = await withInvoice(t);
    await t.post(`/month-items/${invoice.id}/advances`, { amountCents: 100_000 });

    const tooMuch = await t.post(`/month-items/${invoice.id}/advances`, { amountCents: 30_000 });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.fields.amountCents).toMatch(/200,00/);

    const lower = await t.patch(`/month-items/${invoice.id}`, { amountCents: 90_000 });
    expect(lower.status).toBe(422);
    const payLower = await t.post(`/month-items/${invoice.id}/pay`, { amountCents: 90_000 });
    expect(payLower.status).toBe(422);

    // Money in can't be "paid in parts" (bills and invoices can: see bill-parts.test.js).
    const extra = (await t.post("/months/2026-12/items", { kind: "EXTRA_INCOME", name: "Freela", amountCents: 50_000, icon: "laptop", color: "#3fae74" })).body.data;
    expect((await t.post(`/month-items/${extra.id}/advances`, { amountCents: 10_000 })).status).toBe(409);
  });

  it("an advance can be undone while the invoice is open; a card with advances can't be deleted", async () => {
    const t = await setup();
    const { account, card, invoice } = await withInvoice(t);
    const adv = (await t.post(`/month-items/${invoice.id}/advances`, { amountCents: 20_000 })).body.data.advances[0];

    expect((await t.del(`/cards/${card.id}`)).status).toBe(409);

    await t.post(`/month-items/${invoice.id}/pay`, {});
    expect((await t.del(`/month-items/${invoice.id}/advances/${adv.id}`)).status).toBe(409); // paid: undo the payment first
    await t.post(`/month-items/${invoice.id}/unpay`, {});
    expect(await t.balance(account.id)).toBe(150_000 - 20_000);

    const undone = await t.del(`/month-items/${invoice.id}/advances/${adv.id}`);
    expect(undone.status).toBe(200);
    expect(undone.body.data).toMatchObject({ advancedCents: 0, advances: [] });
    expect(await t.balance(account.id)).toBe(150_000);
    expect(await prisma.auditLog.count({ where: { action: { startsWith: "invoice.advance" } } })).toBe(2);
  });
});
