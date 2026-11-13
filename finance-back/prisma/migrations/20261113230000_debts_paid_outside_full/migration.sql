-- A debt can be registered as already fully paid before the app (history).
ALTER TABLE "debts" DROP CONSTRAINT "debts_paid_outside_range";
ALTER TABLE "debts" ADD CONSTRAINT "debts_paid_outside_range" CHECK ("paid_outside_cents" >= 0 AND "paid_outside_cents" <= "amount_cents");
