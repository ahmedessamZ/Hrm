# HRM Platform — Database Schema

> **🌐 Stored data is locale-agnostic; user-facing display is bilingual.** The database stores names/descriptions/notes in whatever language the user typed (departments named in Arabic stay in Arabic; English names stay in English). What flows through i18n is the API's *response messages* (success/error envelope text, validation errors). If a future feature needs a column that itself needs translation (e.g. predefined holiday names that must localize for both audiences), use a JSONB column shaped like `{ "en": "...", "ar": "..." }` and document it here. Don't store hardcoded English-only values that are then surfaced as primary user-facing labels — that breaks Constitution Principle VI.

## Overview

- **Engine**: PostgreSQL 15
- **ORM**: Prisma 5 (schema-first)
- **Timestamps**: `created_at`, `updated_at` on every table
- **Soft deletes**: `deleted_at DateTime?` where noted
- **No multi-tenancy**: No `tenant_id` column anywhere
- **Encoding**: UTF-8 throughout — the database, the API, and the web client all store and serve Arabic text natively without escaping or transliteration.

## Primary keys

Every table's PK is declared as `id String @id @db.Uuid` in `schema.prisma`. There is **no `@default(uuid())`** — Prisma will not generate the value. IDs are injected at insert time by `IdGeneratorService` (NestJS-side, see `apps/api/src/common/id/`) or by `generateId(strategy)` (seed script).

The format depends on the deployment-level `ID_STRATEGY` env var:

| `ID_STRATEGY` | Format | Length | Sortable? | Default? |
|---|---|---|---|---|
| `uuid` | RFC 4122 v4 (`crypto.randomUUID()`) | 36 chars (with hyphens) | no | yes |
| `ulid` | Crockford base32 ULID | 26 chars (no hyphens) | yes (time-prefix) | — |

Both formats fit the `@db.Uuid` column type. Existing rows are not migrated when a deployment changes strategy — only new inserts use the new format.

In doc tables below, the `id` column is shown as `UUID` for short-hand. Read it as "string PK in whichever format `ID_STRATEGY` selects."

---

## Auth Tables

### admins
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| email | VARCHAR(255) | NOT NULL, UNIQUE | |
| phone | VARCHAR(50) | NULLABLE | |
| password | VARCHAR(255) | NOT NULL | bcrypt hashed |
| avatar | VARCHAR(500) | NULLABLE | File path or URL |
| is_active | BOOLEAN | DEFAULT true | |
| last_login_at | TIMESTAMP | NULLABLE | Tracks login activity |
| last_login_ip | VARCHAR(45) | NULLABLE | Tracks login IP |
| deleted_at | TIMESTAMP | NULLABLE | Soft delete |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### employees
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | VARCHAR(20) | NOT NULL, UNIQUE | Auto-generated dept-prefix (e.g., ENG001, MKT002) |
| name | VARCHAR(255) | NOT NULL | |
| email | VARCHAR(255) | NOT NULL, UNIQUE | Work email |
| personal_email | VARCHAR(255) | NULLABLE | Personal/secondary email |
| password | VARCHAR(255) | NOT NULL | bcrypt hashed |
| phone | VARCHAR(50) | NULLABLE | Personal phone |
| business_phone | VARCHAR(50) | NULLABLE | Work/office phone |
| department_id | UUID | FK → departments.id, NULLABLE | |
| position_id | UUID | FK → positions.id, NULLABLE | |
| reporting_to | UUID | FK → employees.id, NULLABLE | Self-referencing manager |
| hire_date | DATE | NULLABLE | Company date of joining |
| birth_date | DATE | NULLABLE | |
| gender | ENUM | NULLABLE | male, female |
| marital_status | ENUM | NULLABLE | single, married, divorced, widowed |
| nationality | VARCHAR(100) | NULLABLE | |
| national_id | VARCHAR(50) | NULLABLE | |
| address | TEXT | NULLABLE | |
| salary | DECIMAL(10,2) | NULLABLE | |
| level | ENUM | DEFAULT 'entry' | internship, entry, junior, mid, senior, lead, manager |
| contract_type | ENUM | NULLABLE | permanent, fulltime, parttime, freelance, credit_hours, internship |
| status | ENUM | DEFAULT 'active' | active, inactive, terminated, on_leave |
| avatar | VARCHAR(500) | NULLABLE | |
| social_insurance_status | ENUM | DEFAULT 'not_applicable' | not_applicable, pending, done |
| social_insurance_number | VARCHAR(100) | NULLABLE | |
| insurance_number | VARCHAR(100) | NULLABLE | Medical insurance number |
| insurance_provider | VARCHAR(255) | NULLABLE | Medical insurance provider |
| emergency_contact_name | VARCHAR(255) | NULLABLE | |
| emergency_contact_relation | VARCHAR(100) | NULLABLE | e.g., spouse, parent, sibling |
| emergency_contact_phone | VARCHAR(50) | NULLABLE | |
| password_set_at | TIMESTAMP | NULLABLE | Tracks initial password setup completion |
| notes | TEXT | NULLABLE | |
| deleted_at | TIMESTAMP | NULLABLE | Soft delete |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### refresh_tokens
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| token_hash | VARCHAR(255) | NOT NULL, UNIQUE | SHA-256 hash of token |
| user_type | ENUM | NOT NULL | admin, employee |
| user_id | UUID | NOT NULL | References admins.id or employees.id |
| expires_at | TIMESTAMP | NOT NULL | |
| revoked_at | TIMESTAMP | NULLABLE | Set when rotated or logged out |
| created_at | TIMESTAMP | DEFAULT now() | |

### password_reset_tokens
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| email | VARCHAR(255) | NOT NULL | |
| token_hash | VARCHAR(255) | NOT NULL, UNIQUE | SHA-256 hash of reset token |
| user_type | ENUM | NOT NULL | admin, employee |
| expires_at | TIMESTAMP | NOT NULL | |
| used_at | TIMESTAMP | NULLABLE | |
| created_at | TIMESTAMP | DEFAULT now() | |

---

## RBAC Tables

### roles
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(100) | NOT NULL, UNIQUE | Machine name (e.g., hr_manager) |
| display_name | VARCHAR(255) | NOT NULL | Human-readable |
| description | TEXT | NULLABLE | |
| target | ENUM | NOT NULL | admin, employee |
| is_system | BOOLEAN | DEFAULT false | System roles cannot be deleted |
| is_default | BOOLEAN | DEFAULT false | Assigned to new employees by default |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### permissions
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| key | VARCHAR(100) | NOT NULL, UNIQUE | e.g., employees.create, attendance.view |
| display_name | VARCHAR(255) | NOT NULL | |
| group | VARCHAR(100) | NOT NULL | Grouping for UI (e.g., employees, attendance) |
| created_at | TIMESTAMP | DEFAULT now() | |

### role_permissions
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| role_id | UUID | FK → roles.id | Composite PK |
| permission_id | UUID | FK → permissions.id | Composite PK |

### admin_roles
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| admin_id | UUID | FK → admins.id | Composite PK |
| role_id | UUID | FK → roles.id | Composite PK |

### employee_roles
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| employee_id | UUID | FK → employees.id | Composite PK |
| role_id | UUID | FK → roles.id | Composite PK |

---

## Organization Tables

### departments
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL, UNIQUE | |
| description | TEXT | NULLABLE | |
| parent_id | UUID | FK → departments.id, NULLABLE | Hierarchical |
| manager_id | UUID | FK → employees.id, NULLABLE | Department head |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### positions
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | NULLABLE | |
| department_id | UUID | FK → departments.id, NULLABLE | |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Unique constraint**: `(name, department_id)` — position names unique within same department.

---

## Attendance Tables

### work_plans
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| start_time | TIME | NOT NULL | e.g., 09:00 |
| end_time | TIME | NOT NULL | e.g., 17:00 |
| working_days | JSONB | NOT NULL | e.g., [1,2,3,4,5] (Mon-Fri) |
| grace_period_minutes | INTEGER | DEFAULT 0 | Late tolerance (old code: permission_minutes) |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| is_default | BOOLEAN | DEFAULT false | Auto-assigned to new employees |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### employee_work_plans
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | UUID | FK → employees.id, NOT NULL | |
| work_plan_id | UUID | FK → work_plans.id, NOT NULL | |
| effective_from | DATE | NOT NULL | When this assignment starts |
| effective_to | DATE | NULLABLE | NULL = currently active |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Unique constraint**: `(employee_id, work_plan_id, effective_from)`

### attendances
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | UUID | FK → employees.id, NOT NULL | |
| work_plan_id | UUID | FK → work_plans.id, NULLABLE | Preserves which plan was active that day |
| date | DATE | NOT NULL | |
| check_in | TIMESTAMP | NULLABLE | |
| check_out | TIMESTAMP | NULLABLE | |
| working_hours | DECIMAL(8,2) | DEFAULT 0 | Auto-calculated: check_out - check_in in hours |
| missing_hours | DECIMAL(8,2) | DEFAULT 0 | Auto-calculated: expected - actual hours |
| late_minutes | INTEGER | DEFAULT 0 | Auto-calculated from work plan |
| early_leave_minutes | INTEGER | DEFAULT 0 | Auto-calculated |
| overtime_minutes | INTEGER | DEFAULT 0 | |
| status | ENUM | DEFAULT 'present' | present, absent, late, half_day, on_leave, holiday |
| notes | TEXT | NULLABLE | |
| source | ENUM | DEFAULT 'manual' | manual, web, qr, mobile |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Unique constraint**: `(employee_id, date)` — one attendance record per employee per day.

### qr_codes
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| code | VARCHAR(255) | NOT NULL, UNIQUE | QR payload (crypto-random hex) |
| generated_by | UUID | FK → admins.id, NOT NULL | Admin who generated |
| expires_at | TIMESTAMP | NOT NULL | Short-lived |
| is_active | BOOLEAN | DEFAULT true | Can be deactivated |
| created_at | TIMESTAMP | DEFAULT now() | |

---

## Leave & Request Tables

### vacation_types
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | e.g., Annual Leave, Sick Leave |
| balance | INTEGER | NOT NULL | Days per year |
| is_paid | BOOLEAN | DEFAULT true | |
| unlock_after_months | INTEGER | DEFAULT 0 | Months after hire date to unlock |
| notice_days | INTEGER | DEFAULT 0 | Required advance notice in days |
| requires_approval | BOOLEAN | DEFAULT true | Per-type approval toggle |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| description | TEXT | NULLABLE | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Seeded defaults** (Egyptian Labor Law): Annual Leave (21d), Sick Leave (30d, immediate), Emergency Leave (3d), Maternity Leave (90d, 10mo unlock), Study Leave (10d, 6mo unlock), Bereavement Leave (3d), Marriage Leave (3d, 6mo unlock), Pilgrimage/Hajj Leave (30d, 60mo unlock), Military Service Leave (30d), Paternity Leave (3d).

### attendance_types
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | e.g., Overtime, Permission, WFH |
| description | TEXT | NULLABLE | |
| has_limit | BOOLEAN | DEFAULT false | Whether limits apply at all |
| max_hours_per_month | INTEGER | NULLABLE | Monthly hour cap |
| max_requests_per_month | INTEGER | NULLABLE | Monthly request count cap |
| max_hours_per_request | DECIMAL(5,2) | NULLABLE | Per-request hour cap |
| requires_approval | BOOLEAN | DEFAULT false | Per-type approval toggle |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Seeded defaults**: Overtime, Late Arrival, Early Leave, Night Shift, Holiday Work, Weekend Work, Remote Work, Shift Exchange, Training Hours, Compensatory Time.

### requests
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | UUID | FK → employees.id, NOT NULL | |
| type | ENUM | NOT NULL | vacation, attendance |
| vacation_type_id | UUID | FK → vacation_types.id, NULLABLE | Set when type=vacation |
| attendance_type_id | UUID | FK → attendance_types.id, NULLABLE | Set when type=attendance |
| start_date | DATE | NULLABLE | For vacation requests (date range) |
| end_date | DATE | NULLABLE | For vacation requests (date range) |
| request_date | DATE | NULLABLE | For attendance requests (single day) |
| start_time | TIME | NULLABLE | For time-based requests (permission) |
| end_time | TIME | NULLABLE | |
| hours | DECIMAL(5,2) | NULLABLE | For attendance requests (requested hours) |
| total_days | INTEGER | NULLABLE | Auto-calculated for vacation (excluding weekends/holidays) |
| reason | TEXT | NULLABLE | Employee justification |
| admin_notes | TEXT | NULLABLE | General notes from reviewer |
| status | ENUM | DEFAULT 'pending' | pending, approved, rejected, cancelled, escalated |
| reviewed_by | UUID | NULLABLE | References admins.id OR employees.id (manager) |
| reviewer_type | ENUM | NULLABLE | admin, employee — identifies which table reviewed_by references |
| reviewed_at | TIMESTAMP | NULLABLE | |
| rejection_reason | TEXT | NULLABLE | Specific rejection reason |
| escalated_to | UUID | FK → employees.id, NULLABLE | Manager escalation target |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Note**: `reviewed_by` + `reviewer_type` allows both admins and employee-managers to approve/reject requests.

---

## Holiday Table

### holidays
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | NULLABLE | |
| date | DATE | NOT NULL | Start date |
| end_date | DATE | NULLABLE | Multi-day holidays |
| type | ENUM | DEFAULT 'public' | public, religious, national, company |
| is_recurring | BOOLEAN | DEFAULT false | Repeats every year (match month/day only) |
| is_paid | BOOLEAN | DEFAULT true | |
| departments | JSONB | NULLABLE | Array of department UUIDs; NULL = all departments |
| color | VARCHAR(7) | DEFAULT '#3B82F6' | Hex color for calendar UI |
| is_active | BOOLEAN | DEFAULT true | Active/inactive toggle |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

---

## Recruitment Tables

### job_categories
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL, UNIQUE | e.g., Engineering, Marketing |
| is_active | BOOLEAN | DEFAULT true | |
| created_at | TIMESTAMP | DEFAULT now() | |

### job_stages
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | e.g., Applied, Screening, Interview |
| order | INTEGER | NOT NULL | Stage sequence |
| color | VARCHAR(7) | NULLABLE | Hex color for pipeline UI |
| email_subject | VARCHAR(255) | NULLABLE | Email subject template on stage move |
| email_body | TEXT | NULLABLE | Email body template on stage move |
| send_email | BOOLEAN | DEFAULT true | Whether stage change triggers email |
| is_default | BOOLEAN | DEFAULT false | Auto-assigned to new applications |
| is_active | BOOLEAN | DEFAULT true | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### custom_questions
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| title | VARCHAR(255) | NOT NULL | Question text |
| type | ENUM | NOT NULL | text, textarea, select, checkbox, date, file_upload, toggle |
| options | JSONB | NULLABLE | For select/checkbox/multi_select types |
| is_required | BOOLEAN | DEFAULT false | |
| is_active | BOOLEAN | DEFAULT true | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### job_custom_questions
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| job_id | UUID | FK → jobs.id, NOT NULL | |
| custom_question_id | UUID | FK → custom_questions.id, NOT NULL | |
| order | INTEGER | DEFAULT 0 | Question display order for this job |
| created_at | TIMESTAMP | DEFAULT now() | |

**Unique constraint**: `(job_id, custom_question_id)`

### jobs
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| title | VARCHAR(255) | NOT NULL | |
| slug | VARCHAR(300) | NOT NULL, UNIQUE | Auto-generated from title |
| short_description | TEXT | NULLABLE | Brief summary for listing cards |
| description | TEXT | NULLABLE | Full job description (rich text) |
| requirements | TEXT | NULLABLE | Job requirements (rich text) |
| benefits | TEXT | NULLABLE | Job benefits (rich text) |
| department_id | UUID | FK → departments.id, NULLABLE | |
| position_id | UUID | FK → positions.id, NULLABLE | |
| category_id | UUID | FK → job_categories.id, NULLABLE | |
| type | ENUM | NOT NULL | full_time, part_time, contract, internship |
| work_mode | ENUM | NULLABLE | remote, onsite, hybrid |
| experience_level | ENUM | NULLABLE | entry, junior, mid, senior, lead |
| location | VARCHAR(255) | NULLABLE | |
| salary_min | DECIMAL(10,2) | NULLABLE | |
| salary_max | DECIMAL(10,2) | NULLABLE | |
| status | ENUM | DEFAULT 'draft' | draft, open, closed, archived |
| openings | INTEGER | DEFAULT 1 | Number of positions to fill |
| start_date | DATE | NULLABLE | Application window start |
| end_date | DATE | NULLABLE | Application window end |
| created_by | UUID | FK → admins.id | |
| closed_at | TIMESTAMP | NULLABLE | |
| deleted_at | TIMESTAMP | NULLABLE | Soft delete |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### job_applications
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| job_id | UUID | FK → jobs.id, NOT NULL | |
| stage_id | UUID | FK → job_stages.id, NULLABLE | Current pipeline stage |
| first_name | VARCHAR(255) | NOT NULL | |
| last_name | VARCHAR(255) | NOT NULL | |
| applicant_email | VARCHAR(255) | NOT NULL | |
| applicant_phone | VARCHAR(50) | NULLABLE | |
| linkedin_url | VARCHAR(500) | NULLABLE | LinkedIn profile URL |
| years_of_experience | INTEGER | DEFAULT 0 | |
| resume_file_id | UUID | FK → files.id, NULLABLE | |
| cover_letter | TEXT | NULLABLE | |
| status | ENUM | DEFAULT 'new' | new, in_review, shortlisted, rejected, hired |
| rating | INTEGER | NULLABLE | 1-5 stars |
| applied_at | TIMESTAMP | DEFAULT now() | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### job_application_answers
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| application_id | UUID | FK → job_applications.id | |
| question_id | UUID | FK → custom_questions.id | |
| answer | TEXT | NULLABLE | |

**Unique constraint**: `(application_id, question_id)`

### job_application_notes
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| application_id | UUID | FK → job_applications.id | |
| admin_id | UUID | FK → admins.id | |
| note | TEXT | NOT NULL | |
| is_internal | BOOLEAN | DEFAULT true | Internal vs visible to applicant |
| created_at | TIMESTAMP | DEFAULT now() | |

---

## Asset Table

### assets
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| asset_id | VARCHAR(20) | NOT NULL, UNIQUE | Auto-generated (AST0001, AST0002) |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | NULLABLE | |
| serial_number | VARCHAR(100) | NULLABLE, UNIQUE | |
| category | VARCHAR(100) | NULLABLE | e.g., Laptop, Phone, Monitor |
| brand | VARCHAR(100) | NULLABLE | |
| model | VARCHAR(100) | NULLABLE | |
| status | ENUM | DEFAULT 'available' | available, assigned, under_repair, retired |
| condition | ENUM | DEFAULT 'good' | excellent, good, fair, poor |
| purchase_date | DATE | NULLABLE | |
| purchase_cost | DECIMAL(10,2) | NULLABLE | |
| warranty_months | INTEGER | NULLABLE | |
| warranty_expires_at | DATE | NULLABLE | Auto-calculated: purchase_date + warranty_months |
| location | VARCHAR(255) | NULLABLE | Physical location |
| assigned_to | UUID | FK → employees.id, NULLABLE | |
| assigned_at | DATE | NULLABLE | |
| is_active | BOOLEAN | DEFAULT true | |
| notes | TEXT | NULLABLE | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

---

## Document Tables

### document_folders
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | NULLABLE | |
| parent_id | UUID | FK → document_folders.id, NULLABLE | Hierarchical |
| color | VARCHAR(7) | DEFAULT '#1976D2' | Folder color for UI |
| is_private | BOOLEAN | DEFAULT false | Private folders restricted to creator |
| created_by | UUID | FK → admins.id, NOT NULL | Admin who created |
| deleted_at | TIMESTAMP | NULLABLE | Soft delete |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

### documents
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(255) | NOT NULL | |
| folder_id | UUID | FK → document_folders.id, NULLABLE | |
| file_id | UUID | FK → files.id, NOT NULL | |
| assigned_to | UUID | FK → employees.id, NULLABLE | NULL = shared with all |
| is_private | BOOLEAN | DEFAULT false | Private to assigned employee only |
| created_by | UUID | FK → admins.id, NOT NULL | Admin who uploaded |
| description | TEXT | NULLABLE | |
| metadata | JSONB | NULLABLE | Custom key-value metadata |
| last_accessed_at | TIMESTAMP | NULLABLE | Audit: last view/download |
| deleted_at | TIMESTAMP | NULLABLE | Soft delete |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

---

## Medical Insurance Table

### medical_records
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | UUID | FK → employees.id, NOT NULL | |
| insurance_status | ENUM | DEFAULT 'not_applicable' | not_applicable, pending, done |
| insurance_number | VARCHAR(100) | NULLABLE | Policy/insurance number |
| insurance_relation | ENUM | NULLABLE | self, spouse, child, parent |
| provider | VARCHAR(255) | NULLABLE | Insurance provider name |
| annual_cost | DECIMAL(10,2) | NULLABLE | |
| monthly_cost | DECIMAL(10,2) | NULLABLE | |
| activation_date | DATE | NULLABLE | Coverage start |
| deactivation_date | DATE | NULLABLE | Coverage end |
| notes | TEXT | NULLABLE | |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Note**: One employee can have multiple medical records (self + dependents).

---

## Notification Tables

### notifications
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| title | VARCHAR(255) | NOT NULL | |
| body | TEXT | NOT NULL | |
| type | ENUM | DEFAULT 'general' | general, request_update, announcement, system |
| target_type | ENUM | NOT NULL | all, department, position, individual |
| target_ids | JSONB | NULLABLE | Array of target IDs (dept/position/employee UUIDs) |
| data | JSONB | NULLABLE | Extra payload (action type, entity ID for deep linking) |
| sent_by | UUID | FK → admins.id, NULLABLE | NULL for system notifications |
| send_push | BOOLEAN | DEFAULT false | Whether to dispatch FCM push |
| recipients_count | INTEGER | DEFAULT 0 | Computed on creation |
| created_at | TIMESTAMP | DEFAULT now() | |

### notification_reads
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| notification_id | UUID | FK → notifications.id | |
| employee_id | UUID | FK → employees.id | |
| read_at | TIMESTAMP | NULLABLE | NULL = unread, set on read |

**Unique constraint**: `(notification_id, employee_id)`

### device_tokens
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| employee_id | UUID | FK → employees.id, NOT NULL | |
| token | VARCHAR(255) | NOT NULL | FCM device token |
| platform | ENUM | NOT NULL | android, ios |
| last_used_at | TIMESTAMP | NULLABLE | Token lifecycle tracking |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Unique constraint**: `(employee_id, platform)` — one token per platform per employee.

---

## Settings Table

### settings
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| key | VARCHAR(100) | NOT NULL, UNIQUE | |
| value | TEXT | NULLABLE | |
| type | ENUM | DEFAULT 'string' | string, boolean, integer, json, file |
| created_at | TIMESTAMP | DEFAULT now() | |
| updated_at | TIMESTAMP | auto-updated | |

**Default keys** (seeded on deployment):
- `company_name` — Company display name
- `logo_light` — Light theme logo (file UUID)
- `logo_dark` — Dark theme logo (file UUID)
- `primary_color` — Brand color hex (e.g., #3B82F6)
- `timezone` — Default timezone (e.g., Asia/Riyadh)
- `first_day_of_week` — 0 (Sunday) or 1 (Monday)
- `date_format` — e.g., DD/MM/YYYY
- `receiver_email` — Job application notification recipient
- `jira_api_url` — Jira instance URL (for M17)
- `jira_email` — Jira account email (for M17)
- `jira_api_token` — Jira API token, encrypted (for M17)
- `jira_project_key` — Jira project key (for M17)

---

## Storage Tables

### files
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| original_name | VARCHAR(255) | NOT NULL | |
| path | VARCHAR(500) | NOT NULL | Storage path |
| mime_type | VARCHAR(100) | NOT NULL | |
| size | INTEGER | NOT NULL | Bytes |
| disk | ENUM | DEFAULT 'local' | local, s3 |
| entity_type | VARCHAR(100) | NULLABLE | e.g., employee_avatar, document, logo, request_attachment |
| entity_id | UUID | NULLABLE | FK to the owning record |
| collection | VARCHAR(100) | NULLABLE | Grouping (avatar, document, resume, attachment) |
| created_at | TIMESTAMP | DEFAULT now() | |

### audit_logs
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_type | ENUM | NULLABLE | admin, employee, system |
| user_id | UUID | NULLABLE | |
| action | VARCHAR(100) | NOT NULL | e.g., created, updated, deleted, login |
| entity_type | VARCHAR(100) | NOT NULL | e.g., employee, department |
| entity_id | UUID | NULLABLE | |
| old_values | JSONB | NULLABLE | Before state |
| new_values | JSONB | NULLABLE | After state |
| ip_address | VARCHAR(45) | NULLABLE | |
| user_agent | TEXT | NULLABLE | |
| created_at | TIMESTAMP | DEFAULT now() | |

---

## Enums Summary

| Enum | Values |
|------|--------|
| Gender | male, female |
| MaritalStatus | single, married, divorced, widowed |
| EmployeeLevel | internship, entry, junior, mid, senior, lead, manager |
| ContractType | permanent, fulltime, parttime, freelance, credit_hours, internship |
| EmployeeStatus | active, inactive, terminated, on_leave |
| SocialInsuranceStatus | not_applicable, pending, done |
| AttendanceStatus | present, absent, late, half_day, on_leave, holiday |
| AttendanceSource | manual, web, qr, mobile |
| RequestType | vacation, attendance |
| RequestStatus | pending, approved, rejected, cancelled, escalated |
| AssetStatus | available, assigned, under_repair, retired |
| AssetCondition | excellent, good, fair, poor |
| JobType | full_time, part_time, contract, internship |
| WorkMode | remote, onsite, hybrid |
| ExperienceLevel | entry, junior, mid, senior, lead |
| JobStatus | draft, open, closed, archived |
| ApplicationStatus | new, in_review, shortlisted, rejected, hired |
| InsuranceStatus | not_applicable, pending, done |
| InsuranceRelation | self, spouse, child, parent |
| HolidayType | public, religious, national, company |
| NotificationType | general, request_update, announcement, system |
| TargetType | all, department, position, individual |
| UserType | admin, employee |
| ReviewerType | admin, employee |
| Platform | android, ios |
| QuestionType | text, textarea, select, checkbox, date, file_upload, toggle |
| SettingType | string, boolean, integer, json, file |
| StorageDisk | local, s3 |

---

## Indexes (Key)

- `admins`: `(email)` UNIQUE, `(deleted_at)`
- `employees`: `(email)` UNIQUE, `(employee_id)` UNIQUE, `(department_id)`, `(status)`, `(deleted_at)`
- `attendances`: `(employee_id, date)` UNIQUE, `(date)`, `(status)`, `(work_plan_id)`
- `employee_work_plans`: `(employee_id)`, `(work_plan_id)`, `(effective_from, effective_to)`
- `requests`: `(employee_id)`, `(status)`, `(type)`, `(start_date, end_date)`
- `notifications`: `(target_type)`, `(created_at)`
- `notification_reads`: `(notification_id, employee_id)` UNIQUE, `(employee_id, read_at)`
- `device_tokens`: `(employee_id, platform)` UNIQUE
- `refresh_tokens`: `(token_hash)` UNIQUE, `(user_type, user_id)`
- `password_reset_tokens`: `(token_hash)` UNIQUE, `(email, user_type)`
- `audit_logs`: `(entity_type, entity_id)`, `(user_type, user_id)`, `(created_at)`
- `files`: `(entity_type, entity_id)`
- `jobs`: `(slug)` UNIQUE, `(status)`, `(department_id)`
- `job_applications`: `(job_id)`, `(status)`, `(stage_id)`
- `job_custom_questions`: `(job_id, custom_question_id)` UNIQUE
- `holidays`: `(date)`, `(is_active)`
- `assets`: `(asset_id)` UNIQUE, `(serial_number)` UNIQUE, `(status)`, `(assigned_to)`
- `document_folders`: `(parent_id)`, `(created_by)`
- `documents`: `(folder_id)`, `(assigned_to)`, `(created_by)`
- `medical_records`: `(employee_id)`
- `settings`: `(key)` UNIQUE
