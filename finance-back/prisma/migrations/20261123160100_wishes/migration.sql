-- Wish list: things to buy, with priority, category and estimate. Checking an
-- item off records the purchase date and, optionally, what was paid and how.
CREATE TYPE "WishPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW');
CREATE TYPE "WishPaymentMethod" AS ENUM ('DEBIT', 'CREDIT');

CREATE TABLE "wishes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category_id" UUID,
    "priority" "WishPriority" NOT NULL,
    "estimated_cents" INTEGER,
    "purchased_on" DATE,
    "actual_cents" INTEGER,
    "payment_method" "WishPaymentMethod",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wishes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "wishes_estimate_check" CHECK ("estimated_cents" BETWEEN 1 AND 2000000000),
    -- The real price and payment method only exist on a bought item, and always together.
    CONSTRAINT "wishes_purchase_check" CHECK (
        ("actual_cents" IS NULL AND "payment_method" IS NULL) OR
        ("purchased_on" IS NOT NULL AND "actual_cents" IS NOT NULL
            AND "actual_cents" BETWEEN 1 AND 2000000000 AND "payment_method" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "wishes_id_user_id_key" ON "wishes"("id", "user_id");
CREATE INDEX "wishes_user_id_idx" ON "wishes"("user_id");
CREATE INDEX "wishes_user_id_category_id_idx" ON "wishes"("user_id", "category_id");

ALTER TABLE "wishes" ADD CONSTRAINT "wishes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_category_id_user_id_fkey"
    FOREIGN KEY ("category_id", "user_id") REFERENCES "categories"("id", "user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Existing users get the same wish categories new users receive (DEFAULT_CATEGORIES).
INSERT INTO "categories" ("id", "user_id", "kind", "name", "icon", "color", "sort_order", "updated_at")
SELECT gen_random_uuid(), u."id", 'WISH', d.name, d.icon, d.color, d.sort_order, CURRENT_TIMESTAMP
FROM "users" u
CROSS JOIN (VALUES
    ('Casa', 'house', '#c77d4f', 0),
    ('Utilidade', 'wrench', '#578cff', 1),
    ('Saúde', 'heart-pulse', '#2ba39a', 2),
    ('Esporte', 'dumbbell', '#4f9d7e', 3),
    ('Tecnologia', 'laptop', '#5b8fd1', 4),
    ('Lazer', 'party-popper', '#d16fa8', 5),
    ('Educação', 'graduation-cap', '#7b8cde', 6),
    ('Viagem', 'plane', '#4fa3a3', 7),
    ('Outros', 'circle-ellipsis', '#8a93a6', 8)
) AS d(name, icon, color, sort_order);
