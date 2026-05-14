-- CreateEnum
CREATE TYPE "WorkType" AS ENUM ('full_time', 'part_time', 'contract', 'internship');

-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('remote', 'onsite', 'hybrid');

-- CreateEnum
CREATE TYPE "ExperienceLevel" AS ENUM ('entry', 'junior', 'mid', 'senior', 'lead');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('draft', 'open', 'closed', 'archived');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('new', 'in_review', 'shortlisted', 'rejected', 'hired');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('text', 'textarea', 'select', 'checkbox', 'date', 'file_upload', 'toggle');

-- CreateTable
CREATE TABLE "job_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_openings" (
    "id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "department_id" UUID NOT NULL,
    "position_id" UUID NOT NULL,
    "job_category_id" UUID,
    "work_type" "WorkType" NOT NULL,
    "work_mode" "WorkMode",
    "experience_level" "ExperienceLevel" NOT NULL,
    "short_description" VARCHAR(500) NOT NULL,
    "long_description" TEXT,
    "requirements" TEXT,
    "benefits" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'draft',
    "created_by" UUID NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_openings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_stages" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "order" INTEGER NOT NULL,
    "color" VARCHAR(7),
    "email_subject" VARCHAR(255),
    "email_body" TEXT,
    "send_email" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_questions" (
    "id" UUID NOT NULL,
    "question_text" VARCHAR(500) NOT NULL,
    "question_type" "QuestionType" NOT NULL,
    "options" JSONB,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_custom_questions" (
    "id" UUID NOT NULL,
    "job_opening_id" UUID NOT NULL,
    "custom_question_id" UUID NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "job_custom_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_applications" (
    "id" UUID NOT NULL,
    "job_opening_id" UUID NOT NULL,
    "job_stage_id" UUID NOT NULL,
    "first_name" VARCHAR(255) NOT NULL,
    "last_name" VARCHAR(255) NOT NULL,
    "applicant_email" VARCHAR(255) NOT NULL,
    "applicant_phone" VARCHAR(50),
    "linkedin_url" VARCHAR(500),
    "cover_letter" TEXT,
    "cv_file_id" UUID,
    "years_of_experience" INTEGER NOT NULL DEFAULT 0,
    "rating" INTEGER,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'new',
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_application_answers" (
    "id" UUID NOT NULL,
    "job_application_id" UUID NOT NULL,
    "custom_question_id" UUID NOT NULL,
    "answer_text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_application_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_application_notes" (
    "id" UUID NOT NULL,
    "job_application_id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "note" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_application_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_categories_name_key" ON "job_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "job_openings_slug_key" ON "job_openings"("slug");

-- CreateIndex
CREATE INDEX "job_openings_status_deleted_at_idx" ON "job_openings"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "job_openings_department_id_idx" ON "job_openings"("department_id");

-- CreateIndex
CREATE INDEX "job_openings_slug_idx" ON "job_openings"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "job_stages_name_key" ON "job_stages"("name");

-- CreateIndex
CREATE INDEX "job_custom_questions_job_opening_id_idx" ON "job_custom_questions"("job_opening_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_custom_questions_job_opening_id_custom_question_id_key" ON "job_custom_questions"("job_opening_id", "custom_question_id");

-- CreateIndex
CREATE INDEX "job_applications_job_opening_id_job_stage_id_idx" ON "job_applications"("job_opening_id", "job_stage_id");

-- CreateIndex
CREATE INDEX "job_applications_applicant_email_applied_at_idx" ON "job_applications"("applicant_email", "applied_at");

-- CreateIndex
CREATE INDEX "job_application_answers_job_application_id_idx" ON "job_application_answers"("job_application_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_application_answers_job_application_id_custom_question__key" ON "job_application_answers"("job_application_id", "custom_question_id");

-- CreateIndex
CREATE INDEX "job_application_notes_job_application_id_idx" ON "job_application_notes"("job_application_id");

-- AddForeignKey
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_job_category_id_fkey" FOREIGN KEY ("job_category_id") REFERENCES "job_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_custom_questions" ADD CONSTRAINT "job_custom_questions_job_opening_id_fkey" FOREIGN KEY ("job_opening_id") REFERENCES "job_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_custom_questions" ADD CONSTRAINT "job_custom_questions_custom_question_id_fkey" FOREIGN KEY ("custom_question_id") REFERENCES "custom_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_job_opening_id_fkey" FOREIGN KEY ("job_opening_id") REFERENCES "job_openings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_job_stage_id_fkey" FOREIGN KEY ("job_stage_id") REFERENCES "job_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_cv_file_id_fkey" FOREIGN KEY ("cv_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_application_answers" ADD CONSTRAINT "job_application_answers_job_application_id_fkey" FOREIGN KEY ("job_application_id") REFERENCES "job_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_application_answers" ADD CONSTRAINT "job_application_answers_custom_question_id_fkey" FOREIGN KEY ("custom_question_id") REFERENCES "custom_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_application_notes" ADD CONSTRAINT "job_application_notes_job_application_id_fkey" FOREIGN KEY ("job_application_id") REFERENCES "job_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_application_notes" ADD CONSTRAINT "job_application_notes_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
