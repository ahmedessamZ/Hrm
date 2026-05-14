-- CreateTable
CREATE TABLE "qr_codes" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "generated_by" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deactivated_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_code_key" ON "qr_codes"("code");

-- CreateIndex
CREATE INDEX "qr_codes_is_active_expires_at_idx" ON "qr_codes"("is_active", "expires_at");

-- AddForeignKey
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_generated_by_fkey" FOREIGN KEY ("generated_by") REFERENCES "admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
