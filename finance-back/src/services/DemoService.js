import { randomBytes } from "node:crypto";
import UserDao from "../daos/UserDao.js";
import WishDao from "../daos/WishDao.js";
import { DEMO_EMAIL_DOMAIN, DEMO_LIFETIME_HOURS, DEMO_MAX_ACCOUNTS, DEMO_NAME } from "../shared/constants.js";
import { addMonthsToYearMonth, currentYearMonth, dueDateIn, monthRange, todayIn } from "../utils/dateUtils.js";
import AccountService from "./AccountService.js";
import CardService from "./CardService.js";
import CategoryService from "./CategoryService.js";
import DebtService from "./DebtService.js";
import LoanService from "./LoanService.js";
import logger from "./logger.js";
import MonthService from "./MonthService.js";
import RecurringService from "./RecurringService.js";
import UserService from "./UserService.js";
import WishService from "./WishService.js";

/** How many closed months the demo shows before the current one. */
const HISTORY_MONTHS = 3;

const RUNNING_SHOES = "Tênis de corrida";

/** Card purchases by month offset (0 = current month): [day, description, cents, installments, category, icon, color]. */
const PURCHASES = {
  [-3]: [
    [8, "Restaurante japonês", 12_850, 1, "Lanches e delivery", "utensils", "#e0843c"],
    [14, "iFood", 6_790, 1, "Lanches e delivery", "utensils", "#e0843c"],
    [20, "Celular novo", 240_000, 10, "Compras", "smartphone", "#d16570"],
    [22, "Uber", 3_420, 1, "Uber e 99", "car", "#4fb3c8"],
  ],
  [-2]: [
    [6, RUNNING_SHOES, 45_000, 3, "Compras", "shopping-bag", "#d16570"],
    [11, "iFood", 8_940, 1, "Lanches e delivery", "utensils", "#e0843c"],
    [18, "Uber", 2_860, 1, "Uber e 99", "car", "#4fb3c8"],
    [25, "Cinema", 7_200, 1, "Lazer", "party-popper", "#d16570"],
  ],
  [-1]: [
    [9, "iFood", 5_490, 1, "Lanches e delivery", "utensils", "#e0843c"],
    [16, "Farmácia", 6_380, 1, "Saúde", "heart-pulse", "#2ba39a"],
    [19, "Show", 18_000, 1, "Lazer", "party-popper", "#d16570"],
    [27, "Uber", 4_150, 1, "Uber e 99", "car", "#4fb3c8"],
  ],
  0: [
    [3, "iFood", 7_290, 1, "Lanches e delivery", "utensils", "#e0843c"],
    [8, "Uber", 2_510, 1, "Uber e 99", "car", "#4fb3c8"],
    [12, "Presente de aniversário", 15_000, 1, "Família", "gift", "#c98a5a"],
  ],
};

/** daysAgo: how long it has been on the list ("na lista há N dias"). */
const PLANNED_WISHES = [
  { name: "Bica para o banheiro", categoryName: "Casa", priority: "HIGH", estimatedCents: 12_990, daysAgo: 9 },
  { name: "Armário de banheiro com espelho", categoryName: "Casa", priority: "HIGH", estimatedCents: 45_990, daysAgo: 23 },
  { name: "Saco de pancadas", categoryName: "Esporte", priority: "MEDIUM", estimatedCents: 34_990, daysAgo: 41 },
  { name: "Alexa", categoryName: "Tecnologia", priority: "LOW", estimatedCents: 29_990, daysAgo: 58 },
  { name: "PS5", categoryName: "Lazer", priority: "LOW", estimatedCents: 379_990, daysAgo: 80 },
];

/** One-off expenses from the main account in the current month (the "Saídas avulsas"): [day, name, cents, category, icon, color]. */
const ONE_OFFS = [
  [2, "Padaria", 1_850, "Lanches e delivery", "utensils", "#e0843c"],
  [9, "Cabeleireiro", 6_000, "Compras", "shopping-bag", "#d16570"],
  [15, "Presente da Bia", 8_990, "Família", "gift", "#c98a5a"],
  [21, "Farmácia", 3_470, "Saúde", "heart-pulse", "#2ba39a"],
];

/** Market paid with the meal benefit card (Caju), by month offset: [day, cents]. */
const MARKET = { [-3]: [[4, 31_240], [19, 18_790]], [-2]: [[3, 28_910], [17, 21_350]], [-1]: [[5, 33_480], [21, 16_220]], 0: [[6, 26_420]] };

/** The electricity bill changes every month. */
const POWER_BILL = { [-3]: 15_890, [-2]: 17_240, [-1]: 16_120 };

/**
 * Demonstration accounts: a fictional person with a few months of history, so
 * anyone can try the app from the login screen without signing up. Each
 * visitor gets their own copy (nobody sees what another visitor typed), built
 * through the same services as the real app so every rule holds. A copy is
 * deleted when the visitor leaves it or after DEMO_LIFETIME_HOURS.
 */
class DemoService {
  isDemo(user) {
    return Boolean(user?.demoExpiresAt);
  }

  /** Deletes the demo if `user` is one (leaving it: nothing of it is kept). */
  async discard(user) {
    if (!this.isDemo(user)) return;
    await UserDao.deleteById(user.id).catch(() => {}); // already gone: fine
  }

  /** Builds a new demo account. Returns `{ userId, expiresAt }`. */
  async create() {
    const started = Date.now();
    const pruned = await UserDao.pruneDemos(DEMO_MAX_ACCOUNTS - 1);
    if (pruned) logger.info("Old demo accounts removed", { count: pruned });
    const expiresAt = new Date(Date.now() + DEMO_LIFETIME_HOURS * 3_600_000);
    const email = `demo-${randomBytes(9).toString("base64url").toLowerCase()}@${DEMO_EMAIL_DOMAIN}`;
    try {
      const userId = await this.build(email, expiresAt);
      logger.info("Demo account created", { ms: Date.now() - started });
      return { userId, expiresAt };
    } catch (error) {
      // Half-built: remove it rather than leave a broken demo behind.
      const partial = await UserDao.findByEmail(email).catch(() => null);
      if (partial) await UserDao.deleteById(partial.id).catch(() => {});
      throw error;
    }
  }

  /** The fictional person, month by month. Returns the user id. */
  async build(email, expiresAt) {
    const current = currentYearMonth();
    const today = todayIn();
    const first = addMonthsToYearMonth(current, -HISTORY_MONTHS);
    const firstDay = `${first}-01`;
    const offsetOf = (ym) => monthRange(ym, current).length - 1;
    const dateIn = (ym, day) => dueDateIn(ym, day);
    const happened = (date) => date <= today;

    const { id: userId } = await UserService.create({ email, name: DEMO_NAME, password: randomBytes(32).toString("base64url"), demoExpiresAt: expiresAt });
    // Started using the app a few months ago (reports begin there), onboarding done.
    await UserDao.updateById(userId, { createdAt: new Date(`${firstDay}T12:00:00Z`), onboardingCompletedAt: new Date() });

    const category = async (kind, name) => CategoryService.findIdByName(userId, kind, name);
    const [salary, freelance, market, delivery, rides, home, bills, health, education, leisure, subscriptions, shopping, family] = await Promise.all([
      category("INCOME", "Salário"),
      category("INCOME", "Freelancer"),
      category("EXPENSE", "Mercado"),
      category("EXPENSE", "Lanches e delivery"),
      category("EXPENSE", "Uber e 99"),
      category("EXPENSE", "Moradia"),
      category("EXPENSE", "Contas da casa"),
      category("EXPENSE", "Saúde"),
      category("EXPENSE", "Educação"),
      category("EXPENSE", "Lazer"),
      category("EXPENSE", "Assinaturas"),
      category("EXPENSE", "Compras"),
      category("EXPENSE", "Família"),
    ]);
    const purchaseCategory = { "Lanches e delivery": delivery, Compras: shopping, "Uber e 99": rides, Lazer: leisure, Saúde: health, Família: family };

    // ───── Money ─────
    const account = (input) => AccountService.create(userId, { initialBalanceDate: firstDay, ...input });
    const main = await account({ name: "Nubank", institution: "Nubank", type: "CHECKING", initialBalanceCents: 210_000, color: "#8a05be", icon: "landmark", isPrimary: true });
    const second = await account({ name: "Itaú", institution: "Itaú", type: "CHECKING", initialBalanceCents: 65_000, color: "#ec7000", icon: "landmark" });
    const benefit = await account({ name: "Caju", institution: "Caju", type: "BENEFIT", initialBalanceCents: 0, color: "#f25c54", icon: "utensils" });
    const reserve = await account({ name: "Reserva de emergência", type: "EMERGENCY_RESERVE", initialBalanceCents: 480_000, color: "#4f9d7e", icon: "piggy-bank" });
    await account({ name: "Tesouro Selic", type: "INVESTMENT", initialBalanceCents: 350_000, color: "#5b8fd1", icon: "trending-up" });

    const card = await CardService.create(userId, { name: "Nubank", icon: "credit-card", color: "#8a05be", closingDay: 3, dueDay: 10, limitCents: 500_000, startMonth: first });

    // ───── Fixed bills, salary and card subscriptions ─────
    const fixed = (input) => RecurringService.create(userId, { startMonth: first, ...input });
    await fixed({ kind: "SALARY", name: "Salário", amountCents: 520_000, dayOfMonth: 5, icon: "briefcase", color: "#4f9d7e", categoryId: salary });
    await fixed({ kind: "EXPENSE", name: "Aluguel", amountCents: 140_000, dayOfMonth: 10, icon: "house", color: "#c77d4f", categoryId: home });
    await fixed({ kind: "EXPENSE", name: "Academia", amountCents: 9_990, dayOfMonth: 7, icon: "dumbbell", color: "#2ba39a", categoryId: health });
    await fixed({ kind: "EXPENSE", name: "Faculdade", amountCents: 39_000, dayOfMonth: 12, icon: "graduation-cap", color: "#7b8cde", categoryId: education });
    await fixed({ kind: "EXPENSE", name: "Internet", amountCents: 11_000, dayOfMonth: 15, icon: "wifi", color: "#d4a03f", categoryId: bills });
    await fixed({ kind: "EXPENSE", name: "Conta de luz", amountCents: 16_000, dayOfMonth: 20, icon: "lightbulb", color: "#d4a03f", categoryId: bills });
    await fixed({ kind: "EXPENSE", name: "Netflix", amountCents: 4_490, dayOfMonth: 12, icon: "tv", color: "#4fa3a3", categoryId: subscriptions, cardId: card.id });
    await fixed({ kind: "EXPENSE", name: "Spotify", amountCents: 2_190, dayOfMonth: 12, icon: "music", color: "#4fa3a3", categoryId: subscriptions, cardId: card.id });

    const listedAt = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000);
    for (const { categoryName, daysAgo, ...wish } of PLANNED_WISHES) {
      const { id } = await WishService.create(userId, { ...wish, categoryId: await category("WISH", categoryName) });
      await WishDao.updateOwned(userId, id, { createdAt: listedAt(daysAgo) });
    }
    const shoes = await WishService.create(userId, {
      name: RUNNING_SHOES, categoryId: await category("WISH", "Esporte"), priority: "MEDIUM", estimatedCents: 49_990,
    });
    // On the list a while before it was bought (two months ago).
    await WishDao.updateOwned(userId, shoes.id, { createdAt: new Date(`${firstDay}T12:00:00Z`) });

    // ───── A personal loan (installments are paid month by month below) ─────
    await LoanService.create(userId, {
      name: "Empréstimo pessoal", icon: "landmark", color: "#7b8cde", principalCents: 300_000, installmentCents: 29_500, installmentCount: 12,
      firstMonth: addMonthsToYearMonth(first, 1), dueDay: 15, received: { accountId: main.id, date: dateIn(first, 2) },
      notes: "Para a entrada da moto.",
    });

    // ───── Card purchases (all before any invoice is paid) ─────
    for (const ym of monthRange(first, current)) {
      for (const [day, description, totalCents, installmentCount, cat, icon, color] of PURCHASES[-offsetOf(ym)] ?? []) {
        const purchaseDate = dateIn(ym, day);
        if (!happened(purchaseDate)) continue;
        await CardService.createPurchase(userId, card.id, {
          description, totalCents, installmentCount, purchaseDate, icon, color, categoryId: purchaseCategory[cat],
          wishId: description === RUNNING_SHOES ? shoes.id : undefined,
        });
      }
    }

    // ───── Month by month: benefit, savings, market, payments ─────
    for (const ym of monthRange(first, current)) {
      const offset = -offsetOf(ym);
      const credit = dateIn(ym, 1);
      if (happened(credit)) await AccountService.creditBenefit(userId, benefit.id, { amountCents: 80_000, date: credit });

      for (const [day, cents] of MARKET[offset] ?? []) {
        const date = dateIn(ym, day);
        if (!happened(date)) continue;
        await MonthService.createItem(userId, ym, {
          kind: "EXPENSE",
          name: "Mercado",
          amountCents: cents,
          dueDate: date,
          icon: "shopping-cart",
          color: "#6cae5a",
          categoryId: market,
          paid: true,
          paidAt: date,
          accountId: benefit.id,
        });
      }
      if (offset === -1) {
        const date = dateIn(ym, 18);
        await MonthService.createItem(userId, ym, { kind: "EXTRA_INCOME", name: "Freela de site", amountCents: 90_000, dueDate: date, icon: "laptop", color: "#578cff", categoryId: freelance, paid: true, paidAt: date, accountId: second.id });
      }
      if (offset === -2) {
        const date = dateIn(ym, 14);
        await MonthService.createItem(userId, ym, { kind: "EXPENSE", name: "Dentista", amountCents: 25_000, dueDate: date, icon: "heart-pulse", color: "#2ba39a", categoryId: health, paid: true, paidAt: date, accountId: main.id });
      }

      const { items } = await MonthService.get(userId, ym);
      for (const item of items) {
        if (item.status !== "PENDING" || !item.dueDate) continue;
        // One bill paid a few days late, so "Pontualidade" has something to show.
        const late = offset === -2 && item.name === "Conta de luz";
        const paidAt = late ? dateIn(ym, 23) : item.dueDate;
        if (!happened(paidAt)) continue;
        const amountCents = item.name === "Conta de luz" ? POWER_BILL[offset] : undefined;
        await MonthService.pay(userId, item.id, { paidAt, accountId: main.id, ...(amountCents ? { amountCents } : {}) });
      }

      const saved = dateIn(ym, 6);
      if (offset < 0 && happened(saved)) {
        await AccountService.transfer(userId, { fromAccountId: main.id, toAccountId: reserve.id, amountCents: 50_000, date: saved, description: "Guardar na reserva" });
      }
    }

    // ───── This month: one-off expenses from the account ─────
    for (const [day, name, amountCents, cat, icon, color] of ONE_OFFS) {
      const date = dateIn(current, day);
      if (!happened(date)) continue;
      await MonthService.createItem(userId, current, { kind: "EXPENSE", name, amountCents, dueDate: date, icon, color, categoryId: purchaseCategory[cat], paid: true, paidAt: date, accountId: main.id });
    }

    // ───── Money owed to people: one half paid, one paid outside the app ─────
    const brother = await DebtService.create(userId, { person: "Pedro (irmão)", description: "Ingresso do show", amountCents: 36_000 });
    await DebtService.pay(userId, brother.id, { amountCents: 18_000, date: dateIn(addMonthsToYearMonth(current, -1), 28), accountId: main.id });
    await DebtService.create(userId, {
      person: "Mãe", description: "Ajuda com o conserto do carro", amountCents: 120_000, paidOutsideCents: 40_000,
      dueDate: dateIn(addMonthsToYearMonth(current, 2), 10),
    });

    // ───── Part of next month's card invoice paid ahead (shows in "Adiantamentos") ─────
    const next = await MonthService.get(userId, addMonthsToYearMonth(current, 1));
    const invoice = next.items.find((i) => i.source === "CARD_INVOICE" && i.status === "PENDING");
    if (invoice && invoice.amountCents > 10_000) {
      await MonthService.addAdvance(userId, invoice.id, { amountCents: Math.min(15_000, Math.floor(invoice.amountCents / 2)), accountId: main.id, date: today });
    }

    return userId;
  }
}

export default new DemoService();
