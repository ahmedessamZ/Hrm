-- AlterTable: add user_type column with default 'employee'
ALTER TABLE "password_reset_tokens" ADD COLUMN "user_type" TEXT NOT NULL DEFAULT 'employee';

-- DropIndex: remove the old single-column unique constraint on email
DROP INDEX IF EXISTS "password_reset_tokens_email_key";

-- CreateIndex: add compound unique constraint on (email, user_type)
CREATE UNIQUE INDEX "password_reset_tokens_email_user_type_key" ON "password_reset_tokens"("email", "user_type");
