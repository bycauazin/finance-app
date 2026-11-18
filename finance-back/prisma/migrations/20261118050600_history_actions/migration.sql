-- CreateTable
CREATE TABLE "history_actions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "summary" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMPTZ(3),

    CONSTRAINT "history_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "history_actions_user_id_created_at_idx" ON "history_actions"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "history_actions" ADD CONSTRAINT "history_actions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
