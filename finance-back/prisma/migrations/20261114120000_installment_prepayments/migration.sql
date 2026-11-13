-- CreateTable
CREATE TABLE "installment_prepayments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purchase_id" UUID,
    "loan_id" UUID,
    "from_number" INTEGER NOT NULL,
    "to_number" INTEGER NOT NULL,
    "original_cents" INTEGER NOT NULL,
    "paid_cents" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "invoice_month" DATE,
    "month_item_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "installment_prepayments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "installment_prepayments_month_item_id_key" ON "installment_prepayments"("month_item_id");

-- CreateIndex
CREATE INDEX "installment_prepayments_user_id_purchase_id_idx" ON "installment_prepayments"("user_id", "purchase_id");

-- CreateIndex
CREATE INDEX "installment_prepayments_user_id_loan_id_idx" ON "installment_prepayments"("user_id", "loan_id");

-- CreateIndex
CREATE UNIQUE INDEX "installment_prepayments_id_user_id_key" ON "installment_prepayments"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "installment_prepayments_month_item_id_user_id_key" ON "installment_prepayments"("month_item_id", "user_id");

-- AddForeignKey
ALTER TABLE "installment_prepayments" ADD CONSTRAINT "installment_prepayments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installment_prepayments" ADD CONSTRAINT "installment_prepayments_purchase_id_user_id_fkey" FOREIGN KEY ("purchase_id", "user_id") REFERENCES "card_purchases"("id", "user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "installment_prepayments" ADD CONSTRAINT "installment_prepayments_loan_id_user_id_fkey" FOREIGN KEY ("loan_id", "user_id") REFERENCES "loans"("id", "user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "installment_prepayments" ADD CONSTRAINT "installment_prepayments_month_item_id_user_id_fkey" FOREIGN KEY ("month_item_id", "user_id") REFERENCES "month_items"("id", "user_id") ON DELETE CASCADE ON UPDATE NO ACTION;


-- Integrity
ALTER TABLE "installment_prepayments"
  ADD CONSTRAINT "installment_prepayments_one_owner" CHECK (("purchase_id" IS NULL) <> ("loan_id" IS NULL)),
  ADD CONSTRAINT "installment_prepayments_card_has_invoice" CHECK (("purchase_id" IS NULL) OR ("invoice_month" IS NOT NULL AND "month_item_id" IS NULL)),
  ADD CONSTRAINT "installment_prepayments_loan_has_line" CHECK (("loan_id" IS NULL) OR ("month_item_id" IS NOT NULL AND "invoice_month" IS NULL)),
  ADD CONSTRAINT "installment_prepayments_numbers" CHECK ("from_number" >= 1 AND "to_number" >= "from_number"),
  ADD CONSTRAINT "installment_prepayments_amounts" CHECK ("paid_cents" > 0 AND "paid_cents" <= "original_cents"),
  ADD CONSTRAINT "installment_prepayments_invoice_is_month" CHECK ("invoice_month" IS NULL OR EXTRACT(DAY FROM "invoice_month") = 1);
