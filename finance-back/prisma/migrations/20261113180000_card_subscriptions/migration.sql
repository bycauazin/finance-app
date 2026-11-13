-- Subscriptions on a credit card (Spotify, Claude…): a fixed bill with a card
-- has no line of its own; it is charged inside that card's invoice.
ALTER TABLE "recurring_items" ADD COLUMN "card_id" UUID;

CREATE INDEX "recurring_items_user_id_card_id_idx" ON "recurring_items"("user_id", "card_id");

ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_card_id_user_id_fkey" FOREIGN KEY ("card_id", "user_id") REFERENCES "credit_cards"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Only bills can be charged on a card (never the salary).
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_card_only_expense" CHECK ("card_id" IS NULL OR "kind" = 'EXPENSE');
