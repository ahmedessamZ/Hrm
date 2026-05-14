-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('available', 'assigned', 'under_repair', 'retired');

-- CreateEnum
CREATE TYPE "AssetCondition" AS ENUM ('excellent', 'good', 'fair', 'poor');

-- CreateSequence (manually added per spec Clarification Q5 — asset_id format AST{6-digit})
-- Prisma has no native abstraction for standalone sequences; this statement lives
-- next to the CREATE TABLE for the assets table. The AssetService consumes
-- nextval('asset_id_seq') inside the same transaction as INSERT and formats as AST{n.padStart(6,'0')}.
CREATE SEQUENCE "asset_id_seq" START 1;

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "asset_id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "serial_number" VARCHAR(255) NOT NULL,
    "brand" VARCHAR(100),
    "model" VARCHAR(100),
    "location" VARCHAR(255),
    "warranty_months" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "category" VARCHAR(255) NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'available',
    "condition" "AssetCondition" NOT NULL DEFAULT 'excellent',
    "purchase_date" DATE,
    "purchase_cost" DECIMAL(12,2),
    "warranty_expires_at" DATE,
    "assigned_to" UUID,
    "assigned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "assets_asset_id_key" ON "assets"("asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "assets_serial_number_key" ON "assets"("serial_number");

-- CreateIndex
CREATE INDEX "assets_status_idx" ON "assets"("status");

-- CreateIndex
CREATE INDEX "assets_category_idx" ON "assets"("category");

-- CreateIndex
CREATE INDEX "assets_assigned_to_idx" ON "assets"("assigned_to");

-- CreateIndex
CREATE INDEX "assets_is_active_idx" ON "assets"("is_active");

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
