import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Fake Telegram API and a fake AI (no network, no cost): the tests check what the bot does with each answer.
const sent = vi.hoisted(() => []);
const ai = vi.hoisted(() => ({ calls: [], next: null }));

vi.mock("../../src/services/telegram/telegramApi.js", () => {
  const record = (type) => async (...args) => {
    sent.push({ type, args });
    return { message_id: 1 };
  };
  return { telegramApi: { sendMessage: record("send"), editMessage: record("edit"), answerCallback: record("answer") } };
});

vi.mock("../../src/services/telegram/ai.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    aiEnabled: () => true,
    interpret: async (text, ctx) => {
      ai.calls.push(text);
      return ai.next ? real.toParsed(ai.next, ctx) : null;
    },
  };
});

const { prisma } = await import("../../src/database/prisma.js");
const { todayIn } = await import("../../src/utils/dateUtils.js");
const { ORIGIN, app, createLoggedInUser, resetDatabase, sampleAccount } = await import("./helpers.js");

const CHAT = 777_000_222;
let updateId = 1;
const hook = (update) => request(app).post("/api/telegram/webhook").set("X-Telegram-Bot-Api-Secret-Token", process.env.TELEGRAM_WEBHOOK_SECRET).send({ update_id: updateId++, ...update });
const say = (text) => hook({ message: { message_id: updateId, chat: { id: CHAT, type: "private" }, from: { id: CHAT }, text } });
const tap = (data) => hook({ callback_query: { id: `cb${updateId}`, data, message: { message_id: 9, chat: { id: CHAT, type: "private" } } } });
const last = () => [...sent].reverse().find((s) => s.type === "send" || s.type === "edit");
const lastText = () => (last().type === "send" ? last().args[1] : last().args[2]);
const lastButtons = () => (last().type === "send" ? last().args[2] : last().args[3]) ?? [];
const buttonData = (prefix) => lastButtons().flat().find((b) => b.data.startsWith(prefix))?.data;

const reading = (o = {}) => ({
  intent: "entry", kind: "EXPENSE", amount_reais: 35, description: "Almoço", date: todayIn(),
  method: "account", card_name: null, account_name: null, installments: 1, ...o,
});

beforeEach(async () => {
  sent.length = 0;
  ai.calls.length = 0;
  ai.next = null;
  await resetDatabase();
});
afterAll(() => prisma.$disconnect());

async function linked() {
  const ctx = await createLoggedInUser({ name: "Cauã" });
  await ctx.agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount({ initialBalanceDate: "2026-01-01" }));
  const { url } = (await ctx.agent.post("/api/v1/telegram/link").set("Origin", ORIGIN).send({})).body.data;
  await say(`/start ${url.split("start=")[1]}`);
  return ctx;
}

describe("Telegram bot with the AI fallback", () => {
  it("well-written messages never reach the AI", async () => {
    await linked();
    await say("gastei 35 no almoço");
    await say("/saldo");
    expect(ai.calls).toEqual([]);
    expect(lastButtons().flat().some((b) => b.text.includes("Não é isso"))).toBe(false); // /saldo has no buttons
  });

  it("what the rules do not understand goes to the AI, shown with the 🤖 mark, saved only on Salvar", async () => {
    await linked();
    ai.next = reading({ amount_reais: 35, description: "Almoço" });
    await say("trinta e cinco conto no almoço");
    expect(ai.calls).toEqual(["trinta e cinco conto no almoço"]);
    expect(lastText()).toContain("Entendi com ajuda da IA");
    expect(lastText()).toContain("Saída · R$ 35,00");
    expect(await prisma.monthItem.count({ where: { source: "ONE_OFF" } })).toBe(0);
    await tap(buttonData("save:"));
    expect(await prisma.monthItem.findFirst({ where: { source: "ONE_OFF" } })).toMatchObject({ name: "Almoço", amountCents: 3500, status: "PAID" });
  });

  it("a likely typo goes to the AI first", async () => {
    await linked();
    ai.next = reading({ description: "Almoço" });
    await say("gatei 35 no amoço");
    expect(ai.calls).toHaveLength(1);
    expect(lastText()).toContain("Almoço");
    expect(lastText()).not.toContain("Gatei");
  });

  it("when the AI fails on a typo, the rules' reading still shows (with the button to try again)", async () => {
    await linked();
    ai.next = null;
    await say("gatei 35 no amoço");
    expect(lastText()).toContain("Saída · R$ 35,00");
    expect(buttonData("ai:")).toBeDefined();
  });

  it("when nobody understands, says how to write it", async () => {
    await linked();
    await say("blá blá");
    expect(ai.calls).toHaveLength(1);
    expect(lastText()).toContain("Não entendi");
  });

  it("'Não é isso' asks the AI to read the original message again", async () => {
    await linked();
    await say("vendi minha bike por 300");
    expect(lastText()).toContain("Saída · R$ 300,00"); // the rules read it as an expense
    ai.next = reading({ kind: "EXTRA_INCOME", amount_reais: 300, description: "Venda da bike" });
    await tap(buttonData("ai:"));
    expect(ai.calls).toEqual(["vendi minha bike por 300"]);
    expect(lastText()).toContain("Entrada · R$ 300,00");
    expect(lastText()).toContain("Venda da bike");
    expect(buttonData("ai:")).toBeUndefined(); // no second AI round
    await tap(buttonData("save:"));
    expect(await prisma.monthItem.findFirst({ where: { kind: "EXTRA_INCOME" } })).toMatchObject({ name: "Venda da bike", amountCents: 30_000 });
  });

  it("the AI can answer questions too", async () => {
    await linked();
    ai.next = reading({ intent: "balance" });
    await say("qnto q eu tenho na conta");
    expect(lastText()).toContain("Disponível");
  });

  it("stops asking the AI past the hourly limit", async () => {
    await linked();
    for (let i = 0; i < 21; i++) await say("blá blá");
    expect(ai.calls).toHaveLength(20);
    expect(lastText()).toContain("usou bastante a IA");
  });
});
