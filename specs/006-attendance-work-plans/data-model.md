# Phase 1 Data Model — M06 Attendance & Work Plans

Four new tables. No changes to existing M01–M05 tables. All FKs use `@db.Uuid`, all timestamps are `@db.Timestamptz`, snake_case column names via `@map`. Prisma `@@map` gives the snake_case table name.

---

## `work_plans`

### Columns

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | PK |
| `name` | `VARCHAR(255)` | NO | — | Free text; not unique (multiple "Standard Shift" allowed) |
| `start_time` | `TIME` | NO | — | Local wall-clock start (TZ-agnostic; interpreted in deployment `TZ`) |
| `end_time` | `TIME` | NO | — | Local wall-clock end; may be `< start_time` to denote cross-midnight |
| `working_days` | `JSONB` | NO | `'[]'` | Array of lowercase day strings; Zod-enforced enum on input |
| `grace_period_minutes` | `INTEGER` | NO | `0` | 0–60; additional minutes past `start_time` that are not counted late |
| `permission_minutes` | `INTEGER` | NO | `0` | 0–120; tracked but unused in M06 math (reserved for M07) |
| `is_default` | `BOOLEAN` | NO | `false` | At most one row may be `true` at a time (service-enforced) |
| `is_active` | `BOOLEAN` | NO | `true` | `false` hides from default list |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | Prisma-managed |

### Indexes
- `work_plans_pkey` on `id`
- `work_plans_is_default_idx` on `is_default` (partial `WHERE is_default = true` for fast default lookup)
- `work_plans_is_active_idx` on `is_active`

### Validation (Zod in `@hrm/dto`)

**`CreateWorkPlanSchema`**
| Field | Rule |
|---|---|
| `name` | `z.string().min(1).max(255)` |
| `start_time` | `z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm')` |
| `end_time` | `z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm')` — may be before `start_time` (cross-midnight) |
| `working_days` | `z.array(z.enum(['sunday','monday','tuesday','wednesday','thursday','friday','saturday'])).min(1)` |
| `grace_period_minutes` | `z.coerce.number().int().min(0).max(60).default(0)` |
| `permission_minutes` | `z.coerce.number().int().min(0).max(120).default(0)` |
| `is_default` | `z.coerce.boolean().default(false)` |
| `is_active` | `z.coerce.boolean().default(true)` |

**`UpdateWorkPlanSchema`** — All fields optional (`.partial()`).

**`AssignWorkPlanSchema`**
| Field | Rule |
|---|---|
| `employee_ids` | `z.array(z.string().uuid()).min(1)` |
| `effective_from` | `z.string().date()` — YYYY-MM-DD |
| `effective_to` | `z.string().date().optional().nullable()` — must be > `effective_from` if provided |

### Relationships
- `attendances: Attendance[]` — 1-to-many (nullable FK on the child side preserves history when plan is deleted)
- `employeeWorkPlans: EmployeeWorkPlan[]` — 1-to-many

### State transitions
```text
created (is_active=true, is_default=false)
 ├─ setDefault       → is_default=true  (service unsets any prior default in same tx)
 ├─ deactivate       → is_active=false  (hides from list; existing assignments unaffected)
 ├─ activate         → is_active=true
 └─ delete           → hard delete (blocked 409 if any active employee_work_plans row exists)
```

---

## `attendances`

### Columns

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | PK |
| `employee_id` | `UUID` | NO | — | FK → `employees.id`, `ON DELETE RESTRICT` (preserve history) |
| `work_plan_id` | `UUID` | YES | — | FK → `work_plans.id`, `ON DELETE SET NULL` (snapshot of active plan at check-in) |
| `date` | `DATE` | NO | — | The calendar date (in deployment `TZ`) the shift **starts** |
| `check_in_time` | `TIMESTAMPTZ` | YES | — | Full datetime (not TIME-only); supports overnight shifts |
| `check_out_time` | `TIMESTAMPTZ` | YES | — | Full datetime; may be next day for overnight shifts |
| `working_hours` | `DECIMAL(5,2)` | YES | — | `(check_out - check_in) minutes / 60`, rounded to 2 decimals |
| `missing_hours` | `DECIMAL(5,2)` | YES | — | `max(0, expected_hours - working_hours)` |
| `late_minutes` | `INTEGER` | NO | `0` | Ceiling minutes past `start_time + grace_period` |
| `is_manual` | `BOOLEAN` | NO | `false` | `true` iff created/edited by admin (employee self-service always `false`) |
| `notes` | `TEXT` | YES | — | Max 500 chars (Zod) |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | Prisma-managed |

### Constraints & indexes
- `attendances_pkey` on `id`
- `attendances_employee_date_key` **UNIQUE** on `(employee_id, date)` — enforces one record per employee per calendar-start-date
- `attendances_date_idx` on `date` (for admin date-range filter)
- `attendances_employee_id_date_idx` on `(employee_id, date)` — composite for employee history queries (partially redundant with the unique key but keeps descending `date` queries fast; Prisma generates from `@@unique`)
- `attendances_late_minutes_idx` on `late_minutes` (partial `WHERE late_minutes > 0` for `is_late` filter)

### Validation (Zod in `@hrm/dto`)

**`CreateAttendanceSchema`** (admin manual entry)
| Field | Rule |
|---|---|
| `employee_id` | `z.string().uuid()` — must exist, `deletedAt: null`, `status: active` |
| `date` | `z.string().date()` — must be today or earlier (service check in deployment TZ) |
| `check_in_time` | `z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm')` |
| `check_out_time` | `z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm').optional().nullable()` |
| `late_minutes` | `z.coerce.number().int().min(0).optional().default(0)` — admin may override |
| `notes` | `z.string().max(500).optional().nullable()` |

**Service combines** `date` + `check_in_time` → full `check_in_time` TIMESTAMP at TZ. If `check_out_time < check_in_time` on same date, treat as next-day (overnight).

**`UpdateAttendanceSchema`** (admin edit)
| Field | Rule |
|---|---|
| `check_in_time` | `z.string().regex(...)`.optional() |
| `check_out_time` | `z.string().regex(...)`.optional().nullable() |
| `late_minutes` | `z.coerce.number().int().min(0).optional()` |
| `notes` | `z.string().max(500).optional().nullable()` |

**`AttendanceQuerySchema`** (admin list)
| Field | Rule |
|---|---|
| `employee_id` | `z.string().uuid().optional()` |
| `department_id` | `z.string().uuid().optional()` — joins via `employee.departmentId` |
| `date_from` | `z.string().date().optional()` |
| `date_to` | `z.string().date().optional()` |
| `is_late` | `z.coerce.boolean().optional()` — when true: `late_minutes > 0` |
| `sort_by` | `z.enum(['date','created_at']).default('date')` |
| `sort_order` | `z.enum(['asc','desc']).default('desc')` |
| `page` | `z.coerce.number().int().min(1).default(1)` |
| `per_page` | `z.coerce.number().int().min(1).max(100).default(15)` |

**`EmployeeAttendanceQuerySchema`** (employee history)
| Field | Rule |
|---|---|
| `month` | `z.string().regex(/^\d{4}-(0[1-9]\|1[0-2])$/).optional()` — default: current month in deployment TZ |
| `page` | `z.coerce.number().int().min(1).default(1)` |
| `per_page` | `z.coerce.number().int().min(1).max(31).default(31)` |

**`AdminStatsQuerySchema`** — no params in M06 (always "today in deployment TZ").

**`EmployeeStatsQuerySchema`**
| Field | Rule |
|---|---|
| `month` | `z.string().regex(/^\d{4}-(0[1-9]\|1[0-2])$/).optional()` — default: current month |

### State transitions

```text
created (check_in_time NOT NULL, check_out_time NULL)
 ├─ check-out  → check_out_time NOT NULL, working_hours NOT NULL, missing_hours NOT NULL
 ├─ admin edit → any of (check_in_time, check_out_time, late_minutes, notes) re-derives working_hours / missing_hours on save
 └─ admin delete → hard delete + attendance_audits.action=delete row
```

Forgotten check-out: row stays in `(check_in_time NOT NULL, check_out_time NULL)` indefinitely. It does **not** block next-day check-in (the duplicate check uses `date = today`, not `check_out_time IS NULL`).

---

## `employee_work_plans` — assignment history

### Columns

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | PK |
| `employee_id` | `UUID` | NO | — | FK → `employees.id`, `ON DELETE CASCADE` |
| `work_plan_id` | `UUID` | NO | — | FK → `work_plans.id`, `ON DELETE RESTRICT` (delete-protection enforces this at service level too) |
| `effective_from` | `DATE` | NO | — | Inclusive |
| `effective_to` | `DATE` | YES | — | Inclusive; `NULL` = indefinite |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | No `updated_at` — rows are immutable except for `effective_to` when being ended |

### Indexes
- `employee_work_plans_pkey` on `id`
- `employee_work_plans_employee_id_effective_from_idx` on `(employee_id, effective_from DESC)` — fast "current plan for employee on date D"
- `employee_work_plans_work_plan_id_idx` on `work_plan_id` — used by work-plan delete-protection check

### Relationships
- `employee: Employee` (required)
- `workPlan: WorkPlan` (required)

### Invariants (service-enforced)
1. For any `(employee_id, date)`, at most one active row: `effective_from <= date AND (effective_to IS NULL OR effective_to >= date)`.
2. New assignments set `effective_to` on any earlier open row to `new.effective_from - 1 day`.
3. `effective_from` must not be in the past before an existing assignment's `effective_from` for the same employee (forward-only; see research §8).

---

## `attendance_audits` — admin mutation trail

### Columns

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | PK |
| `attendance_id` | `UUID` | YES | — | FK → `attendances.id`, `ON DELETE SET NULL` (audit survives hard delete of target) |
| `actor_admin_id` | `UUID` | NO | — | FK → `admins.id`, `ON DELETE RESTRICT` |
| `action` | `AttendanceAuditAction` ENUM | NO | — | `create` \| `update` \| `delete` |
| `before_json` | `JSONB` | YES | — | Full row prior to change (null when `action=create`) |
| `after_json` | `JSONB` | YES | — | Full row after change (null when `action=delete`) |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | |

### Indexes
- `attendance_audits_pkey` on `id`
- `attendance_audits_attendance_id_idx` on `attendance_id`
- `attendance_audits_actor_admin_id_idx` on `actor_admin_id`
- `attendance_audits_created_at_idx` on `created_at DESC` (for chronological replay)

### Write rules (enforced in `AttendanceService`, always inside the same tx)
- `POST /admin/attendance` → one audit row, `action=create`, `before_json=null`, `after_json=<full new row>`.
- `PUT /admin/attendance/:id` → one audit row, `action=update`, `before_json=<row before>`, `after_json=<row after>`.
- `DELETE /admin/attendance/:id` → one audit row, `action=delete`, `before_json=<row before>`, `after_json=null`.
- Employee self-service check-in/check-out → **no audit row** (distinguishable via `attendances.is_manual = false`).

---

## Prisma schema fragment (additions to `apps/api/prisma/schema.prisma`)

```prisma
// ── M06: Attendance & Work Plans ────────────────────────────────────────────

enum AttendanceAuditAction {
  create
  update
  delete
}

model WorkPlan {
  id                 String   @id @db.Uuid
  name               String   @db.VarChar(255)
  startTime          DateTime @map("start_time")  @db.Time()
  endTime            DateTime @map("end_time")    @db.Time()
  workingDays        Json     @map("working_days") @db.JsonB
  gracePeriodMinutes Int      @default(0) @map("grace_period_minutes")
  permissionMinutes  Int      @default(0) @map("permission_minutes")
  isDefault          Boolean  @default(false) @map("is_default")
  isActive           Boolean  @default(true)  @map("is_active")
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt          DateTime @updatedAt       @map("updated_at") @db.Timestamptz()

  attendances       Attendance[]
  employeeWorkPlans EmployeeWorkPlan[]

  @@index([isDefault], map: "work_plans_is_default_idx")
  @@index([isActive],  map: "work_plans_is_active_idx")
  @@map("work_plans")
}

model Attendance {
  id            String    @id @db.Uuid
  employeeId    String    @map("employee_id")    @db.Uuid
  workPlanId    String?   @map("work_plan_id")   @db.Uuid
  date          DateTime  @db.Date
  checkInTime   DateTime? @map("check_in_time")  @db.Timestamptz()
  checkOutTime  DateTime? @map("check_out_time") @db.Timestamptz()
  workingHours  Decimal?  @map("working_hours")  @db.Decimal(5, 2)
  missingHours  Decimal?  @map("missing_hours")  @db.Decimal(5, 2)
  lateMinutes   Int       @default(0) @map("late_minutes")
  isManual      Boolean   @default(false) @map("is_manual")
  notes         String?   @db.Text
  createdAt     DateTime  @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt     DateTime  @updatedAt       @map("updated_at") @db.Timestamptz()

  employee Employee   @relation(fields: [employeeId], references: [id], onDelete: Restrict)
  workPlan WorkPlan?  @relation(fields: [workPlanId], references: [id], onDelete: SetNull)
  audits   AttendanceAudit[]

  @@unique([employeeId, date], map: "attendances_employee_date_key")
  @@index([date],              map: "attendances_date_idx")
  @@map("attendances")
}

model EmployeeWorkPlan {
  id            String    @id @db.Uuid
  employeeId    String    @map("employee_id")    @db.Uuid
  workPlanId    String    @map("work_plan_id")   @db.Uuid
  effectiveFrom DateTime  @map("effective_from") @db.Date
  effectiveTo   DateTime? @map("effective_to")   @db.Date
  createdAt     DateTime  @default(now()) @map("created_at") @db.Timestamptz()

  employee Employee @relation(fields: [employeeId], references: [id], onDelete: Cascade)
  workPlan WorkPlan @relation(fields: [workPlanId], references: [id], onDelete: Restrict)

  @@index([employeeId, effectiveFrom(sort: Desc)], map: "employee_work_plans_emp_from_idx")
  @@index([workPlanId],                             map: "employee_work_plans_plan_idx")
  @@map("employee_work_plans")
}

model AttendanceAudit {
  id            String                 @id @db.Uuid
  attendanceId  String?                @map("attendance_id")    @db.Uuid
  actorAdminId  String                 @map("actor_admin_id")   @db.Uuid
  action        AttendanceAuditAction
  beforeJson    Json?                  @map("before_json") @db.JsonB
  afterJson     Json?                  @map("after_json")  @db.JsonB
  createdAt     DateTime               @default(now()) @map("created_at") @db.Timestamptz()

  attendance Attendance? @relation(fields: [attendanceId], references: [id], onDelete: SetNull)
  actor      Admin       @relation(fields: [actorAdminId], references: [id], onDelete: Restrict)

  @@index([attendanceId], map: "attendance_audits_attendance_id_idx")
  @@index([actorAdminId], map: "attendance_audits_actor_admin_id_idx")
  @@index([createdAt(sort: Desc)], map: "attendance_audits_created_at_idx")
  @@map("attendance_audits")
}
```

**Impact on existing models:**

- `Employee` needs the inverse relations added: `attendances: Attendance[]` and `employeeWorkPlans: EmployeeWorkPlan[]`.
- `Admin` needs the inverse relation added: `attendanceAudits: AttendanceAudit[]`.

These are Prisma-only additions — no SQL column change for existing tables.

---

## Response shapes (`@hrm/types`)

```ts
// packages/types/src/work-plan.ts
export type WorkingDay = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

export interface WorkPlanResource {
  id: string
  name: string
  start_time: string                       // 'HH:mm'
  end_time: string                         // 'HH:mm'
  working_days: WorkingDay[]
  grace_period_minutes: number
  permission_minutes: number
  is_default: boolean
  is_active: boolean
  employees_count: number                  // count of CURRENT active employee_work_plans rows
  created_at: string                       // ISO
  updated_at: string
}
```

```ts
// packages/types/src/attendance.ts
export interface AttendanceEmployeeRef {
  id: string
  name: string
  employee_id: string                      // the human-readable code, e.g. 'EMP-0001'
  department: { id: string; name: string } | null
}

export interface AttendanceResource {
  id: string
  employee: AttendanceEmployeeRef
  date: string                             // 'YYYY-MM-DD'
  check_in_time: string | null             // ISO (zone: deployment TZ)
  check_out_time: string | null
  working_hours: number | null
  missing_hours: number | null
  late_minutes: number
  is_late: boolean                         // derived: late_minutes > 0
  is_manual: boolean
  notes: string | null
  created_at: string
}

export interface AttendanceTodayResponse {
  is_checked_in: boolean
  check_in_time: string | null             // 'HH:mm:ss' for backward-compat with frontend display
  check_out_time: string | null
  late_minutes: number
  is_late: boolean
  working_hours: number | null
  missing_hours: number | null
}

export interface AttendanceDurationResponse {
  is_checked_in: boolean
  check_in_time: string | null             // 'HH:mm:ss'
  duration_minutes: number
  formatted: string                        // 'Xh Ym'
}

export interface EmployeeMonthlyStatsResponse {
  month: string                            // 'YYYY-MM'
  total_working_hours: number
  expected_working_hours: number
  missing_hours: number
  total_late_minutes: number
  late_days_count: number
  present_days_count: number
  absent_days_count: number
}

export interface AdminAttendanceStatsResponse {
  checked_in_today: number
  total_active_employees: number
  absent_today: number
  average_hours_today: number
  late_today: number
}

export interface CheckInResponse {
  attendance_id: string
  check_in_time: string                    // 'HH:mm:ss'
  late_minutes: number
  is_late: boolean
}

export interface CheckOutResponse {
  attendance_id: string
  check_in_time: string                    // 'HH:mm:ss'
  check_out_time: string                   // 'HH:mm:ss'
  working_hours: number
  missing_hours: number
  late_minutes: number
}
```

---

## Derived / computed fields

| Field | How computed |
|---|---|
| `is_late` (Attendance resource) | `late_minutes > 0` — derived in serializer |
| `employees_count` (WorkPlan resource) | `_count.employeeWorkPlans` filtered to current date: `where: { effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] }` |
| `late_today` (Admin stats) | Today's attendances with `late_minutes > 0`, count distinct `employee_id` |
| `absent_today` (Admin stats) | `total_active_employees - checked_in_today` (where today is a working day per their plan) |
| `average_hours_today` (Admin stats) | `avg(working_hours)` across today's attendances with non-null `check_out_time` |
| `expected_working_hours` (monthly) | Day-walk over month using active plan per day (see research §9) |
| `duration_minutes` (live) | `now() - check_in_time` in minutes, floored |
| `formatted` (live) | `${h}h ${m}m` where `h = floor(minutes/60)`, `m = minutes % 60` |
