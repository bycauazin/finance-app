-- Integrity rules for cards and loans (Prisma ignores CHECK constraints when diffing).
-- Separate migration: new enum values cannot be referenced in the transaction that adds them.

ALTER TABLE "credit_cards"
  ADD CONSTRAINT "credit_cards_days_range" CHECK ("closing_day" BETWEEN 1 AND 31 AND "due_day" BETWEEN 1 AND 31),
  ADD CONSTRAINT "credit_cards_limit_positive" CHECK ("limit_cents" IS NULL OR "limit_cents" > 0),
  ADD CONSTRAINT "credit_cards_start_is_month" CHECK (EXTRACT(DAY FROM "start_month") = 1);

ALTER TABLE "card_purchases"
  ADD CONSTRAINT "card_purchases_total_positive" CHECK ("total_cents" > 0),
  ADD CONSTRAINT "card_purchases_installments_range" CHECK ("installment_count" BETWEEN 1 AND 72),
  ADD CONSTRAINT "card_purchases_total_covers_installments" CHECK ("total_cents" >= "installment_count"),
  ADD CONSTRAINT "card_purchases_first_is_month" CHECK (EXTRACT(DAY FROM "first_month") = 1);

ALTER TABLE "loans"
  ADD CONSTRAINT "loans_installment_positive" CHECK ("installment_cents" > 0),
  ADD CONSTRAINT "loans_count_range" CHECK ("installment_count" BETWEEN 1 AND 480),
  ADD CONSTRAINT "loans_principal_positive" CHECK ("principal_cents" IS NULL OR "principal_cents" > 0),
  ADD CONSTRAINT "loans_due_day_range" CHECK ("due_day" IS NULL OR "due_day" BETWEEN 1 AND 31),
  ADD CONSTRAINT "loans_first_is_month" CHECK (EXTRACT(DAY FROM "first_month") = 1);

ALTER TABLE "financial_accounts"
  ADD CONSTRAINT "financial_accounts_benefit_daily_positive" CHECK ("benefit_daily_cents" IS NULL OR "benefit_daily_cents" > 0);

ALTER TABLE "month_items"
  ADD CONSTRAINT "month_items_extra_non_negative" CHECK ("extra_cents" >= 0),
  ADD CONSTRAINT "month_items_card_source" CHECK (("source" = 'CARD_INVOICE') = ("card_id" IS NOT NULL)),
  ADD CONSTRAINT "month_items_loan_source" CHECK (("source" = 'LOAN') = ("loan_id" IS NOT NULL AND "installment_number" IS NOT NULL));
