-- Budget goals (default 50/30/20 rule) and emergency reserve goal in months.
ALTER TABLE "users"
  ADD COLUMN "budget_needs_pct" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "budget_wants_pct" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "budget_savings_pct" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN "reserve_goal_months" INTEGER NOT NULL DEFAULT 6;

ALTER TABLE "users"
  ADD CONSTRAINT "users_budget_sum" CHECK ("budget_needs_pct" + "budget_wants_pct" + "budget_savings_pct" = 100),
  ADD CONSTRAINT "users_budget_range" CHECK ("budget_needs_pct" BETWEEN 0 AND 100 AND "budget_wants_pct" BETWEEN 0 AND 100 AND "budget_savings_pct" BETWEEN 0 AND 100),
  ADD CONSTRAINT "users_reserve_goal_range" CHECK ("reserve_goal_months" BETWEEN 1 AND 24);
