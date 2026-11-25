import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { DEMO_MAX_PER_IP, isDemoEmail } from "../../src/shared/constants.js";
import { currentYearMonth } from "../../src/utils/dateUtils.js";
import { ORIGIN, app, createLoggedInUser, resetDatabase } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const openDemo = (agent) => agent.post("/api/v1/auth/demo").set("Origin", ORIGIN).send();
const demoCount = () => prisma.user.count({ where: { demoExpiresAt: { not: null } } });

describe("demonstration accounts", () => {
  it("opens from the login screen for anyone, with months of fictional history", { timeout: 60_000 }, async () => {
    expect((await request(app).get("/api/v1/auth/options")).body.data.demoEnabled).toBe(true);

    const agent = request.agent(app);
    const res = await openDemo(agent);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ demo: true, role: "USER", name: "Júlia Andrade" });
    expect(isDemoEmail(res.body.data.user.email)).toBe(true);

    const me = await agent.get("/api/v1/auth/me");
    expect(me.body.data.user.demo).toBe(true);
    expect(me.body.data.user.startMonth < currentYearMonth()).toBe(true);

    const accounts = await agent.get("/api/v1/accounts");
    expect(accounts.body.data.map((a) => a.name)).toEqual(expect.arrayContaining(["Nubank", "Itaú", "Caju", "Reserva de emergência", "Tesouro Selic"]));

    const { body: wishes } = await agent.get("/api/v1/wishes").expect(200);
    expect(wishes.meta.totals).toMatchObject({ pendingCount: 5, estimatedCount: 5, estimatedCents: 503_950, boughtDifferenceCents: -4_990 });
    const categories = (await agent.get("/api/v1/categories?kind=WISH").expect(200)).body.data;
    const home = categories.find((row) => row.name === "Casa");
    expect(wishes.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Bica para o banheiro", priority: "HIGH", categoryId: home.id, purchasedOn: null }),
      expect.objectContaining({ name: "Tênis de corrida", actualCents: 45_000, paymentMethod: "CREDIT", purchasedOn: expect.any(String) }),
    ]));

    // Closed months: everything with a due date was paid; the salary came in.
    const demo = await prisma.user.findUnique({ where: { email: res.body.data.user.email } });
    const items = await prisma.monthItem.findMany({ where: { userId: demo.id } });
    const past = items.filter((i) => i.month.toISOString().slice(0, 7) < currentYearMonth());
    expect(past.length).toBeGreaterThan(20);
    expect(past.filter((i) => i.dueDate && i.status !== "PAID")).toEqual([]);
    expect(past.some((i) => i.kind === "SALARY" && i.status === "PAID")).toBe(true);
    expect(await prisma.cardPurchase.count({ where: { userId: demo.id } })).toBeGreaterThan(5);

    // Every screen has something to show: debts, a loan, wishes listed days ago, this month's one-offs and an invoice advance.
    const debts = (await agent.get("/api/v1/debts").expect(200)).body;
    expect(debts.meta?.totals ?? debts.data.totals).toBeDefined();
    const debtRows = debts.data.items ?? debts.data;
    expect(debtRows.map((d) => d.person)).toEqual(expect.arrayContaining(["Pedro (irmão)", "Mãe"]));
    expect(debtRows.find((d) => d.person === "Pedro (irmão)")).toMatchObject({ paidInAppCents: 18_000, remainingCents: 18_000 });

    const loans = (await agent.get("/api/v1/loans").expect(200)).body.data;
    const loanRows = loans.items ?? loans;
    expect(loanRows).toHaveLength(1);
    expect(loanRows[0]).toMatchObject({ name: "Empréstimo pessoal" });
    expect(past.some((i) => i.source === "LOAN" && i.status === "PAID")).toBe(true);

    expect(wishes.data.filter((w) => !w.purchasedOn).every((w) => w.addedOn < new Date().toISOString().slice(0, 10))).toBe(true);
    expect(await prisma.accountEntry.count({ where: { userId: demo.id, invoiceItemId: { not: null } } })).toBe(1);
  });

  it("gives each visitor their own copy, and leaving deletes it", { timeout: 90_000 }, async () => {
    const one = request.agent(app);
    const two = request.agent(app);
    const a = (await openDemo(one)).body.data.user;
    const b = (await openDemo(two)).body.data.user;
    expect(a.id).not.toBe(b.id);

    // What one visitor types never shows up for the other.
    await prisma.financialAccount.updateMany({ where: { userId: a.id, name: "Itaú" }, data: { name: "Mexeram aqui" } });
    const names = (await two.get("/api/v1/accounts")).body.data.map((x) => x.name);
    expect(names).not.toContain("Mexeram aqui");

    expect((await one.post("/api/v1/auth/logout").set("Origin", ORIGIN).send()).status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: a.id } })).toBeNull();
    expect(await prisma.monthItem.count({ where: { userId: a.id } })).toBe(0);
    expect((await two.get("/api/v1/auth/me")).status).toBe(200);
  });

  it("stops working when its time is up and is removed when the next demo opens", { timeout: 90_000 }, async () => {
    const agent = request.agent(app);
    const old = (await openDemo(agent)).body.data.user;
    await prisma.user.update({ where: { id: old.id }, data: { demoExpiresAt: new Date(Date.now() - 1000) } });
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);

    await openDemo(request.agent(app));
    expect(await prisma.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await demoCount()).toBe(1);
  });

  it("signs out whoever was signed in on the device, without touching their account", { timeout: 60_000 }, async () => {
    const { agent, user } = await createLoggedInUser();
    expect((await openDemo(agent)).status).toBe(200);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
    expect((await agent.get("/api/v1/auth/me")).body.data.user.demo).toBe(true);
  });

  it("limits how many demos one address opens", { timeout: 120_000 }, async () => {
    for (let i = 0; i < DEMO_MAX_PER_IP; i++) expect((await openDemo(request.agent(app))).status).toBe(200);
    expect((await openDemo(request.agent(app))).status).toBe(429);
  });

  it("cannot be reached with a password and does not allow account settings", { timeout: 60_000 }, async () => {
    const agent = request.agent(app);
    const { email } = (await openDemo(agent)).body.data.user;
    const login = await request(app).post("/api/v1/auth/login").set("Origin", ORIGIN).send({ email, password: "qualquer-coisa-123" });
    expect(login.status).toBe(401);
    const reset = await request(app).post("/api/v1/auth/forgot-password").set("Origin", ORIGIN).send({ email });
    expect(reset.status).toBe(204);
    expect(await prisma.authToken.count()).toBe(0);

    const blocked = [
      agent.put("/api/v1/me/password").set("Origin", ORIGIN).send({ currentPassword: "x", newPassword: "nova-senha-forte-123" }),
      agent.put("/api/v1/me/email").set("Origin", ORIGIN).send({ currentPassword: "x", newEmail: "novo@example.com" }),
      agent.post("/api/v1/me/two-factor/setup").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.delete("/api/v1/me").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.get("/api/v1/admin/users"),
    ];
    const statuses = (await Promise.all(blocked)).map((r) => r.status);
    expect(statuses).toEqual([403, 403, 403, 403, 404]);
    // Using the app itself works.
    expect((await agent.get("/api/v1/accounts")).status).toBe(200);
  });
});
