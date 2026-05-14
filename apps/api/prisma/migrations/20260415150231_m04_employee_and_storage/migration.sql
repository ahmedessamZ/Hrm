/*
  Warnings:

  - You are about to alter the column `employee_id` on the `employees` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(20)`.
  - You are about to alter the column `email` on the `employees` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.
  - You are about to alter the column `password` on the `employees` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.
  - You are about to alter the column `name` on the `employees` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.
  - The `status` column on the `employees` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `company_date_of_joining` to the `employees` table without a default value. This is not possible if the table is not empty.
  - Added the required column `contract_type` to the `employees` table without a default value. This is not possible if the table is not empty.
  - Added the required column `department_id` to the `employees` table without a default value. This is not possible if the table is not empty.
  - Added the required column `gender` to the `employees` table without a default value. This is not possible if the table is not empty.
  - Added the required column `phone` to the `employees` table without a default value. This is not possible if the table is not empty.
  - Added the required column `position_id` to the `employees` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('male', 'female');

-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('single', 'married', 'divorced', 'widowed');

-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('permanent', 'fulltime', 'parttime', 'freelance', 'credit_hours', 'internship');

-- CreateEnum
CREATE TYPE "EmployeeLevel" AS ENUM ('internship', 'entry', 'junior', 'mid', 'senior', 'lead', 'manager');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('active', 'inactive', 'suspended', 'terminated');

-- CreateEnum
CREATE TYPE "SocialInsuranceStatus" AS ENUM ('enrolled', 'not_enrolled', 'pending');

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "address" TEXT,
ADD COLUMN     "avatar_id" UUID,
ADD COLUMN     "business_phone" VARCHAR(50),
ADD COLUMN     "company_date_of_joining" DATE NOT NULL,
ADD COLUMN     "contract_type" "ContractType" NOT NULL,
ADD COLUMN     "date_of_birth" DATE,
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "department_id" UUID NOT NULL,
ADD COLUMN     "emergency_contact_name" VARCHAR(255),
ADD COLUMN     "emergency_contact_phone" VARCHAR(50),
ADD COLUMN     "emergency_contact_relation" VARCHAR(100),
ADD COLUMN     "gender" "Gender" NOT NULL,
ADD COLUMN     "level" "EmployeeLevel" NOT NULL DEFAULT 'entry',
ADD COLUMN     "marital_status" "MaritalStatus",
ADD COLUMN     "national_id" VARCHAR(20),
ADD COLUMN     "password_set_at" TIMESTAMP(3),
ADD COLUMN     "personal_email" VARCHAR(255),
ADD COLUMN     "phone" VARCHAR(50) NOT NULL,
ADD COLUMN     "position_id" UUID NOT NULL,
ADD COLUMN     "reporting_to" UUID,
ADD COLUMN     "social_insurance_number" VARCHAR(50),
ADD COLUMN     "social_insurance_status" "SocialInsuranceStatus",
ALTER COLUMN "employee_id" SET DATA TYPE VARCHAR(20),
ALTER COLUMN "email" SET DATA TYPE VARCHAR(255),
ALTER COLUMN "password" SET DATA TYPE VARCHAR(255),
ALTER COLUMN "name" SET DATA TYPE VARCHAR(255),
DROP COLUMN "status",
ADD COLUMN     "status" "EmployeeStatus" NOT NULL DEFAULT 'active';

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "department_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "disk" VARCHAR(50) NOT NULL,
    "path" VARCHAR(500) NOT NULL,
    "collection" VARCHAR(50) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "positions_name_department_id_key" ON "positions"("name", "department_id");

-- CreateIndex
CREATE INDEX "files_collection_idx" ON "files"("collection");

-- CreateIndex
CREATE INDEX "files_disk_path_idx" ON "files"("disk", "path");

-- CreateIndex
CREATE INDEX "employees_department_id_idx" ON "employees"("department_id");

-- CreateIndex
CREATE INDEX "employees_position_id_idx" ON "employees"("position_id");

-- CreateIndex
CREATE INDEX "employees_status_idx" ON "employees"("status");

-- CreateIndex
CREATE INDEX "employees_deleted_at_idx" ON "employees"("deleted_at");

-- CreateIndex
CREATE INDEX "employees_company_date_of_joining_idx" ON "employees"("company_date_of_joining");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_reporting_to_fkey" FOREIGN KEY ("reporting_to") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_avatar_id_fkey" FOREIGN KEY ("avatar_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
