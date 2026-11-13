import { describe, expect, it } from "vitest";
import { flattenCategories, suggestCategory } from "./categories";

const tree = [
  { id: "food", name: "Alimentação", kind: "EXPENSE", children: [{ id: "market", name: "Mercado" }, { id: "snacks", name: "Lanches e delivery" }] },
  { id: "transport", name: "Transporte", kind: "EXPENSE", children: [{ id: "uber", name: "Uber e 99" }, { id: "fuel", name: "Combustível" }] },
  { id: "subs", name: "Assinaturas", kind: "EXPENSE", children: [] },
  { id: "debts", name: "Dívidas e empréstimos", kind: "EXPENSE", children: [] },
  { id: "old", name: "Antiga", kind: "EXPENSE", isArchived: true, children: [] },
];
const list = flattenCategories(tree);
const name = (text) => suggestCategory(text, list)?.name ?? null;

describe("suggestCategory", () => {
  it("picks the category from what was typed", () => {
    expect(name("Uber")).toBe("Uber e 99");
    expect(name("99 pop centro")).toBe("Uber e 99");
    expect(name("Pastelândia")).toBe("Lanches e delivery");
    expect(name("iFood")).toBe("Lanches e delivery");
    expect(name("Mercado Guanabara")).toBe("Mercado");
    expect(name("Mercado Livre")).toBe(null); // shopping, and there is no "Compras" here
    expect(name("Spotify")).toBe("Assinaturas");
    expect(name("Posto Shell")).toBe("Combustível");
    expect(name("Pago a Pai")).toBe("Dívidas e empréstimos");
    expect(name("qualquer coisa")).toBe(null);
  });

  it("flattens groups and drops archived ones", () => {
    expect(list.map((c) => c.id)).toEqual(["food", "market", "snacks", "transport", "uber", "fuel", "subs", "debts"]);
  });
});
