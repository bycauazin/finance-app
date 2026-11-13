-- Integrity rules the Prisma schema cannot express. Prisma ignores CHECK
-- constraints and expression/partial indexes when diffing, so they persist.

-- At most one primary account per user.
CREATE UNIQUE INDEX "financial_accounts_one_primary_per_user"
  ON "financial_accounts" ("user_id") WHERE "is_primary";

-- Recurring items
ALTER TABLE "recurring_items"
  ADD CONSTRAINT "recurring_items_amount_positive" CHECK ("amount_cents" > 0),
  ADD CONSTRAINT "recurring_items_day_range" CHECK ("day_of_month" IS NULL OR "day_of_month" BETWEEN 1 AND 31),
  ADD CONSTRAINT "recurring_items_start_is_month" CHECK (EXTRACT(DAY FROM "start_month") = 1),
  ADD CONSTRAINT "recurring_items_end_is_month" CHECK ("end_month" IS NULL OR EXTRACT(DAY FROM "end_month") = 1);

-- Month items
ALTER TABLE "month_items"
  ADD CONSTRAINT "month_items_amount_non_negative" CHECK ("amount_cents" >= 0),
  ADD CONSTRAINT "month_items_month_is_first_day" CHECK (EXTRACT(DAY FROM "month") = 1),
  ADD CONSTRAINT "month_items_paid_has_date" CHECK (("status" = 'PAID') = ("paid_at" IS NOT NULL)),
  ADD CONSTRAINT "month_items_recurring_source" CHECK (("source" = 'RECURRING') = ("recurring_item_id" IS NOT NULL));

-- Ledger entries never have a zero amount.
ALTER TABLE "account_entries"
  ADD CONSTRAINT "account_entries_amount_non_zero" CHECK ("amount_cents" <> 0);
