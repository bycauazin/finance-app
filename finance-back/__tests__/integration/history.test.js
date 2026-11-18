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
  t.history = async () => (await t.get("/history")).body.data;
  return t;
}

/** The day of the mix-up: Caju → Nubank, a fee from Caju, and the December invoice "paid" with the advance amount. */
async function mixUp(t) {
  const nubank = (await t.post("/accounts", sampleAccount({ name: "Nubank" }))).body.data; // R$ 1.500,00
  const caju = (await t.post("/accounts", sampleAccount({ name: "Caju", initialBalanceCents: 38_000 }))).body.data;
  const card = (await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-11" })).body.data;
  await t.post(`/cards/${card.id}/purchases`, { description: "Mercado", totalCents: 126_104, installmentCount: 1, purchaseDate: "2026-11-05", icon: "shopping-cart", color: "#3cc9b0" });
  const invoice = (await t.month("2026-12")).items.find((i) => i.cardId === card.id);

  const transfer = await t.post("/accounts/transfer", { fromAccountId: caju.id, toAccountId: nubank.id, amountCents: 36_404, date: "2026-11-17" });
  const fee = await t.post("/months/2026-11/items", { kind: "EXPENSE", name: "Juros saque", amountCents: 1_596, dueDate: "2026-11-17", icon: "receipt", color: "#e0697e", paid: true, paidAt: "2026-11-17", accountId: caju.id });
  const pay = await t.post(`/month-items/${invoice.id}/pay`, { amountCents: 36_404, paidAt: "2026-11-17", accountId: nubank.id });
  return { nubank, caju, card, invoice, transfer, fee, pay };
}

describe("Histórico: every change can be undone", () => {
  it("records each action in words and sends its id for an immediate “Desfazer”", async () => {
    const t = await setup();
    const { pay } = await mixUp(t);
    expect(pay.headers["x-history-action"]).toMatch(/^[0-9a-f-]{36}$/);

    const summaries = (await t.history()).map((h) => h.summary);
    expect(summaries.slice(0, 3)).toEqual([
      "Pagou “Nubank” (dez/26) · R$ 1.261,04 → R$ 364,04",
      "Lançou saída “Juros saque” (nov/26) R$ 15,96",
      "Transferiu R$ 364,04 de Caju para Nubank",
    ]);
    // Opening a month fills its lines automatically: that is not an action of the user.
    expect(summaries.some((s) => /Salário|Lançou saída “Nubank”/.test(s))).toBe(false);
  });

  it("undoes the wrong invoice payment: the total and the money come back, nothing to remember", async () => {
    const t = await setup();
    const { nubank, invoice, pay } = await mixUp(t);
    expect(await t.balance(nubank.id)).toBe(150_000 + 36_404 - 36_404);

    const res = await t.post(`/history/${pay.headers["x-history-action"]}/undo`);
    expect(res.status).toBe(200);
    const dec = (await t.month("2026-12")).items.find((i) => i.id === invoice.id);
    expect(dec).toMatchObject({ amountCents: 126_104, status: "PENDING", paidAt: null });
    expect(await t.balance(nubank.id)).toBe(150_000 + 36_404);
    expect((await t.history())[0]).toMatchObject({ summary: expect.stringMatching(/^Pagou/), undoneAt: expect.any(String) });

    // Each other action can still be undone alone, in any order.
    const [, fee, transfer] = await t.history();
    expect((await t.post(`/history/${transfer.id}/undo`)).status).toBe(200);
    expect((await t.post(`/history/${fee.id}/undo`)).status).toBe(200);
    expect(await t.balance(nubank.id)).toBe(150_000);
    expect((await t.month("2026-11")).items.find((i) => i.name === "Juros saque")).toBeUndefined();
    expect((await t.post(`/history/${fee.id}/undo`)).status).toBe(409); // already undone
  });

  it("refuses to undo alone what a later action changed again, and undoes both with “a partir daqui”", async () => {
    const t = await setup();
    const { invoice } = await mixUp(t);
    const unpay = await t.post(`/month-items/${invoice.id}/unpay`);
    const edit = await t.patch(`/month-items/${invoice.id}`, { amountCents: 130_000 });
    expect(edit.status).toBe(200);

    const blocked = await t.post(`/history/${unpay.headers["x-history-action"]}/undo`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/Mudou o valor de “Nubank”/);

    const both = await t.post(`/history/${unpay.headers["x-history-action"]}/undo-from`);
    expect(both.status).toBe(200);
    expect(both.body.data.undone).toHaveLength(2);
    // Back to the moment before "Desfez o pagamento": the (wrong) payment is in effect again.
    const dec = (await t.month("2026-12")).items.find((i) => i.id === invoice.id);
    expect(dec).toMatchObject({ amountCents: 36_404, status: "PAID" });
  });

  it("does not record failed requests nor another user's actions", async () => {
    const t = await setup();
    await t.post("/accounts", sampleAccount());
    const before = (await t.history()).length;
    expect((await t.post("/months/2026-11/items", { kind: "EXPENSE", name: "", amountCents: -1 })).status).toBe(422);
    expect((await t.history()).length).toBe(before);

    const other = await setup();
    expect(await other.history()).toEqual([]);
    const mine = (await t.history())[0];
    expect((await other.post(`/history/${mine.id}/undo`)).status).toBe(404);
  });
});
