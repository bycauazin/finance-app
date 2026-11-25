import { describe, expect, it } from "vitest";
import { parseMessage } from "../../src/services/telegram/parser.js";
import { wishList } from "../../src/services/telegram/messages.js";

const today = "2026-11-22";
const cards = [{ id: "card-nu", name: "Nubank" }, { id: "card-inter", name: "Inter" }];
const accounts = [{ id: "acc-nu", name: "Nubank" }, { id: "acc-caixa", name: "Caixa" }];
const parse = (text) => parseMessage(text, { today, cards, accounts });

describe("Telegram parser: entries", () => {
  it.each([
    ["gastei 35 no almoço", { kind: "EXPENSE", amountCents: 3500, description: "Almoço", date: today, method: "account", installments: 1 }],
    ["paguei 22 de uber ontem", { kind: "EXPENSE", amountCents: 2200, description: "Uber", date: "2026-11-21", method: "account" }],
    ["recebi 200 do freela", { kind: "EXTRA_INCOME", amountCents: 20000, description: "Freela", method: "account" }],
    ["mercado 152,90", { kind: "EXPENSE", amountCents: 15290, description: "Mercado" }],
    ["R$ 1.200,50 aluguel", { amountCents: 120050, description: "Aluguel" }],
    ["gastei 12.5 no café", { amountCents: 1250, description: "Café" }],
    ["recebi 2 mil do projeto", { kind: "EXTRA_INCOME", amountCents: 200000, description: "Projeto" }],
    ["farmácia 40 anteontem", { amountCents: 4000, description: "Farmácia", date: "2026-11-20" }],
    ["gasolina 100 dia 20", { amountCents: 10000, description: "Gasolina", date: "2026-11-20" }],
    ["pizza 60 dia 25", { description: "Pizza", date: "2026-10-25" }],
    ["lanche 18 em 05/11", { amountCents: 1800, description: "Lanche", date: "2026-11-05" }],
  ])("%s", (text, expected) => {
    expect(parse(text)).toMatchObject({ type: "entry", ...expected });
  });

  it("card purchase in installments, with the card named", () => {
    expect(parse("comprei um tênis de 450 em 3x no nubank")).toMatchObject({
      type: "entry", kind: "EXPENSE", amountCents: 45000, description: "Tênis", method: "card", cardId: "card-nu", installments: 3,
    });
  });

  it("card purchase without naming the card", () => {
    expect(parse("fone 200 no cartão")).toMatchObject({ method: "card", cardId: null, installments: 1, description: "Fone" });
    expect(parse("geladeira 3000 parcelado em 10")).toMatchObject({ method: "card", installments: 10, amountCents: 300000 });
    expect(parse("mouse 120 em 12 vezes")).toMatchObject({ method: "card", installments: 12, amountCents: 12000 });
  });

  it("pix from a named account is not the card with the same name", () => {
    expect(parse("gastei 50 no mercado no pix do nubank")).toMatchObject({ method: "account", accountId: "acc-nu", cardId: null, description: "Mercado" });
    expect(parse("padaria 15 no débito da caixa")).toMatchObject({ method: "account", accountId: "acc-caixa", description: "Padaria" });
  });

  it("numbers inside names are not amounts", () => {
    expect(parse("99pop 23")).toMatchObject({ amountCents: 2300 });
  });

  it("asks again when only the amount is there", () => {
    expect(parse("gastei 35")).toMatchObject({ type: "unknown", reason: "no_description", amountCents: 3500 });
  });
});

describe("Telegram parser: questions", () => {
  it.each([
    ["quanto gastei hoje?", "spent_on"],
    ["/hoje", "spent_on"],
    ["gastos de hoje", "spent_on"],
    ["quanto entrou hoje", "income_on"],
    ["/entradas", "income_on"],
    ["saldo", "balance"],
    ["/saldo", "balance"],
    ["qual meu saldo?", "balance"],
    ["quanto tenho", "balance"],
    ["/ajuda", "help"],
    ["Quanto eu gastei hoje?", "spent_on"],
    ["o que gastei hoje", "spent_on"],
    ["meus gastos de hoje", "spent_on"],
    ["quanto saiu hoje?", "spent_on"],
    ["hoje eu gastei quanto?", "spent_on"],
    ["gastos do dia", "spent_on"],
    ["Quanto entrou hoje?", "income_on"],
    ["o que entrou hoje", "income_on"],
    ["recebi alguma coisa hoje?", "income_on"],
    ["entradas do dia", "income_on"],
    ["Qual o saldo da minha conta?", "balance"],
    ["saldo das contas", "balance"],
    ["me mostra os saldos", "balance"],
    ["quanto tem na conta?", "balance"],
    ["quanto de dinheiro eu tenho", "balance"],
    ["como funciona?", "help"],
    ["minhas faturas", "invoices"],
    ["qual o valor da minha fatura?", "invoices"],
    ["o que falta pagar esse mês?", "to_pay"],
    ["quais contas faltam pagar", "to_pay"],
    ["contas a pagar", "to_pay"],
    ["próximos vencimentos", "to_pay"],
    ["quanto ainda posso gastar?", "can_spend"],
    ["quanto sobra esse mês", "can_spend"],
    ["como tá meu mês?", "can_spend"],
    ["o que você faz?", "help"],
  ])("%s", (text, query) => {
    expect(parse(text)).toMatchObject({ type: "query", query });
  });

  it.each([
    ["Quanto gastei ontem?", "spent_on", "2026-11-21"],
    ["quanto eu gastei hoje", "spent_on", today],
    ["o que gastei anteontem", "spent_on", "2026-11-20"],
    ["quanto gastei dia 15?", "spent_on", "2026-11-15"],
    ["gastos do dia 25", "spent_on", "2026-10-25"],
    ["quanto gastei em 10/11", "spent_on", "2026-11-10"],
    ["quanto entrou ontem?", "income_on", "2026-11-21"],
    ["/hoje", "spent_on", today],
  ])("%s → the day asked about", (text, query, date) => {
    expect(parse(text)).toEqual({ type: "query", query, date });
  });

  it("anything else is unknown", () => {
    expect(parse("bom dia")).toEqual({ type: "unknown", reason: "no_amount" });
    expect(parse("   ")).toEqual({ type: "unknown", reason: "empty" });
  });
});

describe("Telegram parser: money in", () => {
  it.each([
    ["vendi um fone por 50", "Venda de fone", 5000],
    ["me pagaram 120 do bico", "Bico", 12000],
    ["estorno de 40 da shopee", "Estorno shopee", 4000],
    ["reembolso 80 do uber", "Reembolso uber", 8000],
  ])("%s", (text, description, amountCents) => {
    expect(parse(text)).toMatchObject({ type: "entry", kind: "EXTRA_INCOME", description, amountCents });
  });

  it("a pix sent to someone is money out", () => {
    expect(parse("pix de 300 pra minha mãe")).toMatchObject({ kind: "EXPENSE" });
  });
});

describe("Telegram parser: likely typos", () => {
  it.each(["gatei 35 no amoço", "almoço 35 no catão", "recibi 200 do freela", "gastie 20 uber"])("%s is marked suspect", (text) => {
    expect(parse(text)).toMatchObject({ type: "entry", suspect: true });
  });

  it("a long leftover is suspect too", () => {
    expect(parse("comprei pao leite e manteiga na padaria 25")).toMatchObject({ suspect: true });
  });

  it.each(["gastei 35 no almoço", "carro 300 oficina", "padaria 15", "tênis 450 em 3x no nubank"])("%s is not suspect", (text) => {
    expect(parse(text)).toMatchObject({ type: "entry", suspect: false });
  });
});

describe("Telegram parser: spending of a month", () => {
  it.each([
    ["quanto gastei no mês com avulsos", { month: "2026-11", filter: "one_off" }],
    ["quanto gastei esse mês?", { month: "2026-11", filter: null }],
    ["quanto gastei com avulsos", { month: "2026-11", filter: "one_off" }],
    ["gastos de outubro no cartão", { month: "2026-10", filter: "card" }],
    ["quanto gastei mês passado", { month: "2026-10", filter: null }],
    ["quanto gastei em dezembro", { month: "2025-12", filter: null }],
    ["quais contas paguei esse mês", { month: "2026-11", filter: "bills" }],
    ["/mes", { month: "2026-11", filter: null }],
  ])("%s", (text, expected) => {
    expect(parse(text)).toEqual({ type: "query", query: "spent_month", ...expected });
  });

  it("a day or 'posso gastar' is still its own question", () => {
    expect(parse("quanto gastei hoje")).toMatchObject({ query: "spent_on" });
    expect(parse("quanto posso gastar esse mês")).toMatchObject({ query: "can_spend" });
    expect(parse("gastei 30 no mercado esse mês")).toMatchObject({ type: "entry", amountCents: 3000 });
  });
});

describe("Telegram parser: wish list", () => {
  it.each([
    ["listar lista de desejos", null],
    ["mostrar lista de desejos", null],
    ["Lista de desejos", null],
    ["meus desejos", null],
    ["quais são os meus desejos?", null],
    ["/desejos", null],
    ["lista de desejos prioridade alta", "HIGH"],
    ["desejos de prioridade média", "MEDIUM"],
  ])("%s → the list", (text, priority) => {
    expect(parse(text)).toEqual({ type: "query", query: "wishes", priority });
  });

  it("adding one still adds", () => {
    expect(parse("lista de desejos: alexa 350")).toMatchObject({ type: "wish", name: "Alexa", estimatedCents: 35000 });
  });

  it.each([
    ["colocar na lista de desejos escova eletrica com valor estimado de 30 reais", "Escova eletrica", 3000],
    ["por favor, coloque uma escova elétrica na minha lista de desejos", "Escova elétrica", null],
    ["inclua iPhone 15 na lista de desejos com preço estimado de R$ 3.000,50.", "IPhone 15", 300050],
    ["adicionar à lista de desejos: um livro com estimativa de 20 reais.", "Livro", 2000],
  ])("%s → adds a wish", (text, name, estimatedCents) => {
    expect(parse(text)).toEqual({ type: "wish", name, estimatedCents });
  });

  it("an expense that talks about the wish list is left for the AI to check", () => {
    expect(parse("anota pra lista escova eletrica 30 reais")).toMatchObject({ type: "entry", suspect: true });
    expect(parse("desejo escova 30")).toMatchObject({ type: "entry", suspect: true });
    expect(parse("almoço 30")).toMatchObject({ type: "entry", suspect: false });
  });

  it("a purchase already made still goes to expenses", () => {
    expect(parse("comprei escova elétrica por 30 reais")).toMatchObject({ type: "entry", kind: "EXPENSE", amountCents: 3000 });
  });

  it("the answer shows the pending ones and the sum of the estimates", () => {
    const items = [
      { name: "PS5", priority: "HIGH", estimatedCents: 400000, purchasedOn: null },
      { name: "Alexa", priority: "MEDIUM", estimatedCents: 35000, purchasedOn: null },
      { name: "Livro", priority: "HIGH", estimatedCents: null, purchasedOn: null },
      { name: "Tênis", priority: "HIGH", estimatedCents: 50000, purchasedOn: "2026-11-01" },
    ];
    expect(wishList(items)).toContain("3 itens · R$ 4.350,00");
    expect(wishList(items, "HIGH")).toContain("(prioridade alta): 2 itens · R$ 4.000,00");
    expect(wishList(items, "LOW")).toContain("Nenhum desejo de prioridade baixa");
  });
});

describe("Telegram parser: more questions", () => {
  it.each([
    ["o que da lista dá pra comprar?", "wishes_fit"],
    ["algum desejo cabe na sobra?", "wishes_fit"],
    ["posso comprar algo da lista de desejos?", "wishes_fit"],
    ["minhas contas fixas", "fixed_bills"],
    ["quais assinaturas eu tenho", "fixed_bills"],
    ["quanto eu devo?", "debts"],
    ["minhas dívidas", "debts"],
    ["quanto falta do empréstimo", "debts"],
  ])("%s", (text, query) => {
    expect(parse(text)).toEqual({ type: "query", query });
  });

  it.each([
    ["quanto recebi esse mês?", "2026-11"],
    ["entradas de outubro", "2026-10"],
    ["quanto entrou mês passado", "2026-10"],
  ])("%s → income of the month", (text, month) => {
    expect(parse(text)).toEqual({ type: "query", query: "income_month", month });
  });

  it("paying a loan is not a question", () => {
    expect(parse("paguei o empréstimo")).toEqual({ type: "unknown", reason: "no_amount" });
    expect(parse("quanto gastei com contas fixas esse mês")).toMatchObject({ query: "spent_month", filter: "bills" });
  });
});
