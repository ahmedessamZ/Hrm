-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('vacation', 'attendance');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled', 'escalated');

-- CreateEnum
CREATE TYPE "RequestStage" AS ENUM ('manager_review', 'hr_review');

-- CreateEnum
CREATE TYPE "ReviewerType" AS ENUM ('admin', 'employee');

-- CreateEnum
CREATE TYPE "ApprovalStage" AS ENUM ('manager', 'hr');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('approved', 'rejected', 'escalated');

-- CreateTable
CREATE TABLE "vacation_types" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "balance" INTEGER NOT NULL,
    "max_days_per_month" INTEGER,
    "max_days_per_week" INTEGER,
    "unlock_after_months" INTEGER NOT NULL DEFAULT 0,
    "notice_days" INTEGER NOT NULL DEFAULT 0,
    "is_paid" BOOLEAN NOT NULL DEFAULT true,
    "requires_manager_approval" BOOLEAN NOT NULL DEFAULT false,
    "requires_hr_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vacation_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_types" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "has_limit" BOOLEAN NOT NULL DEFAULT false,
    "max_hours_per_month" INTEGER,
    "max_requests_per_month" INTEGER,
    "max_hours_per_request" DECIMAL(5,2),
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "type" "RequestType" NOT NULL,
    "vacation_type_id" UUID,
    "attendance_type_id" UUID,
    "status" "RequestStatus" NOT NULL DEFAULT 'pending',
    "current_stage" "RequestStage",
    "workflow_requires_manager_approval" BOOLEAN NOT NULL,
    "workflow_requires_hr_approval" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "rejection_reason" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "request_date" DATE,
    "start_time" TIME,
    "end_time" TIME,
    "total_days" DECIMAL(4,1),
    "hours" DECIMAL(5,2),
    "admin_notes" TEXT,
    "reviewer_type" "ReviewerType",
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMP(3),
    "escalated_to" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_approvals" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "stage" "ApprovalStage" NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "reviewer_type" "ReviewerType" NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "notes" TEXT,
    "rejection_reason" TEXT,
    "escalated_to" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_attachments" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vacation_types_name_key" ON "vacation_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_types_name_key" ON "attendance_types"("name");

-- CreateIndex
CREATE INDEX "requests_employee_id_status_idx" ON "requests"("employee_id", "status");

-- CreateIndex
CREATE INDEX "requests_status_current_stage_idx" ON "requests"("status", "current_stage");

-- CreateIndex
CREATE INDEX "requests_vacation_type_id_idx" ON "requests"("vacation_type_id");

-- CreateIndex
CREATE INDEX "requests_attendance_type_id_idx" ON "requests"("attendance_type_id");

-- CreateIndex
CREATE INDEX "request_approvals_request_id_idx" ON "request_approvals"("request_id");

-- CreateIndex
CREATE INDEX "request_approvals_reviewer_type_reviewer_id_idx" ON "request_approvals"("reviewer_type", "reviewer_id");

-- CreateIndex
CREATE INDEX "request_attachments_request_id_idx" ON "request_attachments"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "request_attachments_request_id_file_id_key" ON "request_attachments"("request_id", "file_id");

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_vacation_type_id_fkey" FOREIGN KEY ("vacation_type_id") REFERENCES "vacation_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_attendance_type_id_fkey" FOREIGN KEY ("attendance_type_id") REFERENCES "attendance_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_escalated_to_fkey" FOREIGN KEY ("escalated_to") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_approvals" ADD CONSTRAINT "request_approvals_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_attachments" ADD CONSTRAINT "request_attachments_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_attachments" ADD CONSTRAINT "request_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
