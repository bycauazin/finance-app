-- AlterEnum
ALTER TYPE "EntryKind" ADD VALUE 'BENEFIT_CREDIT';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MonthItemSource" ADD VALUE 'CARD_INVOICE';
ALTER TYPE "MonthItemSource" ADD VALUE 'LOAN';

-- AlterTable
ALTER TABLE "financial_accounts" ADD COLUMN     "benefit_daily_cents" INTEGER;

-- AlterTable
ALTER TABLE "month_items" ADD COLUMN     "card_id" UUID,
ADD COLUMN     "extra_cents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "installment_number" INTEGER,
ADD COLUMN     "loan_id" UUID;

-- CreateTable
CREATE TABLE "credit_cards" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "closing_day" INTEGER NOT NULL,
    "due_day" INTEGER NOT NULL,
    "limit_cents" INTEGER,
    "start_month" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "credit_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_purchases" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "installment_count" INTEGER NOT NULL,
    "purchase_date" DATE NOT NULL,
    "first_month" DATE NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "card_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loans" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "principal_cents" INTEGER,
    "installment_cents" INTEGER NOT NULL,
    "installment_count" INTEGER NOT NULL,
    "first_month" DATE NOT NULL,
    "due_day" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_cards_id_user_id_key" ON "credit_cards"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_cards_user_id_name_key" ON "credit_cards"("user_id", "name");

-- CreateIndex
CREATE INDEX "card_purchases_user_id_card_id_first_month_idx" ON "card_purchases"("user_id", "card_id", "first_month");

-- CreateIndex
CREATE UNIQUE INDEX "card_purchases_id_user_id_key" ON "card_purchases"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "loans_id_user_id_key" ON "loans"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "month_items_card_id_month_key" ON "month_items"("card_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "month_items_loan_id_month_key" ON "month_items"("loan_id", "month");

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_card_id_user_id_fkey" FOREIGN KEY ("card_id", "user_id") REFERENCES "credit_cards"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_loan_id_user_id_fkey" FOREIGN KEY ("loan_id", "user_id") REFERENCES "loans"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "credit_cards" ADD CONSTRAINT "credit_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_purchases" ADD CONSTRAINT "card_purchases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_purchases" ADD CONSTRAINT "card_purchases_card_id_user_id_fkey" FOREIGN KEY ("card_id", "user_id") REFERENCES "credit_cards"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

