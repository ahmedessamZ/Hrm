-- CreateEnum
CREATE TYPE "InsuranceStatus" AS ENUM ('not_applicable', 'pending', 'done');

-- CreateEnum
CREATE TYPE "InsuranceRelation" AS ENUM ('self', 'spouse', 'child', 'parent');

-- CreateTable
CREATE TABLE "medical_records" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "insurance_status" "InsuranceStatus" NOT NULL DEFAULT 'not_applicable',
    "insurance_relation" "InsuranceRelation" NOT NULL DEFAULT 'self',
    "insurance_number" VARCHAR(100),
    "annual_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "monthly_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "activation_date" DATE,
    "deactivation_date" DATE,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "medical_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "medical_records_insurance_status_idx" ON "medical_records"("insurance_status");

-- CreateIndex
CREATE INDEX "medical_records_employee_id_idx" ON "medical_records"("employee_id");

-- AddForeignKey
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
