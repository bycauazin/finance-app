-- Benefit credits (Caju…) are now typed by the user every month: the
-- per-business-day amount is no longer used.
ALTER TABLE "financial_accounts" DROP CONSTRAINT IF EXISTS "financial_accounts_benefit_daily_positive";
ALTER TABLE "financial_accounts" DROP COLUMN "benefit_daily_cents";
