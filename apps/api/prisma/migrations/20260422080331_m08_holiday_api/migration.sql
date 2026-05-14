-- CreateEnum
CREATE TYPE "HolidayType" AS ENUM ('public', 'religious', 'national', 'company');

-- CreateTable
CREATE TABLE "holidays" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "date" DATE NOT NULL,
    "end_date" DATE,
    "description" TEXT,
    "type" "HolidayType" NOT NULL DEFAULT 'public',
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "is_paid" BOOLEAN NOT NULL DEFAULT true,
    "departments" JSONB,
    "color" VARCHAR(7) DEFAULT '#3B82F6',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "holidays_date_idx" ON "holidays"("date");

-- CreateIndex
CREATE INDEX "holidays_is_recurring_idx" ON "holidays"("is_recurring");

-- CreateIndex
CREATE INDEX "holidays_is_active_idx" ON "holidays"("is_active");

-- CreateIndex (manual — JSONB GIN index for fast department-containment lookups)
CREATE INDEX "idx_holidays_departments_gin" ON "holidays" USING GIN ("departments" jsonb_path_ops);
