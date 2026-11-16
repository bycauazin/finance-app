import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { DEMO_EMAIL } from "../../src/shared/constants.js";
import UserService from "../../src/services/UserService.js";
import { currentYearMonth } from "../../src/utils/dateUtils.js";
import { ORIGIN, app, createLoggedInUser, resetDatabase } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function signedInAdmin() {
  const credentials = { email: "admin@example.com", name: "Admin", password: "senha-super-segura-123" };
  await UserService.create({ ...credentials, role: "ADMIN" });
  const agent = request.agent(app);
  expect((await agent.post("/api/v1/auth/login").set("Origin", ORIGIN).send(credentials)).status).toBe(200);
  return { agent, credentials };
}

const openDemo = (agent) => agent.post("/api/v1/me/demo").set("Origin", ORIGIN).send();

describe("demonstration account", () => {
  it("is opened by an admin, with months of fictional history, and ends the admin session on that device", { timeout: 60_000 }, async () => {
    const { agent } = await signedInAdmin();
    const res = await openDemo(agent);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: DEMO_EMAIL, demo: true, role: "USER" });

    // The same browser is now in the demo account.
    const me = await agent.get("/api/v1/auth/me");
    expect(me.body.data.user.demo).toBe(true);
    expect(me.body.data.user.startMonth < currentYearMonth()).toBe(true);
    // The admin session on this device is gone.
    const admin = await prisma.user.findUnique({ where: { email: "admin@example.com" } });
    expect(await prisma.session.count({ where: { userId: admin.id } })).toBe(0);

    const accounts = await agent.get("/api/v1/accounts");
    expect(accounts.body.data.map((a) => a.name)).toEqual(expect.arrayContaining(["Nubank", "Itaú", "Caju", "Reserva de emergência", "Tesouro Selic"]));
    const lastMonth = (await agent.get("/api/v1/months").query({ from: currentYearMonth(), to: currentYearMonth() })).status;
    expect(lastMonth).toBe(200);

    // Closed months: everything with a due date was paid; the salary came in.
    const demo = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
    const items = await prisma.monthItem.findMany({ where: { userId: demo.id } });
    const past = items.filter((i) => i.month.toISOString().slice(0, 7) < currentYearMonth());
    expect(past.length).toBeGreaterThan(20);
    expect(past.filter((i) => i.dueDate && i.status !== "PAID")).toEqual([]);
    expect(past.some((i) => i.kind === "SALARY" && i.status === "PAID")).toBe(true);
    expect(await prisma.cardPurchase.count({ where: { userId: demo.id } })).toBeGreaterThan(5);
  });

  it("is rebuilt from scratch each time (nothing piles up)", { timeout: 90_000 }, async () => {
    const { agent, credentials } = await signedInAdmin();
    await openDemo(agent);
    const demo = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
    const counts = async (userId) => [await prisma.monthItem.count({ where: { userId } }), await prisma.accountEntry.count({ where: { userId } })];
    const first = await counts(demo.id);
    // Something typed during a presentation…
    await prisma.financialAccount.updateMany({ where: { userId: demo.id, name: "Itaú" }, data: { name: "Mexeram aqui" } });

    expect((await agent.post("/api/v1/auth/login").set("Origin", ORIGIN).send(credentials)).status).toBe(200);
    await openDemo(agent);
    const again = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
    expect(again.id).not.toBe(demo.id);
    expect(await counts(again.id)).toEqual(first);
    expect(await prisma.financialAccount.count({ where: { name: "Mexeram aqui" } })).toBe(0);
    expect(await prisma.user.count({ where: { email: DEMO_EMAIL } })).toBe(1);
  });

  it("is hidden from regular users and cannot be reached with a password", { timeout: 60_000 }, async () => {
    const { agent } = await createLoggedInUser();
    expect((await openDemo(agent)).status).toBe(404);

    const admin = await signedInAdmin();
    await openDemo(admin.agent);
    const login = await request(app).post("/api/v1/auth/login").set("Origin", ORIGIN).send({ email: DEMO_EMAIL, password: "qualquer-coisa-123" });
    expect(login.status).toBe(401);
    const reset = await request(app).post("/api/v1/auth/forgot-password").set("Origin", ORIGIN).send({ email: DEMO_EMAIL });
    expect(reset.status).toBe(204);
    expect(await prisma.authToken.count()).toBe(0);
  });

  it("does not allow account settings inside the demo", { timeout: 60_000 }, async () => {
    const { agent } = await signedInAdmin();
    await openDemo(agent);
    const blocked = [
      agent.put("/api/v1/me/password").set("Origin", ORIGIN).send({ currentPassword: "x", newPassword: "nova-senha-forte-123" }),
      agent.put("/api/v1/me/email").set("Origin", ORIGIN).send({ currentPassword: "x", newEmail: "novo@example.com" }),
      agent.post("/api/v1/me/two-factor/setup").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.delete("/api/v1/me").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.post("/api/v1/me/demo").set("Origin", ORIGIN).send(),
    ];
    const statuses = (await Promise.all(blocked)).map((r) => r.status);
    expect(statuses).toEqual([403, 403, 403, 403, 404]);
    // Using the app itself works.
    expect((await agent.get("/api/v1/accounts")).status).toBe(200);
  });
});
