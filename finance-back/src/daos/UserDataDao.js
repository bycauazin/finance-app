import { prisma } from "../database/prisma.js";

/**
 * Everything stored for one user, for "Baixar meus dados" (LGPD, art. 18).
 * Secrets are left out: password hash, 2FA key, sessions, tokens, recovery codes.
 */
class UserDataDao {
  async exportAll(userId) {
    const where = { where: { userId } };
    const byDate = { ...where, orderBy: { createdAt: "asc" } };
    const [user, settings, accounts, categories, recurringItems, monthItems, accountEntries, creditCards, cardPurchases, loans, prepayments, debts, debtPayments, wishes, auditLogs] =
      await prisma.$transaction([
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            createdAt: true,
            emailVerifiedAt: true,
            onboardingCompletedAt: true,
            twoFactorEnabledAt: true,
            budgetNeedsPct: true,
            budgetWantsPct: true,
            budgetSavingsPct: true,
            reserveGoalMonths: true,
          },
        }),
        prisma.userSettings.findUnique(where),
        prisma.financialAccount.findMany(byDate),
        prisma.category.findMany(byDate),
        prisma.recurringItem.findMany(byDate),
        prisma.monthItem.findMany(byDate),
        prisma.accountEntry.findMany(byDate),
        prisma.creditCard.findMany(byDate),
        prisma.cardPurchase.findMany(byDate),
        prisma.loan.findMany(byDate),
        prisma.installmentPrepayment.findMany(byDate),
        prisma.debt.findMany(byDate),
        prisma.debtPayment.findMany(byDate),
        prisma.wish.findMany(byDate),
        prisma.auditLog.findMany(byDate),
      ]);
    return { user, settings, accounts, categories, recurringItems, monthItems, accountEntries, creditCards, cardPurchases, loans, prepayments, debts, debtPayments, wishes, auditLogs };
  }
}

export default new UserDataDao();
