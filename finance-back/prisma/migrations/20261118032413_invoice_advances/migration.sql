-- AlterEnum
ALTER TYPE "EntryKind" ADD VALUE 'INVOICE_ADVANCE';

-- AlterTable
ALTER TABLE "account_entries" ADD COLUMN     "invoice_item_id" UUID;

-- CreateIndex
CREATE INDEX "account_entries_user_id_invoice_item_id_idx" ON "account_entries"("user_id", "invoice_item_id");

-- AddForeignKey
ALTER TABLE "account_entries" ADD CONSTRAINT "account_entries_invoice_item_id_user_id_fkey" FOREIGN KEY ("invoice_item_id", "user_id") REFERENCES "month_items"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;
