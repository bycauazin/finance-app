-- CreateEnum
CREATE TYPE "RecurringKind" AS ENUM ('EXPENSE', 'SALARY');

-- CreateEnum
CREATE TYPE "MonthItemKind" AS ENUM ('EXPENSE', 'SALARY', 'EXTRA_INCOME');

-- CreateEnum
CREATE TYPE "MonthItemSource" AS ENUM ('RECURRING', 'ONE_OFF');

-- CreateEnum
CREATE TYPE "MonthItemStatus" AS ENUM ('PENDING', 'PAID', 'SKIPPED');

-- CreateEnum
CREATE TYPE "EntryKind" AS ENUM ('MONTH_ITEM', 'TRANSFER', 'ADJUSTMENT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccountType" ADD VALUE 'EMERGENCY_RESERVE';
ALTER TYPE "AccountType" ADD VALUE 'BENEFIT';

-- AlterTable
ALTER TABLE "financial_accounts" ADD COLUMN     "is_primary" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "recurring_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "RecurringKind" NOT NULL,
    "name" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "day_of_month" INTEGER,
    "start_month" DATE NOT NULL,
    "end_month" DATE,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "recurring_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "month_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "kind" "MonthItemKind" NOT NULL,
    "source" "MonthItemSource" NOT NULL,
    "recurring_item_id" UUID,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "due_date" DATE,
    "status" "MonthItemStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" DATE,
    "account_id" UUID,
    "is_overridden" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "month_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "kind" "EntryKind" NOT NULL,
    "month_item_id" UUID,
    "transfer_group_id" UUID,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recurring_items_user_id_start_month_idx" ON "recurring_items"("user_id", "start_month");

-- CreateIndex
CREATE UNIQUE INDEX "recurring_items_id_user_id_key" ON "recurring_items"("id", "user_id");

-- CreateIndex
CREATE INDEX "month_items_user_id_month_idx" ON "month_items"("user_id", "month");

-- CreateIndex
CREATE INDEX "month_items_user_id_status_idx" ON "month_items"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "month_items_id_user_id_key" ON "month_items"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "month_items_recurring_item_id_month_key" ON "month_items"("recurring_item_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "account_entries_month_item_id_key" ON "account_entries"("month_item_id");

-- CreateIndex
CREATE INDEX "account_entries_user_id_account_id_date_idx" ON "account_entries"("user_id", "account_id", "date");

-- CreateIndex
CREATE INDEX "account_entries_transfer_group_id_idx" ON "account_entries"("transfer_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "account_entries_month_item_id_user_id_key" ON "account_entries"("month_item_id", "user_id");

-- AddForeignKey
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_recurring_item_id_user_id_fkey" FOREIGN KEY ("recurring_item_id", "user_id") REFERENCES "recurring_items"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_account_id_user_id_fkey" FOREIGN KEY ("account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "account_entries" ADD CONSTRAINT "account_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_entries" ADD CONSTRAINT "account_entries_account_id_user_id_fkey" FOREIGN KEY ("account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "account_entries" ADD CONSTRAINT "account_entries_month_item_id_user_id_fkey" FOREIGN KEY ("month_item_id", "user_id") REFERENCES "month_items"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;
