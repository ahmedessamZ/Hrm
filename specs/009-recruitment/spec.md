# M09 — Recruitment API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M05
**Required by:** M23

---

## Spec

Full recruitment pipeline API for the HR Dashboard. Allows HR admins to create job openings, organize them into categories, define configurable pipeline stages, attach custom application questions, and manage applicants through a Kanban-style pipeline. Stage changes can trigger email notifications to applicants when an email template is configured for the target stage. Applications include custom question answers and internal notes. All features are available to all users -- there is NO feature flag gating.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT (applied globally via `APP_GUARD`) + resource guards (`AdminGuard`, `EmployeeGuard`) + `PermissionsGuard` for fine-grained access control.

---

## Clarifications

### Session 2026-04-21

- Q: RBAC scope for recruitment endpoints → A: Permission-based via `AdminGuard + PermissionsGuard` with `@Permissions(PERMISSIONS.RECRUITMENT_*)` per action. Matches the established pattern in M04 (Employee), M05 (Departments/Positions), M06 (Attendance/Work Plans), M07 (Leave). The 5 recruitment permission keys are already reserved in `apps/api/src/rbac/constants/permissions.ts` (`RECRUITMENT_VIEW`, `RECRUITMENT_CREATE`, `RECRUITMENT_UPDATE`, `RECRUITMENT_DELETE`, `RECRUITMENT_MANAGE_PIPELINE`).
- Q: Stage email template localization → A: Single-language. Keep single `email_subject` / `email_body` columns on `job_stages`. HR authors content in whichever language suits their deployment. Dual-column localization deferred — add `_ar`/`_en` columns via a non-breaking migration only if a client requests it.
- Q: Job status lifecycle — are backward transitions allowed? → A: Constrained transitions: `draft→open`, `open→closed`, `closed→open` (re-open allowed), `closed→archived`. `archived` is terminal. Any other transition returns 422.
- Q: Async email dispatch mechanism → A: `EventEmitter2` (NestJS built-in). Fire-and-forget with error logging on failure. No Redis/Bull dependency in M09. Migrate to Bull queue in M13 (Notification API) when the full notification infrastructure is built.
- Q: Does admin `POST /applications` support CV file upload? → A: No. Admin-created applications use JSON body only (no multipart). CV upload is only available via the public `POST /careers/:slug/apply` multipart endpoint. `CreateApplicationDto` field `cv_file` applies to public path only; the admin controller does not use `FileInterceptor`. The `cv_file_id` on admin-created applications will be `null`.
- Q: Where does `{{company_name}}` template variable resolve from? → A: `process.env.APP_NAME` as a hardcoded fallback in `RecruitmentEmailService` until M14 (Settings & Branding) provides a configurable value. Default fallback string: `"Our Company"`.
- Q: Is `applicant_phone` required on the public apply form? → A: No. `applicant_phone` is optional in the DB (nullable), the DTO, and the public form. Business Rule #14 updated accordingly.
- Q: Default pipeline stages — seed on deploy or start empty? → A: Seed 6 default stages on deploy via Prisma seeder. `Rejected` is a pipeline stage (not just a status enum), so stage-based email dispatch handles rejection emails naturally. Seeded stages: `Applied` (is_default=true, order=1), `Screening` (order=2), `Interview` (order=3), `Offer` (order=4), `Rejected` (order=5), `Hired` (order=6). Each stage gets a minimal default `email_body` so the system is usable without HR setup. Matches M03 seed pattern.

---

## Scope

### In scope
- Job categories CRUD
- Job openings CRUD (title, department, position, work type, experience level, dates, descriptions)
- Configurable pipeline stages (ordered, with optional email templates)
- Custom application questions per job (text, textarea, select, checkbox types)
- Application listing, detail view, stage movement, and internal notes
- Automatic email dispatch on stage change (using stage email template, when configured)
- CV/resume file upload per application via storage abstraction (files table)
- Kanban-style pipeline: stages are ordered, drag-drop moves application between stages
- Public careers page: public endpoint for job listings and application submission (no auth required)

### Out of scope
- Public careers page (frontend -- M23)
- Kanban drag-and-drop UI (frontend -- M23)
- Recruitment analytics/funnel reports (M15)
- Applicant CV parsing / AI screening
- Multi-tenancy or feature flag gating
- Application `rating` write endpoint — the `rating` field (1–5 stars) is stored in the DB and returned in responses but has no dedicated update endpoint in M09. Will be addressed in M23 (Recruitment Pages) once the Kanban UI is built.
- Optional reCAPTCHA on public apply — deferred to M14 (Settings & Branding)
- CV upload on admin-created applications — only supported via the public `POST /careers/:slug/apply` endpoint

---

## Database Tables

### `job_categories` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL, UNIQUE |
| `description` | TEXT | NULLABLE |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `job_openings` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `title` | VARCHAR(255) | NOT NULL |
| `slug` | VARCHAR(255) | UNIQUE, NOT NULL (auto-generated from title) |
| `department_id` | UUID | FK -> departments.id, NOT NULL |
| `position_id` | UUID | FK -> positions.id, NOT NULL |
| `job_category_id` | UUID | FK -> job_categories.id, NULLABLE |
| `work_type` | ENUM(full_time, part_time, contract, internship) | NOT NULL |
| `experience_level` | ENUM(entry, junior, mid, senior, lead) | NOT NULL |
| `short_description` | VARCHAR(500) | NOT NULL |
| `long_description` | TEXT | NULLABLE |
| `requirements` | TEXT | NULLABLE |
| `benefits` | TEXT | NULLABLE |
| `start_date` | DATE | NOT NULL |
| `end_date` | DATE | NOT NULL |
| `work_mode` | ENUM(remote, onsite, hybrid) | NULLABLE |
| `status` | ENUM(draft, open, closed, archived) | NOT NULL, default draft |
| `created_by` | UUID | FK -> admins.id, NOT NULL |
| `deleted_at` | TIMESTAMP | NULLABLE (soft delete) |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `job_stages` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL |
| `order` | INTEGER | NOT NULL |
| `color` | VARCHAR(7) | NULLABLE (hex color, e.g. #3B82F6) |
| `email_subject` | VARCHAR(255) | NULLABLE |
| `email_body` | TEXT | NULLABLE |
| `send_email` | BOOLEAN | NOT NULL, default true |
| `is_default` | BOOLEAN | NOT NULL, default false |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `custom_questions` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `question_text` | VARCHAR(500) | NOT NULL |
| `question_type` | ENUM(text, textarea, select, checkbox, date, file_upload, toggle) | NOT NULL |
| `options` | JSONB | NULLABLE (array of strings, for select/checkbox types) |
| `is_required` | BOOLEAN | NOT NULL, default false |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `job_custom_questions` (Prisma model -- join table)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `job_opening_id` | UUID | FK -> job_openings.id, NOT NULL |
| `custom_question_id` | UUID | FK -> custom_questions.id, NOT NULL |
| `order` | INTEGER | NOT NULL, default 0 |

**Unique constraint:** `(job_opening_id, custom_question_id)`

### `job_applications` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `job_opening_id` | UUID | FK -> job_openings.id, NOT NULL |
| `job_stage_id` | UUID | FK -> job_stages.id, NOT NULL |
| `first_name` | VARCHAR(255) | NOT NULL |
| `last_name` | VARCHAR(255) | NOT NULL |
| `applicant_email` | VARCHAR(255) | NOT NULL |
| `applicant_phone` | VARCHAR(50) | NULLABLE |
| `linkedin_url` | VARCHAR(500) | NULLABLE |
| `cover_letter` | TEXT | NULLABLE |
| `cv_file_id` | UUID | FK -> files.id, NULLABLE |
| `years_of_experience` | INTEGER | NOT NULL, default 0 |
| `rating` | INTEGER | NULLABLE (1-5 stars) |
| `status` | ENUM(new, in_review, shortlisted, rejected, hired) | NOT NULL, default new |
| `applied_at` | TIMESTAMP | NOT NULL, default now() |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `job_application_answers` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `job_application_id` | UUID | FK -> job_applications.id, NOT NULL |
| `custom_question_id` | UUID | FK -> custom_questions.id, NOT NULL |
| `answer_text` | TEXT | NOT NULL |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

**Unique constraint:** `(job_application_id, custom_question_id)`

### `job_application_notes` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `job_application_id` | UUID | FK -> job_applications.id, NOT NULL |
| `admin_id` | UUID | FK -> admins.id, NOT NULL |
| `note` | TEXT | NOT NULL |
| `is_internal` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard`)

All routes prefixed with `/api/v1/admin/recruitment`. `JwtAuthGuard` runs globally via `APP_GUARD` — no per-controller decorator needed. Each action is gated by a `@Permissions(...)` decorator using the keys defined in `apps/api/src/rbac/constants/permissions.ts`.

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/api/v1/admin/recruitment/categories` | `RECRUITMENT_VIEW` | List job categories |
| POST | `/api/v1/admin/recruitment/categories` | `RECRUITMENT_CREATE` | Create category |
| GET | `/api/v1/admin/recruitment/categories/:id` | `RECRUITMENT_VIEW` | Get category detail |
| PUT | `/api/v1/admin/recruitment/categories/:id` | `RECRUITMENT_UPDATE` | Update category |
| DELETE | `/api/v1/admin/recruitment/categories/:id` | `RECRUITMENT_DELETE` | Delete category |
| GET | `/api/v1/admin/recruitment/jobs` | `RECRUITMENT_VIEW` | List jobs (paginated, filterable) |
| POST | `/api/v1/admin/recruitment/jobs` | `RECRUITMENT_CREATE` | Create job opening |
| GET | `/api/v1/admin/recruitment/jobs/:id` | `RECRUITMENT_VIEW` | Job detail with stages and questions |
| PUT | `/api/v1/admin/recruitment/jobs/:id` | `RECRUITMENT_UPDATE` | Update job |
| DELETE | `/api/v1/admin/recruitment/jobs/:id` | `RECRUITMENT_DELETE` | Soft delete job |
| GET | `/api/v1/admin/recruitment/jobs/:id/applications` | `RECRUITMENT_VIEW` | Applications for a specific job |
| GET | `/api/v1/admin/recruitment/applications` | `RECRUITMENT_VIEW` | All applications (cross-job, filterable) |
| GET | `/api/v1/admin/recruitment/applications/:id` | `RECRUITMENT_VIEW` | Application detail with answers and notes |
| POST | `/api/v1/admin/recruitment/applications` | `RECRUITMENT_MANAGE_PIPELINE` | Create application (admin manually adds) |
| PUT | `/api/v1/admin/recruitment/applications/:id/stage` | `RECRUITMENT_MANAGE_PIPELINE` | Move application to a different stage |
| PUT | `/api/v1/admin/recruitment/applications/:id/status` | `RECRUITMENT_MANAGE_PIPELINE` | Update application status |
| POST | `/api/v1/admin/recruitment/applications/:id/notes` | `RECRUITMENT_MANAGE_PIPELINE` | Add note to application |
| GET | `/api/v1/admin/recruitment/stages` | `RECRUITMENT_VIEW` | List pipeline stages |
| POST | `/api/v1/admin/recruitment/stages` | `RECRUITMENT_MANAGE_PIPELINE` | Create stage |
| GET | `/api/v1/admin/recruitment/stages/:id` | `RECRUITMENT_VIEW` | Get stage detail |
| PUT | `/api/v1/admin/recruitment/stages/:id` | `RECRUITMENT_MANAGE_PIPELINE` | Update stage (reorder, edit email template) |
| DELETE | `/api/v1/admin/recruitment/stages/:id` | `RECRUITMENT_MANAGE_PIPELINE` | Delete stage |
| GET | `/api/v1/admin/recruitment/questions` | `RECRUITMENT_VIEW` | List custom questions |
| POST | `/api/v1/admin/recruitment/questions` | `RECRUITMENT_CREATE` | Create custom question |
| GET | `/api/v1/admin/recruitment/questions/:id` | `RECRUITMENT_VIEW` | Get question detail |
| PUT | `/api/v1/admin/recruitment/questions/:id` | `RECRUITMENT_UPDATE` | Update custom question |
| DELETE | `/api/v1/admin/recruitment/questions/:id` | `RECRUITMENT_DELETE` | Delete custom question |

### Public Endpoints (no auth required)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/careers` | List open jobs (public) |
| GET | `/api/v1/careers/:slug` | Job detail (public) |
| POST | `/api/v1/careers/:slug/apply` | Submit application (public) |

---

## Query Parameters

### GET `/api/v1/admin/recruitment/jobs`

| Param | Type | Description |
|---|---|---|
| `search` | string | Search by title |
| `department_id` | UUID | Filter by department |
| `category_id` | UUID | Filter by job category |
| `status` | string | Filter: draft, open, closed, archived |
| `work_type` | string | Filter: full_time, part_time, contract, internship |
| `experience_level` | string | Filter: entry, junior, mid, senior, lead |
| `sort_by` | string | Column to sort (created_at, title, start_date). Default: created_at |
| `sort_order` | string | asc or desc. Default: desc |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/admin/recruitment/applications`

| Param | Type | Description |
|---|---|---|
| `search` | string | Search by applicant name or email |
| `job_id` | UUID | Filter by job opening |
| `stage_id` | UUID | Filter by pipeline stage |
| `status` | string | Filter: new, in_review, shortlisted, rejected, hired |
| `sort_by` | string | Column to sort (applied_at, applicant_name). Default: applied_at |
| `sort_order` | string | asc or desc. Default: desc |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/admin/recruitment/jobs/:id/applications`

| Param | Type | Description |
|---|---|---|
| `stage_id` | UUID | Filter by pipeline stage |
| `status` | string | Filter by application status |
| `search` | string | Search by applicant name or email |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

---

## Resource Shape (JSON examples)

### JobCategoryResource

```json
{
  "id": "uuid",
  "name": "Engineering",
  "description": "Technical engineering roles",
  "is_active": true,
  "jobs_count": 5,
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-01-01T00:00:00.000Z"
}
```

### JobOpeningResource

```json
{
  "id": "uuid",
  "title": "Senior Backend Developer",
  "slug": "senior-backend-developer",
  "department": { "id": "uuid", "name": "Engineering" },
  "position": { "id": "uuid", "name": "Backend Developer" },
  "category": { "id": "uuid", "name": "Engineering" },
  "work_type": "full_time",
  "work_mode": "hybrid",
  "experience_level": "senior",
  "short_description": "We are looking for a senior backend developer...",
  "long_description": "...",
  "requirements": "- 5+ years experience\n- NestJS/Node.js proficiency",
  "benefits": "- Competitive salary\n- Remote work",
  "start_date": "2026-04-01",
  "end_date": "2026-06-30",
  "status": "open",
  "applications_count": 24,
  "custom_questions": [
    {
      "id": "uuid",
      "question_text": "Why do you want to join our team?",
      "question_type": "text",
      "options": null,
      "is_required": true,
      "order": 1
    },
    {
      "id": "uuid",
      "question_text": "Preferred work arrangement",
      "question_type": "select",
      "options": ["Remote", "Hybrid", "On-site"],
      "is_required": true,
      "order": 2
    }
  ],
  "created_by": { "id": "uuid", "name": "HR Manager" },
  "created_at": "2026-04-01T00:00:00.000Z",
  "updated_at": "2026-04-01T00:00:00.000Z"
}
```

### JobOpeningListResource (slim for list view)

```json
{
  "id": "uuid",
  "title": "Senior Backend Developer",
  "slug": "senior-backend-developer",
  "department": { "id": "uuid", "name": "Engineering" },
  "category": { "id": "uuid", "name": "Engineering" },
  "work_type": "full_time",
  "experience_level": "senior",
  "status": "open",
  "applications_count": 24,
  "start_date": "2026-04-01",
  "end_date": "2026-06-30",
  "created_at": "2026-04-01T00:00:00.000Z"
}
```

### JobStageResource

```json
{
  "id": "uuid",
  "name": "Applied",
  "order": 1,
  "color": "#6B7280",
  "email_subject": "Application Received",
  "email_body": "Thank you for applying to {{job_title}}. We will review your application and get back to you shortly.",
  "is_default": true,
  "applications_count": 12,
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-01-01T00:00:00.000Z"
}
```

### CustomQuestionResource

```json
{
  "id": "uuid",
  "question_text": "Why do you want to join our team?",
  "question_type": "text",
  "options": null,
  "is_required": true,
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-01-01T00:00:00.000Z"
}
```

### JobApplicationResource

```json
{
  "id": "uuid",
  "job": { "id": "uuid", "title": "Senior Backend Developer", "slug": "senior-backend-developer" },
  "stage": { "id": "uuid", "name": "Interview", "color": "#3B82F6", "order": 3 },
  "first_name": "Ahmed",
  "last_name": "Essam",
  "applicant_email": "ahmed@example.com",
  "applicant_phone": "+20123456789",
  "linkedin_url": "https://linkedin.com/in/ahmed",
  "cover_letter": "I am excited to apply for...",
  "years_of_experience": 5,
  "rating": 4,
  "cv": {
    "id": "uuid",
    "url": "https://storage.example.com/cvs/resume.pdf",
    "original_name": "Ahmed_Essam_Resume.pdf",
    "mime_type": "application/pdf",
    "size": 245000
  },
  "status": "in_review",
  "answers": [
    {
      "question_id": "uuid",
      "question_text": "Why do you want to join our team?",
      "question_type": "text",
      "answer": "I am passionate about building scalable systems..."
    },
    {
      "question_id": "uuid",
      "question_text": "Preferred work arrangement",
      "question_type": "select",
      "answer": "Hybrid"
    }
  ],
  "notes": [
    {
      "id": "uuid",
      "note": "Strong technical background. Schedule for interview.",
      "is_internal": true,
      "admin": { "id": "uuid", "name": "HR Manager" },
      "created_at": "2026-04-02T10:00:00.000Z"
    }
  ],
  "applied_at": "2026-04-01T14:30:00.000Z",
  "created_at": "2026-04-01T14:30:00.000Z",
  "updated_at": "2026-04-02T10:00:00.000Z"
}
```

### JobApplicationListResource (slim for list view)

```json
{
  "id": "uuid",
  "job": { "id": "uuid", "title": "Senior Backend Developer" },
  "stage": { "id": "uuid", "name": "Interview", "color": "#3B82F6" },
  "first_name": "Ahmed",
  "last_name": "Essam",
  "applicant_email": "ahmed@example.com",
  "status": "in_review",
  "applied_at": "2026-04-01T14:30:00.000Z"
}
```

### ApplicationNoteResource

```json
{
  "id": "uuid",
  "note": "Strong technical background. Schedule for interview.",
  "is_internal": true,
  "admin": { "id": "uuid", "name": "HR Manager" },
  "created_at": "2026-04-02T10:00:00.000Z"
}
```

---

## Validation Rules

### Create Job Category (CreateJobCategoryDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, unique |
| `description` | optional, string, maxLength: 1000 |
| `is_active` | optional, boolean, default: true |

### Update Job Category (UpdateJobCategoryDto)

Same as create but all fields optional (PartialType). Name uniqueness excludes self.

### Create Job Opening (CreateJobOpeningDto)

| Field | Rules |
|---|---|
| `title` | required, string, maxLength: 255 |
| `department_id` | required, isUUID, exists in departments |
| `position_id` | required, isUUID, exists in positions |
| `job_category_id` | optional, isUUID, exists in job_categories |
| `work_type` | required, isEnum: full_time, part_time, contract, internship |
| `experience_level` | required, isEnum: entry, junior, mid, senior, lead |
| `short_description` | required, string, maxLength: 500 |
| `long_description` | optional, string |
| `requirements` | optional, string |
| `benefits` | optional, string |
| `start_date` | required, isDate, must be today or after |
| `end_date` | required, isDate, must be after start_date |
| `status` | optional, isEnum: draft, open, closed, archived. Default: draft |
| `custom_question_ids` | optional, array of UUIDs, each must exist in custom_questions |

### Update Job Opening (UpdateJobOpeningDto)

Same as create but all fields optional (PartialType).

### Create Job Stage (CreateJobStageDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255 |
| `order` | required, integer, min: 1 |
| `color` | optional, string, maxLength: 7, matches hex format (#XXXXXX) |
| `email_subject` | optional, string, maxLength: 255 |
| `email_body` | optional, string |
| `is_default` | optional, boolean, default: false |

### Update Job Stage (UpdateJobStageDto)

Same as create but all fields optional (PartialType).

### Create Custom Question (CreateCustomQuestionDto)

| Field | Rules |
|---|---|
| `question_text` | required, string, maxLength: 500 |
| `question_type` | required, isEnum: text, textarea, select, checkbox, date, file_upload, toggle |
| `options` | required when question_type is select or checkbox; array of strings, minLength: 2 |
| `is_required` | optional, boolean, default: false |

### Update Custom Question (UpdateCustomQuestionDto)

Same as create but all fields optional (PartialType).

### Create Application (CreateApplicationDto)

| Field | Rules |
|---|---|
| `job_opening_id` | required, isUUID, exists in job_openings |
| `first_name` | required, string, maxLength: 255 |
| `last_name` | required, string, maxLength: 255 |
| `applicant_email` | required, isEmail |
| `applicant_phone` | optional, string, maxLength: 50 |
| `linkedin_url` | optional, isURL, maxLength: 500 |
| `cover_letter` | optional, string |
| `cv_file` | optional, file upload, mimeType: application/pdf, max: 5MB |
| `answers` | optional, array of { question_id: UUID, answer: string } |

### Move Application Stage (MoveApplicationStageDto)

| Field | Rules |
|---|---|
| `stage_id` | required, isUUID, exists in job_stages |
| `send_email` | optional, boolean, default: true |

### Update Application Status (UpdateApplicationStatusDto)

| Field | Rules |
|---|---|
| `status` | required, isEnum: new, in_review, shortlisted, rejected, hired |

### Add Application Note (CreateApplicationNoteDto)

| Field | Rules |
|---|---|
| `note` | required, string, maxLength: 5000 |
| `is_internal` | optional, boolean, default: true |

---

## Business Rules

1. **Job Status Transitions:** Status updates follow a constrained state machine. Allowed transitions: `draft→open`, `open→closed`, `closed→open` (re-open), `closed→archived`. `archived` is terminal — no transitions out. Any invalid transition returns 422.
2. **Slug Generation:** Auto-generate slug from title using kebab-case. If slug already exists, append `-N` (e.g., `senior-backend-developer-2`). Slug must be globally unique.
3. **Default Stage:** When creating an application, if no stage_id is provided, assign to the default stage (`is_default = true`). If no default stage exists, assign to the stage with the lowest `order`.
4. **Stage Email Dispatch:** When moving an application to a new stage, if the target stage has `email_subject` and `email_body` configured AND `send_email` is true (default), send an email to the applicant. Template variables supported: `{{applicant_name}}`, `{{job_title}}`, `{{stage_name}}`, `{{company_name}}`.
5. **Stage Ordering:** Stages are ordered by the `order` field. When reordering (updating `order`), shift other stages accordingly.
6. **Default Stage Protection:** Only one stage can be `is_default = true`. Setting a new default unsets the previous one. The default stage cannot be deleted.
7. **Soft Delete Jobs:** Deleting a job opening sets `deleted_at`. Soft-deleted jobs are excluded from list queries. Applications remain accessible for archival.
8. **Category Delete Protection:** Cannot delete a category that has active job openings referencing it (return 409).
9. **Question Delete Protection:** Cannot delete a custom question that is currently linked to a job opening (return 409).
10. **Stage Delete Protection:** Cannot delete a stage that has applications assigned to it. Must move applications to another stage first (return 409).
11. **Application Answers:** When creating an application, if the job has required custom questions, all required questions must have answers. Return 422 if required answers are missing.
12. **CV Upload:** CV file is uploaded to storage (files table) and linked via `cv_file_id`. Only PDF files accepted, max 5MB.
13. **Public Careers Listings:** Public listings show only `status = open` jobs where `start_date <= today AND end_date >= today`. Soft-deleted jobs are excluded.
14. **Public Application Submission — Required Fields:** Public apply requires `first_name`, `last_name`, `applicant_email`. All other fields (`applicant_phone`, `cv`, `cover_letter`, `linkedin_url`, `years_of_experience`) are optional. `applicant_phone` is optional — DB column is nullable and DTO does not enforce it. Answers to all `is_required = true` custom questions for the job must be supplied (422 if missing).
15. **Public Rate Limiting:** Maximum 5 applications per email address per hour to prevent abuse.
16. **Optional reCAPTCHA:** Deferred to M14 (Settings & Branding). Requires a global feature config toggle not yet designed. Not implemented in M09.

---

## NestJS Module Structure (file paths)

```
src/recruitment/
  recruitment.module.ts

  controllers/
    job-category.controller.ts
    job-opening.controller.ts
    job-application.controller.ts
    job-stage.controller.ts
    custom-question.controller.ts

  services/
    job-category.service.ts
    job-opening.service.ts
    job-application.service.ts
    job-stage.service.ts
    custom-question.service.ts
    recruitment-email.service.ts      # Handles stage-change email dispatch

  repositories/
    job-category.repository.ts
    job-opening.repository.ts
    job-application.repository.ts
    job-stage.repository.ts
    custom-question.repository.ts

  dto/
    create-job-category.dto.ts
    update-job-category.dto.ts
    create-job-opening.dto.ts
    update-job-opening.dto.ts
    job-opening-query.dto.ts
    create-job-stage.dto.ts
    update-job-stage.dto.ts
    create-custom-question.dto.ts
    update-custom-question.dto.ts
    create-application.dto.ts
    move-application-stage.dto.ts
    update-application-status.dto.ts
    create-application-note.dto.ts
    application-query.dto.ts

  enums/
    work-type.enum.ts
    experience-level.enum.ts
    job-status.enum.ts
    application-status.enum.ts
    question-type.enum.ts

  serializers/
    job-category.serializer.ts
    job-opening.serializer.ts
    job-opening-list.serializer.ts
    job-application.serializer.ts
    job-application-list.serializer.ts
    job-stage.serializer.ts
    custom-question.serializer.ts
    application-note.serializer.ts

  tests/
    job-category.controller.spec.ts
    job-opening.controller.spec.ts
    job-application.controller.spec.ts
    job-stage.controller.spec.ts
    custom-question.controller.spec.ts
    job-opening.service.spec.ts
    job-application.service.spec.ts
    recruitment.e2e-spec.ts
```

### Prisma Schema Addition

```
enum WorkType {
  full_time
  part_time
  contract
  internship
}

enum ExperienceLevel {
  entry
  junior
  mid
  senior
  lead
}

enum WorkMode {
  remote
  onsite
  hybrid
}

enum JobStatus {
  draft
  open
  closed
  archived
}

enum ApplicationStatus {
  new_status @map("new")
  in_review
  shortlisted
  rejected
  hired
}

enum QuestionType {
  text
  textarea
  select
  checkbox
  date
  file_upload
  toggle
}

model JobCategory {
  id          String    @id @db.Uuid
  name        String    @unique @db.VarChar(255)
  description String?   @db.Text
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")

  jobOpenings JobOpening[]

  @@map("job_categories")
}

model JobOpening {
  id               String          @id @db.Uuid
  title            String          @db.VarChar(255)
  slug             String          @unique @db.VarChar(255)
  departmentId     String          @map("department_id") @db.Uuid
  positionId       String          @map("position_id") @db.Uuid
  jobCategoryId    String?         @map("job_category_id") @db.Uuid
  workType         WorkType        @map("work_type")
  workMode         WorkMode?       @map("work_mode")
  experienceLevel  ExperienceLevel @map("experience_level")
  shortDescription String          @map("short_description") @db.VarChar(500)
  longDescription  String?         @map("long_description") @db.Text
  requirements     String?         @db.Text
  benefits         String?         @db.Text
  startDate        DateTime        @map("start_date") @db.Date
  endDate          DateTime        @map("end_date") @db.Date
  status           JobStatus       @default(draft)
  createdBy        String          @map("created_by") @db.Uuid
  deletedAt        DateTime?       @map("deleted_at")
  createdAt        DateTime        @default(now()) @map("created_at")
  updatedAt        DateTime        @updatedAt @map("updated_at")

  department       Department      @relation(fields: [departmentId], references: [id])
  position         Position        @relation(fields: [positionId], references: [id])
  category         JobCategory?    @relation(fields: [jobCategoryId], references: [id])
  creator          Admin           @relation(fields: [createdBy], references: [id])
  customQuestions  JobCustomQuestion[]
  applications     JobApplication[]

  @@map("job_openings")
}

model JobStage {
  id           String    @id @db.Uuid
  name         String    @db.VarChar(255)
  order        Int
  color        String?   @db.VarChar(7)
  emailSubject String?   @map("email_subject") @db.VarChar(255)
  emailBody    String?   @map("email_body") @db.Text
  sendEmail    Boolean   @default(true) @map("send_email")
  isDefault    Boolean   @default(false) @map("is_default")
  isActive     Boolean   @default(true) @map("is_active")
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")

  applications JobApplication[]

  @@map("job_stages")
}

model CustomQuestion {
  id           String       @id @db.Uuid
  questionText String       @map("question_text") @db.VarChar(500)
  questionType QuestionType @map("question_type")
  options      Json?        @db.JsonB
  isRequired   Boolean      @default(false) @map("is_required")
  isActive     Boolean      @default(true) @map("is_active")
  createdAt    DateTime     @default(now()) @map("created_at")
  updatedAt    DateTime     @updatedAt @map("updated_at")

  jobQuestions JobCustomQuestion[]
  answers      JobApplicationAnswer[]

  @@map("custom_questions")
}

model JobCustomQuestion {
  id               String @id @db.Uuid
  jobOpeningId     String @map("job_opening_id") @db.Uuid
  customQuestionId String @map("custom_question_id") @db.Uuid
  order            Int    @default(0)

  jobOpening     JobOpening     @relation(fields: [jobOpeningId], references: [id])
  customQuestion CustomQuestion @relation(fields: [customQuestionId], references: [id])

  @@unique([jobOpeningId, customQuestionId])
  @@map("job_custom_questions")
}

model JobApplication {
  id             String            @id @db.Uuid
  jobOpeningId   String            @map("job_opening_id") @db.Uuid
  jobStageId     String            @map("job_stage_id") @db.Uuid
  firstName      String            @map("first_name") @db.VarChar(255)
  lastName       String            @map("last_name") @db.VarChar(255)
  applicantEmail String            @map("applicant_email") @db.VarChar(255)
  applicantPhone String?           @map("applicant_phone") @db.VarChar(50)
  linkedinUrl    String?           @map("linkedin_url") @db.VarChar(500)
  coverLetter    String?           @map("cover_letter") @db.Text
  cvFileId       String?           @map("cv_file_id") @db.Uuid
  yearsOfExperience Int            @default(0) @map("years_of_experience")
  rating         Int?
  status         ApplicationStatus @default(new_status)
  appliedAt      DateTime          @default(now()) @map("applied_at")
  createdAt      DateTime          @default(now()) @map("created_at")
  updatedAt      DateTime          @updatedAt @map("updated_at")

  jobOpening JobOpening            @relation(fields: [jobOpeningId], references: [id])
  stage      JobStage              @relation(fields: [jobStageId], references: [id])
  cvFile     File?                 @relation(fields: [cvFileId], references: [id])
  answers    JobApplicationAnswer[]
  notes      JobApplicationNote[]

  @@map("job_applications")
}

model JobApplicationAnswer {
  id                String @id @db.Uuid
  jobApplicationId  String @map("job_application_id") @db.Uuid
  customQuestionId  String @map("custom_question_id") @db.Uuid
  answerText        String @map("answer_text") @db.Text
  createdAt         DateTime @default(now()) @map("created_at")

  application    JobApplication @relation(fields: [jobApplicationId], references: [id])
  customQuestion CustomQuestion @relation(fields: [customQuestionId], references: [id])

  @@unique([jobApplicationId, customQuestionId])
  @@map("job_application_answers")
}

model JobApplicationNote {
  id                String   @id @db.Uuid
  jobApplicationId  String   @map("job_application_id") @db.Uuid
  adminId           String   @map("admin_id") @db.Uuid
  note              String   @db.Text
  isInternal        Boolean  @default(true) @map("is_internal")
  createdAt         DateTime @default(now()) @map("created_at")

  application JobApplication @relation(fields: [jobApplicationId], references: [id])
  admin       Admin          @relation(fields: [adminId], references: [id])

  @@map("job_application_notes")
}
```

---

## Acceptance Criteria

- [ ] Job categories CRUD works with correct `{ status, message, data }` response format
- [ ] Job category name is unique; duplicate returns 409
- [ ] Cannot delete category with active job openings referencing it (409)
- [ ] Job openings CRUD works with pagination and all filters
- [ ] Job slug is auto-generated from title and globally unique
- [ ] Duplicate slug auto-appends `-N` suffix
- [ ] Job detail endpoint includes custom_questions and applications_count
- [ ] Soft delete on job sets deleted_at; soft-deleted jobs excluded from list queries
- [ ] Job opening validates department_id and position_id exist
- [ ] Pipeline stages CRUD works; stages are ordered by `order` field
- [ ] Only one stage can be `is_default = true`; setting new default unsets previous
- [ ] Default stage cannot be deleted (409)
- [ ] Stage with applications cannot be deleted (409)
- [ ] Custom questions CRUD works; validates options required for select/checkbox types
- [ ] Cannot delete question linked to a job opening (409)
- [ ] Application creation assigns to default stage if no stage specified
- [ ] Application creation validates required custom question answers
- [ ] Application detail includes answers and notes
- [ ] Moving application to new stage with email template sends email when `send_email=true`
- [ ] Moving application to new stage with `send_email=false` skips email
- [ ] Email template variables (applicant_name, job_title, stage_name) are replaced correctly
- [ ] Application status can be updated independently of stage
- [ ] Application notes can be added with internal/external flag
- [ ] CV file upload via storage abstraction works (PDF only, max 5MB)
- [ ] All list endpoints return paginated response with `meta` object
- [ ] Search filters work on jobs (by title) and applications (by applicant name/email)
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] All endpoints return 404 for non-existent resources
- [ ] Unit tests cover slug generation and deduplication
- [ ] Unit tests cover stage email dispatch logic
- [ ] Unit tests cover default stage assignment logic
- [ ] Unit tests cover required answer validation
- [ ] E2E tests cover all category endpoints (success, 401, 403, 404, 409, 422)
- [ ] E2E tests cover all job opening endpoints (success, 401, 403, 404, 422)
- [ ] E2E tests cover all application endpoints (success, 401, 403, 404, 422)
- [ ] E2E tests cover all stage endpoints (success, 401, 403, 404, 409, 422)
- [ ] E2E tests cover all custom question endpoints (success, 401, 403, 404, 409, 422)

---

## Implementation Notes

- Use a utility function for slug generation: `slugify(title)` that converts to kebab-case and checks uniqueness. If duplicate, query for existing slugs with same prefix and append next available number.
- Stage email dispatch uses `EventEmitter2` (NestJS built-in) — emit a `recruitment.stage_changed` event from the service; a dedicated `@OnEvent` listener in `RecruitmentEmailService` handles sending. Error-logged on failure. No Redis/Bull dependency. When M13 (Notification API) is built, migrate this listener to the Bull queue.
- Email template variable replacement is simple string interpolation: `body.replace('{{applicant_name}}', applicant.name)`.
- Stage email templates use single-language `email_subject` / `email_body` columns (not per-locale). HR authors in whichever language fits their deployment. No dual-column localization in v1.
- Seed 6 default pipeline stages via `prisma/seed.ts` alongside M03 role/permission seeds:

  | Order | Name | is_default | send_email | Default email body |
  |---|---|---|---|---|
  | 1 | Applied | true | true | "Thank you for applying to {{job_title}}. We have received your application and will be in touch shortly." |
  | 2 | Screening | false | false | null |
  | 3 | Interview | false | true | "We'd like to invite you to an interview for the {{job_title}} position. We will contact you to arrange a suitable time." |
  | 4 | Offer | false | true | "We are pleased to make you an offer for the {{job_title}} position. Please expect further details from us soon." |
  | 5 | Rejected | false | true | "Thank you for applying for {{job_title}}. After careful consideration, we regret that we will not be moving forward with your application." |
  | 6 | Hired | false | true | "Congratulations! We are thrilled to welcome you to the team for the {{job_title}} position. We will be in touch with onboarding details." |

  `Rejected` is a pipeline stage (not just an enum value) so stage-based email dispatch handles rejection emails. Stages are fully editable post-seed; only the default stage is delete-protected.
- For the Kanban view (frontend), the `GET /jobs/:id/applications` endpoint grouped by stage is sufficient. The frontend will group by `stage.id`.
- Consider adding an index on `job_applications.job_opening_id` and `job_applications.job_stage_id` for efficient queries.
- The `ApplicationStatus` enum in Prisma uses `new_status` mapped to `"new"` because `new` is a reserved keyword in some contexts.

---

## Log

| Date | Event | Notes |
|---|---|---|
