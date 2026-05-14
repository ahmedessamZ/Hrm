-- CreateEnum
CREATE TYPE "AttendanceAuditAction" AS ENUM ('create', 'update', 'delete');

-- CreateTable: work_plans
CREATE TABLE "work_plans" (
    "id"                   UUID NOT NULL,
    "name"                 VARCHAR(255) NOT NULL,
    "start_time"           TIME NOT NULL,
    "end_time"             TIME NOT NULL,
    "working_days"         JSONB NOT NULL,
    "grace_period_minutes" INTEGER NOT NULL DEFAULT 0,
    "permission_minutes"   INTEGER NOT NULL DEFAULT 0,
    "is_default"           BOOLEAN NOT NULL DEFAULT false,
    "is_active"            BOOLEAN NOT NULL DEFAULT true,
    "created_at"           TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"           TIMESTAMPTZ NOT NULL,

    CONSTRAINT "work_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable: attendances
CREATE TABLE "attendances" (
    "id"              UUID NOT NULL,
    "employee_id"     UUID NOT NULL,
    "work_plan_id"    UUID,
    "date"            DATE NOT NULL,
    "check_in_time"   TIMESTAMPTZ,
    "check_out_time"  TIMESTAMPTZ,
    "working_hours"   DECIMAL(5,2),
    "missing_hours"   DECIMAL(5,2),
    "late_minutes"    INTEGER NOT NULL DEFAULT 0,
    "is_manual"       BOOLEAN NOT NULL DEFAULT false,
    "notes"           TEXT,
    "created_at"      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"      TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable: employee_work_plans
CREATE TABLE "employee_work_plans" (
    "id"             UUID NOT NULL,
    "employee_id"    UUID NOT NULL,
    "work_plan_id"   UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to"   DATE,
    "created_at"     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_work_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable: attendance_audits
CREATE TABLE "attendance_audits" (
    "id"              UUID NOT NULL,
    "attendance_id"   UUID,
    "actor_admin_id"  UUID NOT NULL,
    "action"          "AttendanceAuditAction" NOT NULL,
    "before_json"     JSONB,
    "after_json"      JSONB,
    "created_at"      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: work_plans
CREATE INDEX "work_plans_is_default_idx" ON "work_plans"("is_default");
CREATE INDEX "work_plans_is_active_idx"  ON "work_plans"("is_active");

-- CreateIndex: attendances
CREATE UNIQUE INDEX "attendances_employee_date_key" ON "attendances"("employee_id", "date");
CREATE INDEX "attendances_date_idx" ON "attendances"("date");

-- CreateIndex: employee_work_plans
CREATE INDEX "employee_work_plans_emp_from_idx" ON "employee_work_plans"("employee_id", "effective_from" DESC);
CREATE INDEX "employee_work_plans_plan_idx"     ON "employee_work_plans"("work_plan_id");

-- CreateIndex: attendance_audits
CREATE INDEX "attendance_audits_attendance_id_idx"  ON "attendance_audits"("attendance_id");
CREATE INDEX "attendance_audits_actor_admin_id_idx" ON "attendance_audits"("actor_admin_id");
CREATE INDEX "attendance_audits_created_at_idx"     ON "attendance_audits"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendances" ADD CONSTRAINT "attendances_work_plan_id_fkey"
    FOREIGN KEY ("work_plan_id") REFERENCES "work_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "employee_work_plans" ADD CONSTRAINT "employee_work_plans_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "employee_work_plans" ADD CONSTRAINT "employee_work_plans_work_plan_id_fkey"
    FOREIGN KEY ("work_plan_id") REFERENCES "work_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendance_audits" ADD CONSTRAINT "attendance_audits_attendance_id_fkey"
    FOREIGN KEY ("attendance_id") REFERENCES "attendances"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "attendance_audits" ADD CONSTRAINT "attendance_audits_actor_admin_id_fkey"
    FOREIGN KEY ("actor_admin_id") REFERENCES "admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
