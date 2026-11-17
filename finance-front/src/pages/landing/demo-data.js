/**
 * Fictional numbers of the landing screens. Every total, percentage and
 * "sobra" is COMPUTED from the rows below, so the screens can never disagree
 * with each other (change a row and every screen follows).
 * Amounts are in cents.
 */

export const brl = (cents) =>
  (cents / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const brlShort = (cents) => Math.round(cents / 100).toLocaleString("pt-BR");
export const pct = (part, whole) => Math.round((part / whole) * 100);

// ── Novembro (the month on screen) ──
export const SALARY = 520000;

export const BILLS = [
  { name: "Aluguel", cents: 140000, paid: true, cat: "Moradia" },
  { name: "Fatura Nubank", cents: 84370, paid: true, cat: "Cartão" },
  { name: "Academia", cents: 9990, paid: true, cat: "Saúde" },
  { name: "Internet", cents: 11000, paid: false, cat: "Moradia" },
  { name: "Conta de luz", cents: 16120, paid: false, cat: "Moradia" },
];

const sum = (list) => list.reduce((s, b) => s + b.cents, 0);

export const MONTH = (() => {
  const billsTotal = sum(BILLS);
  const paidBills = BILLS.filter((b) => b.paid);
  const openBills = BILLS.filter((b) => !b.paid);
  return {
    name: "Novembro",
    income: SALARY,
    billsTotal,
    out: sum(paidBills), // already left the account
    toPay: sum(openBills),
    left: SALARY - billsTotal, // what remains after every bill of the month
    rows: [{ name: "Salário", cents: SALARY, paid: true, income: true }, ...BILLS],
    paidCount: paidBills.length + 1, // + salary received
    rowCount: BILLS.length + 1,
    openBills,
  };
})();

// ── Outubro (closed month, the reports) ──
export const CATEGORIES = [
  { name: "Moradia", cents: 140000, color: "#e8a33d" },
  { name: "Alimentação", cents: 81200, color: "#ff7a4d" },
  { name: "Transporte", cents: 28800, color: "#4fb3c8" },
  { name: "Lazer", cents: 25200, color: "#e070a8" },
  { name: "Saúde", cents: 16400, color: "#3fbfa5" },
];
export const OCT_SPENT = sum(CATEGORIES);

// Spent per closed month (the last one is October = the categories above).
export const HISTORY = [
  { m: "Jun", spent: 338000 },
  { m: "Jul", spent: 312000 },
  { m: "Ago", spent: 374400 },
  { m: "Set", spent: 301000 },
  { m: "Out", spent: OCT_SPENT },
].map((h) => ({ ...h, left: SALARY - h.spent, share: pct(h.spent, SALARY) }));

export const SAVED_TOTAL = HISTORY.reduce((s, h) => s + h.left, 0);

// ── Meu dinheiro ──
export const ACCOUNTS = [
  { name: "Nubank", kind: "Conta principal", cents: 318045, color: "#8a05be" },
  { name: "Itaú", kind: "Conta salário", cents: 41210, color: "#ec7000" },
];
export const SAVINGS = [
  { name: "Reserva · Mercado Pago", cents: 920000, goal: 1560000 },
  { name: "Tesouro Selic", cents: 410050 },
];
export const AVAILABLE = sum(ACCOUNTS);
export const SAVED = sum(SAVINGS);

// ── Telegram ──
const lunch = 3500;
const shoes = 45000;
export const CHAT = [
  { me: true, text: "gastei 35 no almoço" },
  {
    me: false,
    title: `💸 Saída · R$ ${brl(lunch)}`,
    text: "Almoço · Alimentação · Nubank · hoje",
    actions: ["✅ Salvar", "✏️ Corrigir"],
  },
  { me: true, text: "comprei um tênis de 450 em 3x no cartão" },
  {
    me: false,
    text: `💳 3x de R$ ${brl(shoes / 3)} no Nubank, a partir da fatura de dezembro. Salvo!`,
  },
  { me: true, text: "quanto falta pagar esse mês?" },
  {
    me: false,
    text: `📋 Faltam R$ ${brl(MONTH.toPay)}: ${MONTH.openBills.map((b) => `${b.name} (${brl(b.cents)})`).join(" e ")}.`,
  },
];
