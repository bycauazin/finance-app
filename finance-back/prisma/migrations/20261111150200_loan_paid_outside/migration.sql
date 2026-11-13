-- AlterTable
ALTER TABLE "loans" ADD COLUMN     "paid_outside_count" INTEGER NOT NULL DEFAULT 0;


ALTER TABLE "loans"
  ADD CONSTRAINT "loans_paid_outside_range" CHECK ("paid_outside_count" >= 0 AND "paid_outside_count" < "installment_count");
