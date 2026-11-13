-- CreateTable
CREATE TABLE "debts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "person" TEXT NOT NULL,
    "description" TEXT,
    "amount_cents" INTEGER NOT NULL,
    "paid_outside_cents" INTEGER NOT NULL DEFAULT 0,
    "due_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "debts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "debt_payments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "debt_id" UUID NOT NULL,
    "month_item_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "debt_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "debts_user_id_idx" ON "debts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "debts_id_user_id_key" ON "debts"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "debt_payments_month_item_id_key" ON "debt_payments"("month_item_id");

-- CreateIndex
CREATE INDEX "debt_payments_user_id_debt_id_idx" ON "debt_payments"("user_id", "debt_id");

-- CreateIndex
CREATE UNIQUE INDEX "debt_payments_id_user_id_key" ON "debt_payments"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "debt_payments_month_item_id_user_id_key" ON "debt_payments"("month_item_id", "user_id");

-- AddForeignKey
ALTER TABLE "debts" ADD CONSTRAINT "debts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_debt_id_user_id_fkey" FOREIGN KEY ("debt_id", "user_id") REFERENCES "debts"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_month_item_id_user_id_fkey" FOREIGN KEY ("month_item_id", "user_id") REFERENCES "month_items"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Integrity
ALTER TABLE "debts"
  ADD CONSTRAINT "debts_amount_positive" CHECK ("amount_cents" > 0),
  ADD CONSTRAINT "debts_paid_outside_range" CHECK ("paid_outside_cents" >= 0 AND "paid_outside_cents" < "amount_cents");
