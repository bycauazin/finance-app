import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Fake Telegram API: records what the bot would send.
const sent = vi.hoisted(() => []);
vi.mock("../../src/services/telegram/telegramApi.js", () => {
  let nextId = 100;
  const record = (type) => async (...args) => {
    sent.push({ type, args });
    return { message_id: nextId++ };
  };
  return {
    telegramApi: {
      sendMessage: record("send"),
      editMessage: record("edit"),
      answerCallback: record("answer"),
      sendChatAction: record("action"),
      setWebhook: record("setWebhook"),
      setCommands: record("setCommands"),
      getWebhookInfo: record("info"),
    },
  };
});

// The AI is off unless a test turns it on and says what it reads.
const ai = vi.hoisted(() => ({ on: false, reading: null }));
vi.mock("../../src/services/telegram/ai.js", async (original) => ({
  ...(await original()),
  aiEnabled: () => ai.on,
  interpret: async () => ai.reading,
}));

const { prisma } = await import("../../src/database/prisma.js");
const { todayIn } = await import("../../src/utils/dateUtils.js");
const { ORIGIN, app, createLoggedInUser, resetDatabase, sampleAccount } = await import("./helpers.js");

const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const CHAT = 555_000_111;
let updateId = 1;

const hook = (update, secret = SECRET) => request(app).post("/api/telegram/webhook").set("X-Telegram-Bot-Api-Secret-Token", secret).send({ update_id: updateId++, ...update });
const say = (text, chatId = CHAT) => hook({ message: { message_id: updateId, chat: { id: chatId, type: "private" }, from: { id: chatId, username: "caua" }, text } });
const tap = (data, chatId = CHAT) => hook({ callback_query: { id: `cb${updateId}`, data, message: { message_id: 42, chat: { id: chatId, type: "private" } } } });

const lastText = () => {
  const m = [...sent].reverse().find((s) => s.type === "send" || s.type === "edit");
  return m.type === "send" ? m.args[1] : m.args[2];
};
const lastButtons = () => {
  const m = [...sent].reverse().find((s) => s.type === "send" || s.type === "edit");
  return (m.type === "send" ? m.args[2] : m.args[3]) ?? [];
};
const buttonData = (prefix) => lastButtons().flat().find((b) => b.data.startsWith(prefix))?.data;

beforeEach(async () => {
  sent.length = 0;
  ai.on = false;
  ai.reading = null;
  await resetDatabase();
});
afterAll(() => prisma.$disconnect());

async function linkedUser() {
  const ctx = await createLoggedInUser({ name: "Cauã Santana" });
  const post = (path, body) => ctx.agent.post(`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const get = (path) => ctx.agent.get(`/api/v1${path}`);
  const account = (await post("/accounts", sampleAccount({ name: "Nubank conta", initialBalanceDate: "2026-01-01" }))).body.data;
  const { url } = (await post("/telegram/link")).body.data;
  await say(`/start ${url.split("start=")[1]}`);
  return { ...ctx, post, get, account };
}

describe("Telegram bot", () => {
  it("rejects webhook calls without the secret", async () => {
    expect((await hook({ message: { chat: { id: 1, type: "private" }, text: "oi" } }, "wrong")).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("links a chat with the one-time link, and the link works only once", async () => {
    const ctx = await createLoggedInUser({ name: "Cauã Santana" });
    const post = (path) => ctx.agent.post(`/api/v1${path}`).set("Origin", ORIGIN).send({});
    expect((await ctx.agent.get("/api/v1/telegram")).body.data).toMatchObject({ enabled: true, linked: false, botUsername: "test_finance_bot" });

    const { url } = (await post("/telegram/link")).body.data;
    expect(url).toMatch(/^https:\/\/t\.me\/test_finance_bot\?start=[A-Za-z0-9_-]{43}$/);
    const token = url.split("start=")[1];

    await say(`/start ${token}`);
    expect(lastText()).toContain("Pronto, Cauã");
    expect((await ctx.agent.get("/api/v1/telegram")).body.data).toMatchObject({ linked: true, username: "caua" });

    await say(`/start ${token}`, 999);
    expect(lastText()).toContain("inválido ou expirou");
  });

  it("ignores chats that are not linked", async () => {
    await say("gastei 35 no almoço", 123);
    expect(lastText()).toContain("ainda não está ligado");
  });

  it("expense: summary first, saved only on Salvar, once, from the primary account", async () => {
    const t = await linkedUser();
    const before = (await t.get("/accounts")).body.meta.totalBalanceCents;
    const historyBefore = await prisma.historyAction.count({ where: { userId: t.user.id } });

    await say("gastei 35 no almoço");
    expect(lastText()).toContain("Saída · R$ 35,00");
    expect(lastText()).toContain("Almoço");
    expect(lastText()).toContain("Da conta Nubank conta");
    expect(await prisma.monthItem.count()).toBe(0);

    const save = buttonData("save:");
    await tap(save);
    expect(lastText()).toContain("Salvo!");
    await tap(save); // double tap
    const items = await prisma.monthItem.findMany({ where: { source: "ONE_OFF" } });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "Almoço", amountCents: 3500, status: "PAID", kind: "EXPENSE", accountId: t.account.id, icon: "utensils" });
    expect((await t.get("/accounts")).body.meta.totalBalanceCents).toBe(before - 3500);
    // It is in the Histórico, so it can be undone from the app.
    expect(await prisma.historyAction.count({ where: { userId: t.user.id } })).toBe(historyBefore + 1);
  });

  it("Cancelar does not save", async () => {
    await linkedUser();
    await say("uber 22");
    await tap(buttonData("cancel:"));
    expect(lastText()).toContain("Cancelado");
    expect(await prisma.monthItem.count({ where: { source: "ONE_OFF" } })).toBe(0);
  });

  it("extra income goes into the account", async () => {
    const t = await linkedUser();
    await say("recebi 200 do freela");
    expect(lastText()).toContain("Entrada · R$ 200,00");
    await tap(buttonData("save:"));
    const item = await prisma.monthItem.findFirst({ where: { kind: "EXTRA_INCOME" } });
    expect(item).toMatchObject({ name: "Freela", amountCents: 20_000, status: "PAID", accountId: t.account.id });
  });

  it("card purchase in installments: picks the card when there are two", async () => {
    const t = await linkedUser();
    const card = { icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-01" };
    await t.post("/cards", { name: "Nubank", ...card });
    await t.post("/cards", { name: "Inter", ...card });

    await say("tênis 450 em 3x no cartão");
    expect(lastText()).toContain("em qual cartão?");
    const inter = lastButtons().flat().find((b) => b.text === "Inter").data;
    await tap(inter);
    expect(lastText()).toContain("Cartão Inter · R$ 450,00");
    expect(lastText()).toContain("3x de R$ 150,00");
    await tap(buttonData("save:"));
    expect(lastText()).toContain("Salvo!");

    const purchase = await prisma.cardPurchase.findFirst({ include: { card: true } });
    expect(purchase).toMatchObject({ description: "Tênis", totalCents: 45_000, installmentCount: 3 });
    expect(purchase.card.name).toBe("Inter");
  });

  it("answers: spent today, income today and balance", async () => {
    const t = await linkedUser();
    const today = todayIn();
    await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-01" });

    await say("Quanto eu gastei hoje?");
    expect(lastText()).toContain("ainda não gastou nada");

    for (const text of ["gastei 35 no almoço", "fone 100 no cartão", "geladeira 3000 em 10x no cartão", "recebi 200 do freela"]) {
      await say(text);
      await tap(buttonData("save:"));
    }

    await say("quanto gastei hoje?");
    const spent = lastText();
    expect(spent).toContain(`Hoje (${today.slice(8, 10)}/${today.slice(5, 7)}) você gastou R$ 135,00`);
    expect(spent).toContain("Almoço — R$ 35,00");
    expect(spent).toContain("Fone — R$ 100,00 💳");
    expect(spent).toContain("Geladeira — R$ 3.000,00 em 10x de R$ 300,00 (Nubank)");

    await say("quanto entrou hoje");
    expect(lastText()).toContain("entrou R$ 200,00");

    await say("Qual o saldo das minhas contas?");
    expect(lastText()).toContain("Nubank conta");
  });

  it("answers the month: day-to-day total, and the list of avulsos when asked", async () => {
    const t = await linkedUser();
    const today = todayIn();
    await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 10, startMonth: "2026-01" });
    for (const text of ["gastei 35 no almoço", "farmácia 20", "fone 100 no cartão", "geladeira 3000 em 10x no cartão"]) {
      await say(text);
      await tap(buttonData("save:"));
    }

    await say("quanto gastei no mês?");
    const month = lastText();
    expect(month).toContain("Este mês");
    expect(month).toContain("você gastou R$ 155,00</b> no dia a dia");
    expect(month).toContain("Avulsos (Pix, débito, dinheiro): R$ 55,00 · 2 gastos");
    expect(month).toContain("Cartão à vista: R$ 100,00 · 1 compra");
    expect(month).toContain("Parcelado no cartão: R$ 3.000,00 em 1 compra");

    await say("quanto gastei no mês com avulsos");
    const oneOff = lastText();
    expect(oneOff).toContain("Avulsos · Este mês");
    expect(oneOff).toContain("R$ 55,00");
    expect(oneOff).toContain(`${today.slice(8, 10)}/${today.slice(5, 7)} Almoço — R$ 35,00`);
    expect(oneOff).not.toContain("Fone");

    await say("gastos do mês no cartão");
    expect(lastText()).toContain("Geladeira — R$ 3.000,00 em 10x de R$ 300,00 (Nubank)");
  });

  it("'quero comprar' adds a wish; a matching expense offers to check it off", async () => {
    const t = await linkedUser();
    await say("quero comprar uma alexa de 350");
    expect(lastText()).toContain("Na lista de desejos:</b> Alexa · estimativa R$ 350,00");
    const [item] = (await t.get("/wishes")).body.data;
    expect(item).toMatchObject({ name: "Alexa", estimatedCents: 35_000, priority: "MEDIUM", purchasedOn: null });

    await say("comprei a alexa 320");
    const wishButton = buttonData("wish:");
    expect(wishButton).toBeDefined();
    await tap(wishButton);
    expect(lastText()).toContain("Vai para as conquistas: <b>Alexa</b>");
    await tap(buttonData("save:"));
    expect(lastText()).toContain("Salvo!");
    const [bought] = (await t.get("/wishes")).body.data;
    expect(bought).toMatchObject({ actualCents: 32_000, paymentMethod: "DEBIT", differenceCents: -3_000 });

    await say("gastei 35 no almoço");
    expect(buttonData("wish:")).toBeUndefined();
  });

  it("puts an explicit request with an estimated value in wishes without offering an expense", async () => {
    const t = await linkedUser();
    const reply = await say("colocar na lista de desejos escova eletrica com valor estimado de 30 reais");
    expect(reply.status).toBe(200);
    expect(lastText()).toContain("Na lista de desejos:</b> Escova eletrica · estimativa R$ 30,00");
    expect(lastButtons()).toEqual([]);
    const { body } = await t.get("/wishes").expect(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ name: "Escova eletrica", estimatedCents: 3000, purchasedOn: null });
  });

  it("a wish the rules read as an expense goes to the list when the AI says so", async () => {
    const t = await linkedUser();
    ai.on = true;
    ai.reading = { type: "wish", name: "Escova elétrica", estimatedCents: 3000, viaAI: true };
    await say("anota pra lista escova eletrica 30 reais");
    expect(lastText()).toContain("Na lista de desejos:</b> Escova elétrica · estimativa R$ 30,00");
    expect(lastButtons()).toEqual([]);
    const { body } = await t.get("/wishes").expect(200);
    expect(body.data).toMatchObject([{ name: "Escova elétrica", estimatedCents: 3000 }]);
  });

  it("answers: wish list, what fits, income of the month, fixed bills and debts", async () => {
    await linkedUser();
    await say("quero comprar uma alexa de 350");
    await say("quero comprar um livro");
    await say("mostrar lista de desejos");
    expect(lastText()).toContain("Lista de desejos: 2 itens · R$ 350,00");
    expect(lastText()).toContain("Livro");

    await say("o que da lista dá pra comprar?");
    expect(lastText()).toMatch(/Cabem na sobra|nada da lista cabe|nenhum desejo/);

    await say("recebi 200 do freela");
    await tap(buttonData("save:"));
    await say("quanto recebi esse mês?");
    expect(lastText()).toContain("Este mês entrou R$ 200,00");

    await say("minhas contas fixas");
    expect(lastText()).toContain("contas fixas");
    await say("quanto eu devo?");
    expect(lastText()).toContain("não tem dívidas nem empréstimos");
  });

  it("a message Telegram sends again (slow answer) is handled only once", async () => {
    await linkedUser();
    const update = { update_id: 900_001, message: { message_id: 1, chat: { id: CHAT, type: "private" }, from: { id: CHAT }, text: "gastei 35 no almoço" } };
    const resend = () => request(app).post("/api/telegram/webhook").set("X-Telegram-Bot-Api-Secret-Token", SECRET).send(update).expect(200);
    await resend();
    const count = sent.length;
    await resend();
    expect(sent).toHaveLength(count);
  });

  it("does not understand: says how to write it", async () => {
    await linkedUser();
    await say("bom dia");
    expect(lastText()).toContain("Não entendi");
    await say("gastei 35");
    expect(lastText()).toContain("R$ 35,00 em quê?");
  });

  it("unlinking from the app stops the bot for that chat", async () => {
    const t = await linkedUser();
    await t.agent.delete("/api/v1/telegram/link").set("Origin", ORIGIN);
    await say("gastei 10 no café");
    expect(lastText()).toContain("ainda não está ligado");
  });
});

describe("Telegram bot: paying bills of the month", () => {
  const { currentYearMonth } = { currentYearMonth: () => todayIn().slice(0, 7) };
  const fixed = (name, amountCents, dayOfMonth = 28) => ({ kind: "EXPENSE", name, amountCents, dayOfMonth, startMonth: "2026-01", icon: "receipt", color: "#d4a03f" });
  const lineOf = async (t, name) => (await t.get(`/months/${currentYearMonth()}`)).body.data.items.find((i) => i.name === name);
  const balance = async (t) => (await t.get("/accounts")).body.meta.totalBalanceCents;

  it("'paguei a professora de inglês' marks the fixed bill paid (no new line)", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Inglês", 9_000));
    const before = await balance(t);

    await say("paguei a professora de inglês");
    expect(lastText()).toContain("Pagar Inglês · R$ 90,00");
    await tap(buttonData("billpay:"));
    expect(lastText()).toContain("Paga!");

    expect(await lineOf(t, "Inglês")).toMatchObject({ status: "PAID", amountCents: 9_000 });
    expect(await prisma.monthItem.count({ where: { source: "ONE_OFF" } })).toBe(0);
    expect(await balance(t)).toBe(before - 9_000);
  });

  it("45 of 90: pays a part, the rest stays; later the rest closes it", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Inglês", 9_000));
    const before = await balance(t);

    await say("paguei 45 da professora de inglês");
    expect(lastText()).toContain("Pagar parte · Inglês");
    expect(lastText()).toContain("fica faltando <b>R$ 45,00</b>");
    await tap(buttonData("billpay:"));
    expect(lastText()).toContain("Ainda falta R$ 45,00");
    expect(await lineOf(t, "Inglês")).toMatchObject({ status: "PENDING", advancedCents: 4_500 });
    expect(await balance(t)).toBe(before - 4_500);

    // The freela came in: pays the rest.
    await say("paguei a professora de inglês");
    expect(lastText()).toContain("Pagar Inglês · R$ 45,00");
    expect(lastText()).toContain("já pago antes R$ 45,00, fecha os R$ 90,00");
    await tap(buttonData("billpay:"));
    expect(await lineOf(t, "Inglês")).toMatchObject({ status: "PAID", amountCents: 9_000 });
    expect(await balance(t)).toBe(before - 9_000);
  });

  it("'cortei o cabelo 40' takes a part off the R$ 120 haircut bill", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Corte de cabelo", 12_000));
    await say("cortei o cabelo 40 reais");
    expect(lastText()).toContain("Pagar parte · Corte de cabelo");
    expect(lastText()).toContain("fica faltando <b>R$ 80,00</b>");
  });

  it("'Não, é um gasto novo' records it as a new expense instead", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Corte de cabelo", 12_000));
    await say("corte de cabelo 40");
    await tap(buttonData("asnew:"));
    expect(lastText()).toContain("Saída · R$ 40,00");
    await tap(buttonData("save:"));
    expect(await prisma.monthItem.count({ where: { source: "ONE_OFF", name: "Corte cabelo" } })).toBe(1);
    expect(await lineOf(t, "Corte de cabelo")).toMatchObject({ status: "PENDING", advancedCents: 0 });
  });

  it("a part of a card invoice is done on the site; the whole invoice is paid by the bot", async () => {
    const t = await linkedUser();
    const card = (await t.post("/cards", { name: "Nubank", icon: "credit-card", color: "#8b6fd1", closingDay: 3, dueDay: 28, startMonth: "2026-01" })).body.data;
    await t.agent.patch(`/api/v1/month-items/${(await lineOf(t, "Nubank")).id}`).set("Origin", ORIGIN).send({ amountCents: 80_000 });

    await say("paguei 300 da fatura do nubank");
    expect(lastText()).toContain("é melhor pelo site");
    expect(lastButtons()).toEqual([]);

    await say("paguei a fatura do nubank");
    expect(lastText()).toContain("Pagar fatura Nubank · R$ 800,00");
    await tap(buttonData("billpay:"));
    expect((await lineOf(t, "Nubank")).status).toBe("PAID");
    expect(card.id).toBeDefined();
  });

  it("two bills with the same name: asks which one", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Inglês", 9_000));
    await t.post(`/months/${currentYearMonth()}/items`, { kind: "EXPENSE", name: "Inglês", amountCents: 5_000, icon: "languages", color: "#7b8cde" });
    await say("paguei o inglês");
    expect(lastText()).toContain("Qual conta você pagou?");
    expect(lastButtons().flat().filter((b) => b.data.startsWith("bill:"))).toHaveLength(2);
    await tap(lastButtons().flat().find((b) => b.data.startsWith("bill:")).data);
    expect(lastText()).toMatch(/Pagar Inglês · R\$ (90|50),00/);
  });

  it("a purchase that names no bill is a new expense, as before", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Inglês", 9_000));
    await say("gastei 35 no almoço");
    expect(lastText()).toContain("Saída · R$ 35,00");
  });

  it("answers what is left to pay and how much is left to spend", async () => {
    const t = await linkedUser();
    await t.post("/recurring", fixed("Inglês", 9_000, 28));
    await t.post("/recurring", fixed("Internet", 11_000, 28));
    const inglês = await lineOf(t, "Inglês");
    await t.post(`/month-items/${inglês.id}/advances`, { amountCents: 4_500 });

    await say("o que falta pagar esse mês?");
    expect(lastText()).toContain("Falta pagar R$ 155,00");
    expect(lastText()).toContain("Inglês — R$ 45,00 (pago R$ 45,00 de R$ 90,00)");
    expect(lastText()).toContain("Internet — R$ 110,00");

    const available = await balance(t);
    await say("quanto ainda posso gastar?");
    expect(lastText()).toContain(`Na conta hoje: R$ ${(available / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
    expect(lastText()).toContain("Contas a pagar: R$ 155,00");
  });
});
