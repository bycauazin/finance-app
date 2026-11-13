import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { ORIGIN, createLoggedInUser, resetDatabase, sampleAccount } from "./helpers.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/**
 * Required test #15: a user can never read, change or delete another user's
 * records, even by sending their ids directly.
 */
describe("multi-user isolation", () => {
  it("accounts: other users get 404 for every operation and the record is untouched", async () => {
    const alice = await createLoggedInUser({ name: "Alice" });
    const bob = await createLoggedInUser({ name: "Bob" });

    const created = await alice.agent.post("/api/v1/accounts").set("Origin", ORIGIN).send(sampleAccount());
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    expect((await bob.agent.get(`/api/v1/accounts/${id}`)).status).toBe(404);
    expect(
      (await bob.agent.patch(`/api/v1/accounts/${id}`).set("Origin", ORIGIN).send({ name: "Hacked" })).status,
    ).toBe(404);
    expect((await bob.agent.delete(`/api/v1/accounts/${id}`).set("Origin", ORIGIN)).status).toBe(404);

    const bobList = await bob.agent.get("/api/v1/accounts");
    expect(bobList.body.data).toEqual([]);
    expect(bobList.body.meta.totalBalanceCents).toBe(0);

    const stillThere = await alice.agent.get(`/api/v1/accounts/${id}`);
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.data.name).toBe("Conta corrente");
  });

  it("categories: cannot read, edit, delete or attach subcategories to another user's category", async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();

    const aliceCategories = await alice.agent.get("/api/v1/categories?kind=EXPENSE");
    const aliceCategoryId = aliceCategories.body.data[0].id;

    const bobCategories = await bob.agent.get("/api/v1/categories");
    expect(bobCategories.body.data.map((c) => c.id)).not.toContain(aliceCategoryId);

    expect(
      (await bob.agent.patch(`/api/v1/categories/${aliceCategoryId}`).set("Origin", ORIGIN).send({ name: "X" }))
        .status,
    ).toBe(404);
    expect((await bob.agent.delete(`/api/v1/categories/${aliceCategoryId}`).set("Origin", ORIGIN)).status).toBe(404);

    const sub = await bob.agent
      .post("/api/v1/categories")
      .set("Origin", ORIGIN)
      .send({ kind: "EXPENSE", name: "Infiltrada", color: "#578cff", icon: "tag", parentId: aliceCategoryId });
    expect(sub.status).toBe(404);
  });

  it("the database itself rejects a cross-user parent reference", async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();
    const aliceParent = await prisma.category.findFirstOrThrow({ where: { userId: alice.user.id } });

    // Bypass the service layer entirely: the composite FK (parent_id, user_id) must refuse it.
    await expect(
      prisma.category.create({
        data: { userId: bob.user.id, parentId: aliceParent.id, kind: aliceParent.kind, name: "x", color: "#000000", icon: "tag" },
      }),
    ).rejects.toThrow();
  });

  it("malformed ids are reported as not found", async () => {
    const { agent } = await createLoggedInUser();
    expect((await agent.get("/api/v1/accounts/not-a-uuid")).status).toBe(404);
  });
});
