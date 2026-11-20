-- Public sign-ups wait for an admin; demo accounts are one per visitor and expire.
ALTER TABLE "users" ADD COLUMN "approved_at" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD COLUMN "demo_expires_at" TIMESTAMPTZ(3);

CREATE INDEX "users_demo_expires_at_idx" ON "users"("demo_expires_at");

-- Everyone already in was let in before approval existed.
UPDATE "users" SET "approved_at" = "created_at";

-- The old shared demo account (opened from the admin menu) becomes an expired
-- demo: the next demo opened removes it.
UPDATE "users" SET "demo_expires_at" = CURRENT_TIMESTAMP WHERE "email" = 'demo@finance.invalid';
