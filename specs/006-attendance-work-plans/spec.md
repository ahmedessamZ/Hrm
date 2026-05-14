# M06 — Attendance & Work Plans API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04
**Required by:** M07, M15, M16, M21, M29

---

## Spec

Attendance tracking and work plan management covering both HR Admin operations and Employee self-service check-in/out. HR Admins can view all attendance records, create manual entries, edit/delete records, manage work plans, and assign employees to schedules. Employees can check in/out, view their attendance history, poll their live working duration, and view monthly statistics. Late minutes are auto-calculated based on the employee's assigned work plan (start_time + grace_period_minutes).

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT with guards (JwtAuthGuard, AdminGuard, EmployeeGuard, RolesGuard).

---

## Scope

### In scope
- Admin: paginated attendance list with filters (employee, date range, department)
- Admin: manual attendance entry (for corrections or retroactive records)
- Admin: edit and delete attendance records
- Admin: attendance summary stats (headcount today, average hours, late count)
- Admin: work plan CRUD (start time, end time, working days, grace/permission minutes)
- Admin: assign employees to a work plan with effective dates
- Employee: view own attendance history (paginated, filtered by month)
- Employee: view today's check-in status
- Employee: check-in (with late minutes calculation)
- Employee: check-out (with working hours and missing hours calculation)
- Employee: poll live working duration (every 60 seconds from frontend)
- Employee: view monthly attendance stats (total hours, missing hours, late count, present/absent days)

### Out of scope
- QR code based check-in (M16)
- Geolocation-based attendance (future)
- Overtime calculation rules (future)
- Attendance reports export (M15)

---

## Clarifications

### Session 2026-04-20

- Q: How should forgotten check-outs be handled (employee checks in but never checks out that day)? → A: Allow next-day check-in; yesterday's record stays open (`check_out_time = null`) for admin correction
- Q: How should cross-day / overnight shifts be handled in schema and calculations? → A: Store `check_in_time` and `check_out_time` as full TIMESTAMPs (not TIME-only). Compute `working_hours = (check_out_time - check_in_time) in minutes / 60`. This naturally supports overnight shifts (e.g., 22:00 check-in → 06:00 next-day check-out); work plans may set `end_time < start_time` to denote a cross-midnight schedule.
- Q: How should check-in on a non-working day (not in the work plan's `working_days`) be handled? → A: Allow normally with no special flag. The record is created as a standard attendance row and counts toward `present_days_count`. Monthly stats still compute `expected_working_hours` from scheduled `working_days` only, so off-day work appears as additional hours above expected.
- Q: What timezone should be used for "today" / "current time" / date-boundary logic? → A: A single deployment timezone, configured via a `TZ` env var (e.g., `TZ=Africa/Cairo`). All "today", "current time", date boundaries, late calculations, and monthly-stats month boundaries use that zone. PaaS = one timezone per deployment; no per-employee timezones.
- Q: Should admin create/edit/delete of attendance records be audited? → A: Yes — dedicated `attendance_audits` table capturing `{attendance_id, actor_admin_id, action (create|update|delete), before_json, after_json, created_at}`. Every admin mutation on `attendances` writes one audit row inside the same transaction. Employee self-service check-in/check-out does NOT write to this table (derivable from `is_manual = false`).

---

## Database Tables

### `attendances` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `employee_id` | UUID | FK -> employees.id, NOT NULL |
| `work_plan_id` | UUID | FK -> work_plans.id, NULLABLE (preserves which plan was active) |
| `date` | DATE | NOT NULL |
| `check_in_time` | TIMESTAMP | NULLABLE (full datetime, not TIME-only, to support cross-day shifts) |
| `check_out_time` | TIMESTAMP | NULLABLE (full datetime, not TIME-only, to support cross-day shifts) |
| `working_hours` | DECIMAL(5,2) | NULLABLE (calculated on check-out) |
| `missing_hours` | DECIMAL(5,2) | NULLABLE (calculated on check-out) |
| `late_minutes` | INTEGER | NOT NULL, default 0 |
| `is_manual` | BOOLEAN | NOT NULL, default false |
| `notes` | TEXT | NULLABLE |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

**Unique constraint:** `(employee_id, date)` -- one attendance record per employee per day.

### `work_plans` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL |
| `start_time` | TIME | NOT NULL |
| `end_time` | TIME | NOT NULL |
| `working_days` | JSONB | NOT NULL (array of day strings) |
| `grace_period_minutes` | INTEGER | NOT NULL, default 0 |
| `permission_minutes` | INTEGER | NOT NULL, default 0 |
| `is_default` | BOOLEAN | NOT NULL, default false |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `attendance_audits` (Prisma model -- admin mutation audit trail)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `attendance_id` | UUID | FK -> attendances.id, **NULLABLE**, `ON DELETE SET NULL`. Rationale: attendance records are hard-deleted; this FK becomes `NULL` after the target row is removed so the audit row survives. The `before_json` column preserves the deleted row's id for forensic lookup. |
| `actor_admin_id` | UUID | FK -> admins.id, NOT NULL |
| `action` | ENUM | NOT NULL, values: `create`, `update`, `delete` |
| `before_json` | JSONB | NULLABLE (null for `create`) |
| `after_json` | JSONB | NULLABLE (null for `delete`) |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

Written within the same transaction as the admin mutation it describes. Not written for employee self-service check-in/check-out (those rows have `is_manual = false` and are distinguishable on `attendances` directly).

### `employee_work_plans` (Prisma model -- join/assignment table)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `employee_id` | UUID | FK -> employees.id, NOT NULL |
| `work_plan_id` | UUID | FK -> work_plans.id, NOT NULL |
| `effective_from` | DATE | NOT NULL |
| `effective_to` | DATE | NULLABLE (null = indefinite) |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/attendance` | Paginated attendance list with filters |
| POST | `/api/v1/admin/attendance` | Manual attendance entry |
| PUT | `/api/v1/admin/attendance/:id` | Edit attendance record |
| DELETE | `/api/v1/admin/attendance/:id` | Delete attendance record |
| GET | `/api/v1/admin/attendance/stats` | Summary stats (headcount, absent, avg hours, late) |
| GET | `/api/v1/admin/work-plans` | List all work plans |
| POST | `/api/v1/admin/work-plans` | Create work plan |
| GET | `/api/v1/admin/work-plans/:id` | Get work plan detail |
| PUT | `/api/v1/admin/work-plans/:id` | Update work plan |
| DELETE | `/api/v1/admin/work-plans/:id` | Delete work plan |
| POST | `/api/v1/admin/work-plans/:id/assign` | Assign employees to work plan |

### Employee Endpoints (guards: `EmployeeGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/attendance` | My attendance history (paginated) |
| GET | `/api/v1/employee/attendance/today` | Today's check-in status |
| POST | `/api/v1/employee/attendance/check-in` | Clock in |
| POST | `/api/v1/employee/attendance/check-out` | Clock out |
| GET | `/api/v1/employee/attendance/duration` | Live working duration since check-in |
| GET | `/api/v1/employee/attendance/stats` | Monthly attendance stats |

---

## Query Parameters

### GET `/api/v1/admin/attendance`

| Param | Type | Description |
|---|---|---|
| `employee_id` | UUID | Filter by specific employee |
| `department_id` | UUID | Filter by department |
| `date_from` | string (YYYY-MM-DD) | Start date range |
| `date_to` | string (YYYY-MM-DD) | End date range |
| `is_late` | boolean | Filter only late entries |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/employee/attendance`

| Param | Type | Description |
|---|---|---|
| `month` | string (YYYY-MM) | Filter by month. Default: current month |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 31, max: 31 |

### GET `/api/v1/employee/attendance/stats`

| Param | Type | Description |
|---|---|---|
| `month` | string (YYYY-MM) | Target month. Default: current month |

---

## Resource Shape (JSON examples)

### AttendanceResource (admin view)

```json
{
  "id": "uuid",
  "employee": {
    "id": "uuid",
    "name": "Ahmed Essam",
    "employee_id": "EMP-0001",
    "department": { "id": "uuid", "name": "Engineering" }
  },
  "date": "2025-01-15",
  "check_in_time": "09:05:00",
  "check_out_time": "17:30:00",
  "working_hours": 8.42,
  "missing_hours": 0,
  "late_minutes": 5,
  "is_late": true,
  "is_manual": false,
  "notes": null,
  "created_at": "2025-01-15T09:05:00.000Z"
}
```

### Check-in Response

```json
{
  "status": true,
  "message": "Checked in successfully",
  "data": {
    "attendance_id": "uuid",
    "check_in_time": "09:12:00",
    "late_minutes": 12,
    "is_late": true
  }
}
```

### Check-out Response

```json
{
  "status": true,
  "message": "Checked out successfully",
  "data": {
    "attendance_id": "uuid",
    "check_in_time": "09:12:00",
    "check_out_time": "17:30:00",
    "working_hours": 8.30,
    "missing_hours": 0,
    "late_minutes": 12
  }
}
```

### Duration Response (polling endpoint)

```json
{
  "status": true,
  "message": "Duration retrieved",
  "data": {
    "is_checked_in": true,
    "check_in_time": "09:12:00",
    "duration_minutes": 187,
    "formatted": "3h 7m"
  }
}
```

### Duration Response (not checked in)

```json
{
  "status": true,
  "message": "Duration retrieved",
  "data": {
    "is_checked_in": false,
    "check_in_time": null,
    "duration_minutes": 0,
    "formatted": "0h 0m"
  }
}
```

### Today Response

```json
{
  "status": true,
  "message": "Today's attendance retrieved",
  "data": {
    "is_checked_in": true,
    "check_in_time": "09:12:00",
    "check_out_time": null,
    "late_minutes": 12,
    "is_late": true,
    "working_hours": null,
    "missing_hours": null
  }
}
```

### Monthly Stats Response (employee)

```json
{
  "status": true,
  "message": "Monthly stats retrieved",
  "data": {
    "month": "2025-01",
    "total_working_hours": 168.5,
    "expected_working_hours": 176,
    "missing_hours": 7.5,
    "total_late_minutes": 45,
    "late_days_count": 3,
    "present_days_count": 22,
    "absent_days_count": 0
  }
}
```

### Admin Stats Response (dashboard summary)

```json
{
  "status": true,
  "message": "Attendance stats retrieved",
  "data": {
    "checked_in_today": 72,
    "total_active_employees": 87,
    "absent_today": 15,
    "average_hours_today": 7.8,
    "late_today": 8
  }
}
```

### WorkPlanResource

```json
{
  "id": "uuid",
  "name": "Standard Shift",
  "start_time": "09:00",
  "end_time": "17:00",
  "working_days": ["sunday", "monday", "tuesday", "wednesday", "thursday"],
  "grace_period_minutes": 15,
  "permission_minutes": 15,
  "is_default": true,
  "employees_count": 45,
  "created_at": "2023-01-15T00:00:00.000Z",
  "updated_at": "2023-01-15T00:00:00.000Z"
}
```

---

## Validation Rules

### Admin Manual Attendance Entry (CreateAttendanceDto)

| Field | Rules |
|---|---|
| `employee_id` | required, isUUID, exists in employees |
| `date` | required, isDate, must be today or before |
| `check_in_time` | required, matches HH:mm format |
| `check_out_time` | optional, matches HH:mm format. No ordering constraint vs `check_in_time`: if `check_out_time < check_in_time` on the same `date`, the service treats it as a next-day check-out (overnight shift). |
| `late_minutes` | optional, integer, min: 0, default: 0. Admin may supply explicit value; otherwise defaults to 0 (manual entries do NOT auto-calculate late, per Business Rule #4). |
| `notes` | optional, string, maxLength: 500 |

### Admin Update Attendance (UpdateAttendanceDto)

| Field | Rules |
|---|---|
| `check_in_time` | optional, matches HH:mm format |
| `check_out_time` | optional, matches HH:mm format. Overnight-aware: if the value is less than the stored `check_in_time` on the same `date`, the service interprets it as a next-day check-out. |
| `late_minutes` | optional, integer, min: 0 |
| `notes` | optional, string, maxLength: 500 |

### Create Work Plan (CreateWorkPlanDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255 |
| `start_time` | required, matches HH:mm format |
| `end_time` | required, matches HH:mm format (may be before start_time to denote a cross-midnight / overnight shift) |
| `working_days` | required, array, minLength: 1 |
| `working_days.*` | isEnum: sunday, monday, tuesday, wednesday, thursday, friday, saturday |
| `grace_period_minutes` | optional, integer, min: 0, max: 60, default: 0 |
| `permission_minutes` | optional, integer, min: 0, max: 120, default: 0 |
| `is_default` | optional, boolean, default: false |

### Update Work Plan (UpdateWorkPlanDto)

Same as create but all fields optional (PartialType).

### Assign Employees to Work Plan (AssignWorkPlanDto)

| Field | Rules |
|---|---|
| `employee_ids` | required, array, minLength: 1 |
| `employee_ids.*` | isUUID, exists in employees |
| `effective_from` | required, isDate |
| `effective_to` | optional, isDate, must be after effective_from |

---

## Business Rules

### Check-in Logic

```
1. Verify employee has no active check-in TODAY (no record where date = today AND check_out_time IS NULL).
   A prior day's record with NULL check_out_time does NOT block today's check-in (forgotten check-outs are left open for admin correction; see Work Plan Rules #7).
   -> If already checked in today, return 400: "Already checked in today"
2. Find employee's current work plan via employee_work_plans
   (where effective_from <= today AND (effective_to >= today OR effective_to IS NULL))
   -> If no work plan assigned, use the system default work plan (is_default = true)
   -> If no default work plan exists, return 400: "No work plan assigned"
3. Create attendance record:
   - employee_id = authenticated employee id
   - date = today
   - check_in_time = current time
   - work_plan_id = the resolved work plan's id (preserves which plan was active that day)
   - is_manual = false
4. Calculate late_minutes:
   - grace_deadline = work_plan.start_time + work_plan.grace_period_minutes
   - if check_in_time > grace_deadline: late_minutes = diff in minutes (rounded up)
   - else: late_minutes = 0
5. Return check-in response with attendance_id, check_in_time, late_minutes, is_late
```

### Check-out Logic

```
1. Find today's active check-in (record where date = today AND check_out_time IS NULL)
   -> If not checked in, return 400: "Not checked in today"
2. Find employee's current work plan (same logic as check-in)
3. Update record:
   - check_out_time = current timestamp (full datetime)
   - diff_minutes = (check_out_time - check_in_time) total minutes (datetime arithmetic — works correctly across midnight for overnight shifts)
   - working_hours = diff_minutes / 60, rounded to 2 decimal places
   - expected_minutes = diff(work_plan.start_time, work_plan.end_time) total minutes (if work_plan.end_time < work_plan.start_time, add 24h to end for cross-midnight shifts)
   - expected_hours = expected_minutes / 60
   - missing_hours = max(0, expected_hours - working_hours)
4. Return updated attendance record
```

### Monthly Stats Calculation

```
For the given month:
  - Get employee's work plan for that month
  - expected_working_days = count of work_plan.working_days that fall in the month
  - expected_working_hours = expected_working_days * daily_hours (from work plan)
  - total_working_hours = SUM(working_hours) from attendance records in that month
  - missing_hours = max(0, expected_working_hours - total_working_hours)
  - total_late_minutes = SUM(late_minutes) where late_minutes > 0
  - late_days_count = COUNT where late_minutes > 0
  - present_days_count = COUNT of attendance records in that month
  - absent_days_count = expected_working_days - present_days_count
```

### Work Plan Rules

1. Only ONE work plan can be `is_default = true`. Setting a new default unsets the previous one.
2. When assigning employees, existing overlapping assignments for those employees are ended (effective_to set to day before new effective_from).
3. Manual attendance entries always have `is_manual = true`.
4. Admin-created attendance entries do NOT auto-calculate late_minutes (admin can set any values).
5. Unique constraint on `(employee_id, date)` prevents duplicate attendance records.
6. Work plan cannot be deleted if employees are currently assigned to it (return 409).
7. Forgotten check-outs: if an employee checks in but never checks out that day, the record remains open (`check_out_time = null`, `working_hours = null`, `missing_hours = null`) indefinitely. The employee can still check in the next day. Admin is expected to retroactively correct the open record via `PUT /api/v1/admin/attendance/:id`. Open records count toward `present_days_count` but contribute 0 to `total_working_hours` in monthly stats until corrected.
8. Non-working day check-ins: check-in is permitted even on a day not listed in the employee's work plan `working_days`. The record is created as a standard attendance row (no special flag). `late_minutes` is still calculated against the work plan's `start_time + grace_period_minutes`. The record counts toward `present_days_count`. Monthly stats continue to derive `expected_working_days` / `expected_working_hours` from the scheduled `working_days` only, so off-day work naturally appears as additional hours above expected (not as a reduction of `missing_hours` below zero — `missing_hours` is still clamped to 0 minimum).
9. Admin mutation audit: every `POST`, `PUT`, and `DELETE` to `/api/v1/admin/attendance[/:id]` must write one row to `attendance_audits` inside the same Prisma transaction. `before_json` captures the full row prior to the change (null for `create`); `after_json` captures the full row after (null for `delete`). `actor_admin_id` is taken from the authenticated admin user. Employee self-service check-in/check-out does NOT write to this table.

---

## NestJS Module Structure (file paths)

The authoritative file layout is defined in [plan.md](./plan.md) > "Project Structure" and "File Inventory". Summary:

```
apps/api/src/attendance/
  attendance.module.ts
  attendance.controller.ts              # Admin: list, stats, manual create, edit, delete
  attendance-employee.controller.ts     # Employee: list, today, check-in, check-out, duration, stats
  attendance.service.ts                 # Orchestrator; owns transactions + audit writes
  services/                             # Pure calculators + Prisma-bound resolvers
    work-plan-resolver.service.ts
    late-calculator.service.ts
    working-hours-calculator.service.ts
    monthly-stats.service.ts
  serializers/
    attendance.serializer.ts
    attendance-today.serializer.ts
    attendance-duration.serializer.ts
    attendance-stats.serializer.ts
    admin-stats.serializer.ts
  interfaces/
    attendance-query.interface.ts
    audit-payload.interface.ts
  tests/                                # Service unit tests only (e2e deferred to M32)
    attendance.service.spec.ts
    attendance-check-in.service.spec.ts
    attendance-check-out.service.spec.ts
    monthly-stats.service.spec.ts

apps/api/src/work-plan/
  work-plan.module.ts
  work-plan.controller.ts
  work-plan.service.ts                  # CRUD + default-swap + assignment transaction
  serializers/
    work-plan.serializer.ts
  tests/
    work-plan.service.spec.ts

packages/dto/src/attendance/            # Zod schemas (shared frontend/backend)
  create-attendance.schema.ts
  update-attendance.schema.ts
  attendance-query.schema.ts
  employee-attendance-query.schema.ts
  employee-stats-query.schema.ts
  index.ts

packages/dto/src/work-plan/
  create-work-plan.schema.ts
  update-work-plan.schema.ts
  work-plan-query.schema.ts
  assign-work-plan.schema.ts
  index.ts

packages/types/src/
  attendance.ts                         # Response shapes (AttendanceResource, etc.)
  work-plan.ts
```

**Conventions (aligned with CLAUDE.md):**
- Flat `src/<feature>/` — no `src/` wrapper.
- No repository layer — services call `PrismaService` directly.
- Zod schemas live in `packages/dto/`, not co-located in `apps/api/src/<feature>/dto/`.
- Service unit tests only (`*.service.spec.ts`); end-to-end HTTP tests deferred to M32.

### Prisma Schema Addition

```
model Attendance {
  id            String    @id @db.Uuid
  employeeId    String    @map("employee_id") @db.Uuid
  workPlanId    String?   @map("work_plan_id") @db.Uuid
  date          DateTime  @db.Date
  checkInTime   DateTime? @map("check_in_time") @db.Timestamptz()
  checkOutTime  DateTime? @map("check_out_time") @db.Timestamptz()
  workingHours  Decimal?  @map("working_hours") @db.Decimal(5, 2)
  missingHours  Decimal?  @map("missing_hours") @db.Decimal(5, 2)
  lateMinutes   Int       @default(0) @map("late_minutes")
  isManual      Boolean   @default(false) @map("is_manual")
  notes         String?   @db.Text
  createdAt     DateTime  @default(now()) @map("created_at")
  updatedAt     DateTime  @updatedAt @map("updated_at")

  employee Employee @relation(fields: [employeeId], references: [id])
  workPlan WorkPlan? @relation(fields: [workPlanId], references: [id])

  @@unique([employeeId, date])
  @@map("attendances")
}

model WorkPlan {
  id                   String    @id @db.Uuid
  name                 String    @db.VarChar(255)
  startTime            DateTime  @map("start_time") @db.Time()
  endTime              DateTime  @map("end_time") @db.Time()
  workingDays          Json      @map("working_days") @db.JsonB
  gracePeriodMinutes   Int       @default(0) @map("grace_period_minutes")
  permissionMinutes    Int       @default(0) @map("permission_minutes")
  isDefault            Boolean   @default(false) @map("is_default")
  isActive             Boolean   @default(true)  @map("is_active")
  createdAt            DateTime  @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt            DateTime  @updatedAt       @map("updated_at") @db.Timestamptz()

  attendances       Attendance[]
  employeeWorkPlans EmployeeWorkPlan[]

  @@index([isDefault], map: "work_plans_is_default_idx")
  @@index([isActive],  map: "work_plans_is_active_idx")
  @@map("work_plans")
}

model AttendanceAudit {
  id             String   @id @db.Uuid
  attendanceId   String?  @map("attendance_id") @db.Uuid
  actorAdminId   String   @map("actor_admin_id") @db.Uuid
  action         AttendanceAuditAction
  beforeJson     Json?    @map("before_json") @db.JsonB
  afterJson      Json?    @map("after_json") @db.JsonB
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz()

  attendance Attendance? @relation(fields: [attendanceId], references: [id], onDelete: SetNull)
  admin      Admin       @relation(fields: [actorAdminId], references: [id], onDelete: Restrict)

  @@index([attendanceId])
  @@index([actorAdminId])
  @@index([createdAt(sort: Desc)])
  @@map("attendance_audits")
}

enum AttendanceAuditAction {
  create
  update
  delete
}

model EmployeeWorkPlan {
  id            String    @id @db.Uuid
  employeeId    String    @map("employee_id") @db.Uuid
  workPlanId    String    @map("work_plan_id") @db.Uuid
  effectiveFrom DateTime  @map("effective_from") @db.Date
  effectiveTo   DateTime? @map("effective_to") @db.Date
  createdAt     DateTime  @default(now()) @map("created_at")

  employee Employee @relation(fields: [employeeId], references: [id])
  workPlan WorkPlan @relation(fields: [workPlanId], references: [id])

  @@map("employee_work_plans")
}
```

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/attendance` returns paginated list with correct filters (employee_id, date_from, date_to, department_id)
- [ ] `GET /api/v1/admin/attendance` supports `is_late` filter for only late entries
- [ ] `POST /api/v1/admin/attendance` creates manual attendance entry with `is_manual = true`
- [ ] `POST /api/v1/admin/attendance` returns 409 if attendance record already exists for that employee+date
- [ ] `PUT /api/v1/admin/attendance/:id` updates attendance record fields
- [ ] `PUT /api/v1/admin/attendance/:id` returns 404 for non-existent record
- [ ] `DELETE /api/v1/admin/attendance/:id` deletes attendance record
- [ ] `GET /api/v1/admin/attendance/stats` returns checked_in_today, total_active_employees, absent_today, average_hours_today, late_today
- [ ] `GET /api/v1/admin/work-plans` returns all work plans with `employees_count`
- [ ] `POST /api/v1/admin/work-plans` creates work plan
- [ ] `POST /api/v1/admin/work-plans` with `is_default: true` unsets previous default work plan
- [ ] `PUT /api/v1/admin/work-plans/:id` updates work plan fields
- [ ] `DELETE /api/v1/admin/work-plans/:id` returns 409 if employees are currently assigned
- [ ] `POST /api/v1/admin/work-plans/:id/assign` assigns employees with effective dates
- [ ] `POST /api/v1/admin/work-plans/:id/assign` ends overlapping existing assignments
- [ ] `GET /api/v1/employee/attendance` returns only the authenticated employee's attendance history
- [ ] `GET /api/v1/employee/attendance?month=2025-01` filters by month correctly
- [ ] `GET /api/v1/employee/attendance/today` returns correct check-in status
- [ ] `GET /api/v1/employee/attendance/today` returns null fields when not checked in
- [ ] `POST /api/v1/employee/attendance/check-in` creates attendance record and calculates `late_minutes` correctly
- [ ] `POST /api/v1/employee/attendance/check-in` returns 400 if already checked in today
- [ ] `POST /api/v1/employee/attendance/check-in` returns 400 if no work plan assigned and no default exists
- [ ] `POST /api/v1/employee/attendance/check-in` respects grace_period_minutes (not late if within grace period)
- [ ] `POST /api/v1/employee/attendance/check-out` sets check_out_time, calculates working_hours and missing_hours
- [ ] `POST /api/v1/employee/attendance/check-out` returns 400 if not checked in today
- [ ] `GET /api/v1/employee/attendance/duration` returns is_checked_in, duration_minutes, formatted ("Xh Ym")
- [ ] `GET /api/v1/employee/attendance/duration` returns `is_checked_in: false` and zero duration when not checked in
- [ ] `GET /api/v1/employee/attendance/stats` returns correct monthly totals for working hours, missing hours, late count, present/absent days
- [ ] `GET /api/v1/employee/attendance/stats` correctly accounts for expected working days from work plan
- [ ] Employee A cannot see Employee B's attendance records
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] Unique constraint on (employee_id, date) is enforced
- [ ] Unit tests cover check-in logic (late calculation, double check-in prevention)
- [ ] Unit tests cover check-out logic (working hours, missing hours calculation)
- [ ] Unit tests cover monthly stats calculation
- [ ] E2E tests cover all admin attendance endpoints
- [ ] E2E tests cover all admin work plan endpoints
- [ ] E2E tests cover all employee attendance endpoints
- [ ] `POST /api/v1/admin/attendance` writes one `attendance_audits` row with `action = create`, null `before_json`, populated `after_json`, and the authenticated admin's id
- [ ] `PUT /api/v1/admin/attendance/:id` writes one `attendance_audits` row with `action = update`, populated `before_json` and `after_json`
- [ ] `DELETE /api/v1/admin/attendance/:id` writes one `attendance_audits` row with `action = delete`, populated `before_json`, null `after_json`
- [ ] Employee self-service check-in/check-out does NOT write to `attendance_audits`
- [ ] Overnight / cross-midnight shifts compute `working_hours` correctly via datetime diff (e.g., 22:15 in → 06:10 out = 7.92 hours)
- [ ] Check-in is NOT blocked on days outside `work_plan.working_days`
- [ ] Open (forgotten-checkout) records from prior days do not block next-day check-in

---

## Implementation Notes

- Use Prisma transactions for check-in/check-out to prevent race conditions.
- The duration polling endpoint should be lightweight (no joins, just read the current attendance record).
- For monthly stats, use Prisma `aggregate` and `groupBy` for efficient queries.
- Working days in JSONB should be stored as lowercase strings: `["sunday", "monday", ...]`.
- `check_in_time` and `check_out_time` are stored as full `TIMESTAMP` values (PostgreSQL `timestamptz`), not `TIME`. All diffs are computed as datetime arithmetic in minutes, which naturally handles overnight / cross-midnight shifts.
- Work plan `start_time` and `end_time` remain `TIME` (recurring daily schedule). When `end_time < start_time`, treat as cross-midnight (add 24h to end for duration math).
- Timezone: the deployment's timezone is set via the `TZ` env var (e.g., `TZ=Africa/Cairo`). All date/time calculations — "today", `date = today`, the month boundary for monthly stats, grace-period comparisons — must be evaluated in this zone. In NestJS, prefer a small utility (e.g., `dayjs` with `utc` + `timezone` plugins, or `luxon`) that reads the configured zone once from config and is used everywhere instead of `new Date()` ad hoc.
- The `is_late` computed field (`late_minutes > 0`) is derived, not stored.

---

## Log

| Date | Event | Notes |
|---|---|---|
