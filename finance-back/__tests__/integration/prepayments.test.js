import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { todayIn } from "../../src/utils/dateUtils.js";
import { invoiceMonthFor } from "../../src/utils/cardUtils.js";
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

const shift = (ym, n) => {
  const [y, m] = ym.split("-").map(Number);
  const i = y * 12 + m - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

describe("card: paying the last installments ahead of time", () => {
  // Invoice open today (closes day 3, due 10) and a purchase starting in it: 4 × R$ 300.
  const today = todayIn();
  const open = invoiceMonthFor(today, 3, 10);

  async function cardWithPurchase(t) {
    const c = (await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: shift(open, -2) })).body.data;
    const p = (
      await t.post(`/cards/${c.id}/purchases`, { description: "Celular", totalCents: 120_000, installmentCount: 4, purchaseDate: today, firstMonth: open, icon: "smartphone", color: "#5aa9b8" })
    ).body.data;
    return { c, p };
  }
  const invoice = async (t, cardId, ym) => (await t.month(ym)).items.find((i) => i.cardId === cardId);

  it("charges the amount paid in the open invoice and removes those installments from the next ones", async () => {
    const t = await setup();
    const { c, p } = await cardWithPurchase(t);
    const res = await t.post(`/card-purchases/${p.id}/prepay`, { count: 2, paidCents: 55_000 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ paidCount: 2, remainingCents: 30_000 + 30_000 + 55_000, discountCents: 5_000, isLocked: true });
    expect(res.body.data.installments.map((i) => i.status)).toEqual(["PENDING", "PENDING", "PREPAID", "PREPAID"]);
    expect(res.body.data.prepayments).toEqual([expect.objectContaining({ fromNumber: 3, toNumber: 4, originalCents: 60_000, paidCents: 55_000, discountCents: 5_000, invoiceMonth: open })]);

    const now = await invoice(t, c.id, open);
    expect(now.amountCents).toBe(30_000 + 55_000);
    expect(now.invoice.installments).toEqual(
      expect.arrayContaining([expect.objectContaining({ description: "Celular · adiantamento", number: 3, toNumber: 4, amountCents: 55_000, discountCents: 5_000 })]),
    );
    expect((await invoice(t, c.id, shift(open, 1))).amountCents).toBe(30_000);
    expect((await invoice(t, c.id, shift(open, 2))).amountCents).toBe(0);
    expect((await invoice(t, c.id, shift(open, 3))).amountCents).toBe(0);
  });

  it("refuses more installments than open or paying more than they are worth", async () => {
    const t = await setup();
    const { p } = await cardWithPurchase(t);
    const many = await t.post(`/card-purchases/${p.id}/prepay`, { count: 4, paidCents: 1000 });
    expect(many.status).toBe(422); // the one in the open invoice can't be prepaid
    expect(many.body.fields.count).toMatch(/até 3/);
    const tooMuch = await t.post(`/card-purchases/${p.id}/prepay`, { count: 1, paidCents: 30_001 });
    expect(tooMuch.status).toBe(422);
  });

  it("undoes only the latest prepayment and the invoices come back", async () => {
    const t = await setup();
    const { c, p } = await cardWithPurchase(t);
    const first = (await t.post(`/card-purchases/${p.id}/prepay`, { count: 1, paidCents: 29_000 })).body.data.prepayments[0];
    const both = (await t.post(`/card-purchases/${p.id}/prepay`, { count: 1, paidCents: 29_500 })).body.data;
    expect(both.prepayments.map((x) => [x.fromNumber, x.toNumber])).toEqual([
      [3, 3],
      [4, 4],
    ]);
    expect((await t.del(`/card-purchases/${p.id}/prepayments/${first.id}`)).status).toBe(409);

    const latest = both.prepayments[0];
    expect((await t.del(`/card-purchases/${p.id}/prepayments/${latest.id}`)).status).toBe(200);
    expect((await invoice(t, c.id, shift(open, 2))).amountCents).toBe(30_000);
    expect((await invoice(t, c.id, open)).amountCents).toBe(30_000 + 29_000);
  });

  it("a purchase with a prepayment can't change its value or be deleted", async () => {
    const t = await setup();
    const { p } = await cardWithPurchase(t);
    await t.post(`/card-purchases/${p.id}/prepay`, { count: 1, paidCents: 28_000 });
    expect((await t.patch(`/card-purchases/${p.id}`, { totalCents: 200_000 })).status).toBe(409);
    expect((await t.del(`/card-purchases/${p.id}`)).status).toBe(409);
  });
});

describe("loan: paying the last installments ahead of time", () => {
  async function loanSetup(t) {
    const account = (await t.post("/accounts", sampleAccount())).body.data;
    const loan = (
      await t.post("/loans", { name: "Empréstimo", icon: "hand-coins", color: "#5b8fd1", installmentCents: 30_000, installmentCount: 6, firstMonth: "2026-10", dueDay: 10 })
    ).body.data;
    return { account, loan };
  }

  it("is an expense of the month, out of the account, and the last installments disappear", async () => {
    const t = await setup();
    const { account, loan } = await loanSetup(t);
    await t.month("2027-03"); // line of installment 6 already created
    const res = await t.post(`/loans/${loan.id}/prepay`, { count: 2, paidCents: 50_000, date: "2026-11-10", accountId: account.id });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ remainingCount: 4, discountCents: 10_000, isFinished: false });
    expect(res.body.data.installments.slice(-2).map((i) => i.status)).toEqual(["PREPAID", "PREPAID"]);

    const nov = await t.month("2026-11");
    const line = nov.items.find((i) => i.name === "Adiantamento Empréstimo");
    expect(line).toMatchObject({ kind: "EXPENSE", status: "PAID", amountCents: 50_000, paidAt: "2026-11-10", accountId: account.id });
    expect(line.notes).toMatch(/Parcelas 5 a 6 de 6 · desconto de R\$\s?100,00/);

    expect((await t.month("2027-02")).items.some((i) => i.loanId === loan.id)).toBe(false);
    expect((await t.month("2027-03")).items.some((i) => i.loanId === loan.id)).toBe(false);
    const acc = (await t.get("/accounts")).body.data.find((a) => a.id === account.id);
    expect(acc.currentBalanceCents).toBe(150_000 - 50_000);

    // The line is undone as a whole: no "unpay", no new amount.
    expect((await t.post(`/month-items/${line.id}/unpay`)).status).toBe(409);
    expect((await t.patch(`/month-items/${line.id}`, { amountCents: 40_000 })).status).toBe(409);
  });

  it("deleting the line (or undoing in Empréstimos) brings the installments back", async () => {
    const t = await setup();
    const { account, loan } = await loanSetup(t);
    const done = (await t.post(`/loans/${loan.id}/prepay`, { count: 1, paidCents: 28_000, date: "2026-11-10", accountId: account.id })).body.data;
    const again = (await t.post(`/loans/${loan.id}/prepay`, { count: 1, paidCents: 28_500, date: "2026-11-11", accountId: account.id })).body.data;
    const older = again.prepayments.find((p) => p.id === done.prepayments[0].id);
    const newer = again.prepayments.find((p) => p.id !== older.id);

    // Only the latest can go.
    expect((await t.del(`/month-items/${older.monthItemId}`)).status).toBe(409);
    expect((await t.del(`/loans/${loan.id}/prepayments/${older.id}`)).status).toBe(409);

    expect((await t.del(`/month-items/${newer.monthItemId}`)).status).toBe(204);
    const back = (await t.del(`/loans/${loan.id}/prepayments/${older.id}`)).body.data;
    expect(back).toMatchObject({ remainingCount: 6, discountCents: 0, prepayments: [] });
    expect((await t.month("2027-03")).items.some((i) => i.loanId === loan.id)).toBe(true);
    const acc = (await t.get("/accounts")).body.data.find((a) => a.id === account.id);
    expect(acc.currentBalanceCents).toBe(150_000);
  });

  it("a loan with prepaid installments keeps its schedule", async () => {
    const t = await setup();
    const { account, loan } = await loanSetup(t);
    await t.post(`/loans/${loan.id}/prepay`, { count: 1, paidCents: 29_000, date: "2026-11-10", accountId: account.id });
    expect((await t.patch(`/loans/${loan.id}`, { installmentCount: 8 })).status).toBe(409);
    expect((await t.del(`/loans/${loan.id}`)).status).toBe(409);
  });
});
