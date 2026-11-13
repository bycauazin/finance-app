-- AlterTable
ALTER TABLE "card_purchases" ADD COLUMN     "category_id" UUID;

-- AlterTable
ALTER TABLE "month_items" ADD COLUMN     "category_id" UUID;

-- AlterTable
ALTER TABLE "recurring_items" ADD COLUMN     "category_id" UUID;

-- AddForeignKey
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "month_items" ADD CONSTRAINT "month_items_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "card_purchases" ADD CONSTRAINT "card_purchases_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;


-- Reports group by category
CREATE INDEX "month_items_user_id_category_id_idx" ON "month_items"("user_id", "category_id");
