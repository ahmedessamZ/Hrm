---
description: "Task list for M06 — Attendance & Work Plans API"
---

# Tasks: M06 — Attendance & Work Plans API

**Input**: Design documents from `/specs/006-attendance-work-plans/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included at the **service-unit** level (`*.service.spec.ts`), per spec.md acceptance criteria ("Unit tests cover …") and research.md §10. End-to-end HTTP tests are **deferred to M32** (same precedent as M05).

**Organization**: Tasks are grouped by user story. Each user story is independently testable after Phase 2 foundation is complete. US1 is the 🎯 MVP (employees can clock in/out).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

Monorepo (Turborepo + pnpm). Backend in `apps/api/`, shared packages in `packages/dto` and `packages/types`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Install new dependency, extend env validation, extend permission catalog.

- [ ] T001 Install `dayjs@^1.11.13` in `apps/api/package.json` dependencies (plugins `utc` and `timezone` ship with dayjs core — no additional packages). Run `pnpm install` at repo root to update the lockfile.
- [ ] T002 [P] Add `TZ: z.string().default('UTC')` to `envSchema` in `apps/api/src/config/env.validation.ts`. Update `.env.example` at `apps/api/.env.example` (create if missing) with `TZ=Africa/Cairo` as documented example.
- [ ] T003 [P] Add `ATTENDANCE_DELETE: 'attendance.delete'` constant to the `PERMISSIONS` object in `apps/api/src/rbac/constants/permissions.ts`, inside the Attendance group.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, migration, seeds, shared time service, module skeletons, shared types. Nothing user-story-specific lands here.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T004 Extend `apps/api/prisma/schema.prisma`: add `enum AttendanceAuditAction { create update delete }`, `model WorkPlan`, `model Attendance`, `model EmployeeWorkPlan`, `model AttendanceAudit` per [data-model.md](./data-model.md) Prisma fragment. Also add inverse relations `attendances Attendance[]` + `employeeWorkPlans EmployeeWorkPlan[]` on the existing `Employee` model, and `attendanceAudits AttendanceAudit[]` on the existing `Admin` model.
- [ ] T005 Generate the migration: create directory `apps/api/prisma/migrations/20260420000000_m06_attendance_work_plans/` and write `migration.sql` that creates the enum, the four new tables (`work_plans`, `attendances`, `employee_work_plans`, `attendance_audits`), their FKs (with the correct `ON DELETE` actions per [data-model.md](./data-model.md)), and all indexes (including the partial `work_plans_is_default_idx WHERE is_default = true`).
- [ ] T006 Update `apps/api/src/rbac/prisma/seed-data.ts`: append `{ key: PERMISSIONS.ATTENDANCE_DELETE, displayName: 'Delete Attendance', group: 'attendance' }` to `DEFAULT_PERMISSIONS`; grant `PERMISSIONS.ATTENDANCE_DELETE` to the HR Manager role (and any other role that already holds `attendance.update`) in `DEFAULT_ROLE_PERMISSIONS`.
- [ ] T007 [P] Create `apps/api/src/common/time/time.service.ts`: `@Injectable()` wrapping `dayjs` + `utc` + `timezone` plugins. Read `TZ` from `ConfigService` once in the constructor. Expose `now(): Dayjs`, `today(): Dayjs` (date-only at 00:00 in zone), `parseHmOn(hm: string, onDate: Dayjs): Dayjs` (combine `HH:mm` with a date in zone), `diffMinutes(a: Dayjs, b: Dayjs): number`, `formatHms(d: Dayjs): string`, `formatIsoDate(d: Dayjs): string`, `monthRange(yyyymm: string): { start: Dayjs, end: Dayjs }`, `isWorkingDay(d: Dayjs, workingDays: string[]): boolean`.
- [ ] T008 [P] Create `apps/api/src/common/time/time.module.ts`: `@Global() @Module({ providers: [TimeService], exports: [TimeService] })`. Register it once in `apps/api/src/app.module.ts` imports.
- [ ] T009 [P] Create `packages/types/src/attendance.ts` with all response interfaces listed in [data-model.md](./data-model.md) (`AttendanceEmployeeRef`, `AttendanceResource`, `AttendanceTodayResponse`, `AttendanceDurationResponse`, `EmployeeMonthlyStatsResponse`, `AdminAttendanceStatsResponse`, `CheckInResponse`, `CheckOutResponse`).
- [ ] T010 [P] Create `packages/types/src/work-plan.ts` with `WorkingDay` union and `WorkPlanResource` interface per [data-model.md](./data-model.md).
- [ ] T011 Update `packages/types/src/index.ts`: add `export * from './attendance';` and `export * from './work-plan';` (alphabetically ordered with existing exports).
- [ ] T012 Create `apps/api/src/attendance/attendance.module.ts` as a skeleton: `@Module({ imports: [PrismaModule, RbacModule], controllers: [], providers: [], exports: [] })`. Controllers and providers are added in per-story tasks. Do NOT register in `app.module.ts` yet — T014 will handle that once at least one controller exists.
- [ ] T013 [P] Create `apps/api/src/work-plan/work-plan.module.ts` as a skeleton: `@Module({ imports: [PrismaModule, RbacModule], controllers: [], providers: [], exports: [] })`.
- [ ] T014 Update `apps/api/src/app.module.ts` to import `AttendanceModule` and `WorkPlanModule` (add to the `imports` array). App must still compile with the empty skeletons.
- [ ] T015 Run `pnpm --filter @hrm/api db:migrate` (from repo root) to apply the migration created in T005, then `pnpm --filter @hrm/api db:seed` to apply the permission seed update from T006.

**Checkpoint**: Foundation ready — `pnpm --filter @hrm/api dev` starts cleanly, 4 new tables exist, `attendance.delete` permission is seeded, `TimeService` is available globally. User story implementation can now begin.

---

## Phase 3: User Story 1 — Employee Check-In / Check-Out / Live Duration (Priority: P1) 🎯 MVP

**Goal**: An authenticated employee can clock in, see their current status, poll their live working duration, and clock out. Late-minute and working-hour calculations work correctly including across midnight (overnight shifts).

**Independent Test**: Seed one default work plan (Standard Shift 09:00–17:00, Sun–Thu, grace 15 min). Log in as an employee. `POST /api/v1/employee/attendance/check-in` at 09:12 returns `late_minutes: 0` (within grace). `GET /api/v1/employee/attendance/today` returns `is_checked_in: true`. `GET /api/v1/employee/attendance/duration` returns a live `formatted: "Xh Ym"`. `POST /api/v1/employee/attendance/check-out` returns `working_hours` computed correctly. A second `check-in` the same day returns 400 "Already checked in today". An overnight Night Shift (22:00→06:00) employee can check in at 22:05 and check out at 06:10 next day with `working_hours ≈ 8.08`.

### Implementation for User Story 1

- [ ] T016 [P] [US1] Create `apps/api/src/attendance/services/late-calculator.service.ts`: `@Injectable()` with a pure method `calculate(checkInDt: Dayjs, plan: { startTime: string | Date; gracePeriodMinutes: number }, tz: string): number`. Returns `0` if check-in is at or before `start_time + grace_period_minutes`; otherwise `Math.ceil(diffMinutes)` past the grace deadline. Normalize `plan.startTime` (which may come from Prisma as a `Date` — use only the H:mm portion in TZ on the same calendar date as `checkInDt`).
- [ ] T017 [P] [US1] Create `apps/api/src/attendance/services/working-hours-calculator.service.ts`: `@Injectable()` with `workingHours(checkIn: Dayjs, checkOut: Dayjs): number` (= `diffMinutes(checkOut, checkIn) / 60`, rounded to 2 decimals), `expectedHours(plan: { startTime; endTime }): number` (handles `endTime < startTime` by adding 24h), and `missingHours(expected: number, actual: number): number` (= `max(0, expected - actual)`, rounded to 2 decimals).
- [ ] T018 [P] [US1] Create `apps/api/src/attendance/services/work-plan-resolver.service.ts`: `@Injectable()` with `resolveForEmployee(employeeId: string, onDate: Dayjs): Promise<WorkPlan | null>`. Logic: query `employee_work_plans` where `employeeId` matches and `effective_from <= onDate AND (effective_to IS NULL OR effective_to >= onDate)`, ordered by `effective_from DESC LIMIT 1`, joined to `workPlan`. If none, fallback to `prisma.workPlan.findFirst({ where: { isDefault: true } })`. Throws `BadRequestException('No work plan assigned')` only if BOTH lookups return null — the service should throw; callers decide when to catch.
- [ ] T019 [P] [US1] Create `apps/api/src/attendance/interfaces/audit-payload.interface.ts`: export `AttendanceSnapshot` type (shape of the `before_json` / `after_json` JSONB — mirrors the `attendances` row keys as snake_case). Used later by US5.
- [ ] T020 [US1] Create `apps/api/src/attendance/attendance.service.ts` — the orchestrator. First version implements only check-in and check-out (other methods added in later user stories). Constructor injects `PrismaService`, `TimeService`, `WorkPlanResolverService`, `LateCalculatorService`, `WorkingHoursCalculatorService`. Methods:
  - `checkIn(employeeId: string): Promise<CheckInResponse>` — wraps `prisma.$transaction`: resolves the plan via `WorkPlanResolverService`, attempts `tx.attendance.create({ data: { employeeId, date: today, checkInTime: now, workPlanId, lateMinutes, isManual: false } })`. Catches Prisma `P2002` → `BadRequestException('Already checked in today')`. Returns `{ attendance_id, check_in_time, late_minutes, is_late }`.
  - `checkOut(employeeId: string): Promise<CheckOutResponse>` — wraps `prisma.$transaction`: `tx.attendance.updateMany({ where: { employeeId, date: today, checkOutTime: null }, data: { checkOutTime, workingHours, missingHours } })`. If `count === 0`, throw `BadRequestException('Not checked in today')`. Re-fetch and return the row.
- [ ] T021 [US1] Create `apps/api/src/attendance/serializers/attendance-today.serializer.ts`: pure function `toTodayResponse(row: Attendance | null, tz: string): AttendanceTodayResponse`. Returns the all-null shape when `row` is null.
- [ ] T022 [US1] Create `apps/api/src/attendance/serializers/attendance-duration.serializer.ts`: pure function `toDurationResponse(row: Attendance | null, timeService: TimeService): AttendanceDurationResponse`. If row exists and `checkOutTime IS NULL`, compute `duration_minutes = now - checkInTime`, `formatted = 'Xh Ym'`. Otherwise return the not-checked-in shape.
- [ ] T023 [US1] Create `apps/api/src/attendance/attendance-employee.controller.ts` with routes:
  - `POST /api/v1/employee/attendance/check-in` → `AttendanceService.checkIn(@CurrentUser())`
  - `POST /api/v1/employee/attendance/check-out` → `AttendanceService.checkOut(@CurrentUser())`
  - `GET /api/v1/employee/attendance/today` → fetch today's row and pass through `toTodayResponse`
  - `GET /api/v1/employee/attendance/duration` → fetch today's row and pass through `toDurationResponse`; apply `@Throttle({ default: { limit: 120, ttl: 60_000 } })`.
  - Controller-level guards: `@UseGuards(EmployeeGuard)`. No per-route `@Permissions()` — employee self-service has no RBAC gates beyond `EmployeeGuard`.
- [ ] T024 [US1] Update `apps/api/src/attendance/attendance.module.ts`: add `AttendanceEmployeeController` to `controllers`, and `AttendanceService, WorkPlanResolverService, LateCalculatorService, WorkingHoursCalculatorService` to `providers`.
- [ ] T025 [US1] Seed a default work plan row on first boot (idempotent). Extend `apps/api/prisma/seed.ts` to `prisma.workPlan.upsert({ where: { name: 'Standard Shift' }, update: {}, create: { name: 'Standard Shift', startTime: new Date('1970-01-01T09:00:00Z'), endTime: new Date('1970-01-01T17:00:00Z'), workingDays: ['sunday','monday','tuesday','wednesday','thursday'], gracePeriodMinutes: 15, isDefault: true } })`. (Name is not unique in schema; use `findFirst + upsert-by-id` pattern or guard with a seed marker row.)

### Tests for User Story 1 (per spec acceptance criteria)

- [ ] T026 [P] [US1] Create `apps/api/src/attendance/tests/attendance-check-in.service.spec.ts`. Mock `PrismaService`, `TimeService`, `WorkPlanResolverService`, `LateCalculatorService`. Assertions:
  - Creates attendance row when none exists for today
  - Throws `BadRequestException('Already checked in today')` when Prisma throws `P2002`
  - Uses `WorkPlanResolverService` to pick a plan; when resolver returns null, rethrows `BadRequestException('No work plan assigned')`
  - Passes the resolved `workPlanId` into the created row (snapshot)
  - Non-working-day check-in is NOT blocked (still creates the record per clarification Q3)
  - Late-minute value comes from `LateCalculatorService.calculate` and is stored verbatim
  - `is_late = late_minutes > 0` in the response
- [ ] T027 [P] [US1] Create `apps/api/src/attendance/tests/attendance-check-out.service.spec.ts`:
  - Updates the open row for today; throws `BadRequestException('Not checked in today')` when `updateMany.count === 0`
  - `working_hours` computed via `WorkingHoursCalculatorService.workingHours(in, out)`, rounded to 2 decimals
  - Overnight case: checkIn 22:05 previous day, checkOut 06:10 today → working hours ≈ 8.08
  - `missing_hours = max(0, expected - working)` — if actual > expected (off-day overtime), returns 0
- [ ] T028 [P] [US1] Create `apps/api/src/attendance/tests/working-hours-calculator.service.spec.ts` (pure unit):
  - Same-day shift: 09:00 in, 17:00 out → 8.00
  - Overnight: 22:15 in, 06:10 out next day → 7.92
  - Expected hours for overnight plan 22:00–06:00 → 8.00
  - Missing hours clamped at 0 when working exceeds expected
- [ ] T029 [P] [US1] Create `apps/api/src/attendance/tests/late-calculator.service.spec.ts` (pure unit):
  - In at 09:00 with plan 09:00 grace 0 → late_minutes = 0 (exact match not late)
  - In at 09:15 with plan 09:00 grace 15 → late_minutes = 0 (within grace)
  - In at 09:16 with plan 09:00 grace 15 → late_minutes = 1 (just past grace)
  - In at 22:05 with plan 22:00 grace 10 on overnight shift → late_minutes = 0

**Checkpoint**: US1 fully functional. Employees can clock in/out against a seeded default work plan; overnight & grace-period math verified by unit tests.

---

## Phase 4: User Story 2 — Employee Attendance History & Monthly Stats (Priority: P2)

**Goal**: Authenticated employee can view their own paginated attendance history (filterable by month) and a month's summary statistics (total working hours, expected working hours, missing hours, late days, present/absent days).

**Independent Test**: After the same employee from US1 has checked in/out for several days across two months, `GET /api/v1/employee/attendance?month=YYYY-MM` returns only that month's rows for that employee (not other employees). `GET /api/v1/employee/attendance/stats?month=YYYY-MM` returns correct `total_working_hours` (sum of `working_hours`), `expected_working_hours` (day-walk of the work plan's working_days across the month), `late_days_count` (rows with `late_minutes > 0`), `present_days_count` (row count), `absent_days_count` (expected_working_days - present_days_count).

### Implementation for User Story 2

- [ ] T030 [P] [US2] Create `packages/dto/src/attendance/employee-attendance-query.schema.ts` with Zod schema per [data-model.md](./data-model.md): `month` (optional `YYYY-MM` regex, defaults to current month in deployment TZ in the service), `page`, `per_page` (default 31, max 31).
- [ ] T031 [P] [US2] Create `packages/dto/src/attendance/employee-stats-query.schema.ts`: `month` optional, same regex.
- [ ] T032 [P] [US2] Create `packages/dto/src/attendance/index.ts` exporting both schemas (more are added in later stories; keep the file and append).
- [ ] T033 [US2] Update `packages/dto/src/index.ts`: add `export * from './attendance';` (alongside existing `employee`, `department`, etc.) — single re-export line handles current and future attendance schemas.
- [ ] T034 [P] [US2] Create `apps/api/src/attendance/services/monthly-stats.service.ts`: `@Injectable()` with `compute(employeeId: string, yyyymm: string): Promise<EmployeeMonthlyStatsResponse>`. Algorithm per research §9 and data-model.md: compute `monthRange` via `TimeService.monthRange`, day-walk [start..end] resolving the active `WorkPlan` per day (fallback to default), accumulate `expected_working_days` and `expected_working_hours`, then aggregate actuals via `prisma.attendance.aggregate` + `groupBy` for the month range. Clamp `missing_hours = max(0, expected - actual_total)`.
- [ ] T035 [US2] Create `apps/api/src/attendance/serializers/attendance.serializer.ts`: `toAttendanceResource(row: Attendance & { employee: { id, name, employeeId, department }, ... }, tz: string): AttendanceResource` — maps Prisma row to the wire shape, derives `is_late`, formats `date` as ISO date and times as ISO timestamps.
- [ ] T036 [P] [US2] Create `apps/api/src/attendance/serializers/attendance-stats.serializer.ts`: pass-through (the monthly service already returns the final shape); one function `toMonthlyStatsResponse(v: EmployeeMonthlyStatsResponse): EmployeeMonthlyStatsResponse` so the controller stays symmetric.
- [ ] T037 [US2] Extend `apps/api/src/attendance/attendance.service.ts` with two methods:
  - `listForEmployee(employeeId: string, query: EmployeeAttendanceQuery): Promise<{ data: Attendance[]; meta: PaginationMeta }>` — Prisma `findMany` with `where: { employeeId, date: { gte: monthStart, lte: monthEnd } }`, `orderBy: { date: 'desc' }`, pagination.
  - `monthlyStatsForEmployee(employeeId: string, yyyymm: string)` — delegates to `MonthlyStatsService`.
- [ ] T038 [US2] Extend `apps/api/src/attendance/attendance-employee.controller.ts` with two routes:
  - `GET /api/v1/employee/attendance` → validates query with `ZodValidationPipe(employeeAttendanceQuerySchema)`, calls `listForEmployee`, serializes each row.
  - `GET /api/v1/employee/attendance/stats` → validates query, calls `monthlyStatsForEmployee`.
- [ ] T039 [US2] Update `apps/api/src/attendance/attendance.module.ts`: add `MonthlyStatsService` to providers.

### Tests for User Story 2

- [ ] T040 [P] [US2] Create `apps/api/src/attendance/tests/monthly-stats.service.spec.ts`:
  - Day-walk counts only `working_days` in the month
  - Employee with two plans in the same month (mid-month reassignment) — expected hours are the sum of per-day plan durations, not `days × first_plan_duration`
  - Missing hours clamped to 0 when actuals ≥ expected (off-day overtime)
  - Late days count reflects only `late_minutes > 0` rows
  - Absent days = expected_working_days - present_days_count
- [ ] T041 [P] [US2] Add cases to `apps/api/src/attendance/tests/attendance.service.spec.ts` (or create it fresh with these) verifying `listForEmployee` filters by `(employeeId, date range)` and never returns another employee's rows.

**Checkpoint**: US2 fully functional. Employees see their history and monthly stats.

---

## Phase 5: User Story 3 — Admin Work Plan Management (Priority: P3)

**Goal**: HR admins can list, create, read, update, delete work plans and assign employees to a plan with effective dates. The `is_default` singleton invariant is enforced (setting a new default unsets the previous). Delete is blocked (409) if the plan has any current employee assignments. Overlapping assignments are ended automatically on new assignment.

**Independent Test**: As HR admin, `POST /admin/work-plans` creates plan "Night Shift" (22:00–06:00, grace 10, `is_default: false`); response includes the new id. `PUT /admin/work-plans/:id` with `is_default: true` flips the default — listing shows `Standard Shift.is_default = false`. `POST /admin/work-plans/:id/assign` with `[employeeA]` and `effective_from: today` creates an `employee_work_plans` row. A second `POST .../assign` with `[employeeA]` and `effective_from: +7days` ends the first row's `effective_to` to `+6days`. `DELETE /admin/work-plans/:id` returns 409 when a current assignment exists; returns 200 after the assignment is ended.

### Implementation for User Story 3

- [ ] T042 [P] [US3] Create `packages/dto/src/work-plan/create-work-plan.schema.ts` per [data-model.md](./data-model.md) `CreateWorkPlanSchema` (`HH:mm` regex for times, enum for working_days, integer bounds for grace/permission minutes).
- [ ] T043 [P] [US3] Create `packages/dto/src/work-plan/update-work-plan.schema.ts` — `createWorkPlanSchema.partial()`.
- [ ] T044 [P] [US3] Create `packages/dto/src/work-plan/work-plan-query.schema.ts`: `search` (string), `is_active` (bool or 'all'), `sort_by` (`name` | `created_at`), `sort_order` (`asc` | `desc`), `page`, `per_page` (default 15, max 100).
- [ ] T045 [P] [US3] Create `packages/dto/src/work-plan/assign-work-plan.schema.ts` per `AssignWorkPlanSchema` (`employee_ids[]` uuids, `effective_from` date, `effective_to` optional date > from).
- [ ] T046 [P] [US3] Create `packages/dto/src/work-plan/index.ts` exporting all four schemas.
- [ ] T047 [US3] Update `packages/dto/src/index.ts`: add `export * from './work-plan';`.
- [ ] T048 [P] [US3] Create `apps/api/src/work-plan/serializers/work-plan.serializer.ts`: `toWorkPlanResource(row: WorkPlan & { _count: { employeeWorkPlans: number } }): WorkPlanResource` — maps to wire shape, formats `start_time` / `end_time` as `HH:mm`, returns `employees_count` from `_count`.
- [ ] T049 [US3] Create `apps/api/src/work-plan/work-plan.service.ts`. Constructor: `PrismaService`, `TimeService`. Methods:
  - `list(query)` — paginated list with optional `search` (case-insensitive on `name`) and `is_active` filter (`'all'` returns both active and inactive; `true`/`false` filters accordingly). Include `_count: { employeeWorkPlans: { where: { effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] } } }`.
  - `get(id)` — single plan with same `_count`; 404 if missing.
  - `create(dto)` — in a transaction: if `is_default`, `updateMany({ where: { isDefault: true }, data: { isDefault: false } })` first; then `create`.
  - `update(id, dto)` — in a transaction: same default-swap logic if `is_default` transitions to `true`; then `update`.
  - `delete(id)` — in a transaction: count current assignments via `prisma.employeeWorkPlan.count({ where: { workPlanId: id, OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] } })`; if > 0, throw `ConflictException` with `errors: { employee_assignments_count: [count.toString()] }`; else `delete`.
  - `assignEmployees(workPlanId, dto)` — in a transaction: validate plan exists and employees exist. For each `employee_id`, find overlapping rows (`effectiveTo IS NULL OR effectiveTo >= dto.effective_from`); reject with `BadRequestException` if any existing row has `effectiveFrom > dto.effective_from` (forward-only, research §8); set each overlapping row's `effectiveTo = dto.effective_from - 1 day`; insert the new row. Return `{ assigned_count, ended_count }`.
- [ ] T050 [US3] Create `apps/api/src/work-plan/work-plan.controller.ts` routes:
  - `GET /api/v1/admin/work-plans` → `@Permissions(PERMISSIONS.WORK_PLANS_VIEW)`
  - `POST /api/v1/admin/work-plans` → `@Permissions(PERMISSIONS.WORK_PLANS_CREATE)`
  - `GET /api/v1/admin/work-plans/:id` → `@Permissions(PERMISSIONS.WORK_PLANS_VIEW)`
  - `PUT /api/v1/admin/work-plans/:id` → `@Permissions(PERMISSIONS.WORK_PLANS_UPDATE)`
  - `DELETE /api/v1/admin/work-plans/:id` → `@Permissions(PERMISSIONS.WORK_PLANS_DELETE)`
  - `POST /api/v1/admin/work-plans/:id/assign` → `@Permissions(PERMISSIONS.WORK_PLANS_ASSIGN)`
  - Controller-level: `@UseGuards(AdminGuard, PermissionsGuard)`. Body/query validated with `ZodValidationPipe` against the matching schemas.
- [ ] T051 [US3] Update `apps/api/src/work-plan/work-plan.module.ts`: add `WorkPlanController` and `WorkPlanService` to controllers/providers.

### Tests for User Story 3

- [ ] T052 [P] [US3] Create `apps/api/src/work-plan/tests/work-plan.service.spec.ts`:
  - Create with `is_default: true` unsets the previous default
  - Update flipping `is_default: true` unsets the previous default
  - Delete blocked (409) when `employeeWorkPlan.count > 0`
  - Delete allowed when no current assignments
  - Assign ends overlapping rows (`effectiveTo` set to `from - 1 day`)
  - Assign rejects with 400 if any existing row's `effectiveFrom > new.effectiveFrom`

**Checkpoint**: US3 fully functional. HR can manage work plans and assignments.

---

## Phase 6: User Story 4 — Admin Attendance Oversight (Priority: P4)

**Goal**: HR admins can list all attendance records with filters (employee, department, date range, `is_late`) and see a today's-summary dashboard tile (headcount, absent, average hours, late count).

**Independent Test**: After several employees have checked in today, `GET /admin/attendance/stats` returns `checked_in_today`, `total_active_employees`, `absent_today`, `average_hours_today`, `late_today` with correct counts. `GET /admin/attendance?department_id=:id&is_late=true` returns only late entries in that department.

### Implementation for User Story 4

- [ ] T053 [P] [US4] Create `packages/dto/src/attendance/attendance-query.schema.ts` (admin list) per [data-model.md](./data-model.md) `AttendanceQuerySchema` — `employee_id`, `department_id`, `date_from`, `date_to`, `is_late`, `sort_by`, `sort_order`, `page`, `per_page`.
- [ ] T054 [US4] Update `packages/dto/src/attendance/index.ts` to re-export the new admin query schema.
- [ ] T055 [P] [US4] Create `apps/api/src/attendance/interfaces/attendance-query.interface.ts` — TS type inferred from the admin query Zod schema.
- [ ] T056 [P] [US4] Create `apps/api/src/attendance/serializers/admin-stats.serializer.ts`: `toAdminStatsResponse(raw: { checkedInToday, totalActive, absent, avgHours, late }): AdminAttendanceStatsResponse`.
- [ ] T057 [US4] Extend `apps/api/src/attendance/attendance.service.ts` with:
  - `listForAdmin(query: AttendanceQuery): Promise<{ data, meta }>` — Prisma `findMany` with filters (`employeeId`, `employee.departmentId` (via relational filter), `date` range, `lateMinutes > 0` when `is_late=true`); `include: { employee: { include: { department: { select: { id, name } } } } }`.
  - `todayStats(): Promise<AdminAttendanceStatsResponse>` — four aggregates bounded to `date = today` in TZ: `count(distinct employeeId)` for `checked_in_today`; total active employees via `prisma.employee.count({ where: { status: 'active', deletedAt: null } })`; `absent_today = total_active_employees - checked_in_today` (clamped ≥ 0); `avg(working_hours)` for rows with non-null `check_out_time`; count where `late_minutes > 0`.
- [ ] T058 [US4] Create `apps/api/src/attendance/attendance.controller.ts` (the admin controller; separate from employee) with routes:
  - `GET /api/v1/admin/attendance` → `@Permissions(PERMISSIONS.ATTENDANCE_VIEW)`
  - `GET /api/v1/admin/attendance/stats` → `@Permissions(PERMISSIONS.ATTENDANCE_VIEW_REPORTS)`
  - Guards: `@UseGuards(AdminGuard, PermissionsGuard)`. No POST/PUT/DELETE yet — US5 adds those to this same file.
- [ ] T059 [US4] Update `apps/api/src/attendance/attendance.module.ts`: add `AttendanceController` to `controllers`.

### Tests for User Story 4

- [ ] T060 [P] [US4] Extend `apps/api/src/attendance/tests/attendance.service.spec.ts` with cases for `listForAdmin`:
  - `employee_id` filter
  - `department_id` joins through `employee.departmentId`
  - `date_from` / `date_to` inclusive range
  - `is_late: true` returns only `late_minutes > 0` rows
  - Pagination meta is accurate
  - `todayStats` returns correct counts with mocked `prisma.attendance.aggregate` / `count`

**Checkpoint**: US4 fully functional. HR dashboard list + stats working.

---

## Phase 7: User Story 5 — Admin Manual Attendance Entry, Edit, Delete (with Audit) (Priority: P5)

**Goal**: HR admins can create a manual attendance record (for retroactive corrections), edit any attendance record, and delete an attendance record. **Every admin mutation writes exactly one `attendance_audits` row inside the same transaction** capturing the action, actor, and before/after snapshots. Employee self-service check-in/out does NOT write to the audit table.

**Independent Test**: As HR admin, `POST /admin/attendance` with `employee_id`, `date: yesterday`, `check_in_time: "09:00"`, `check_out_time: "17:30"` returns a new record with `is_manual: true`. One `attendance_audits` row exists with `action=create`, `before_json=null`, `after_json=<new row>`, `actor_admin_id=<logged-in admin>`. `POST` again with same `(employee_id, date)` returns 409. `PUT /admin/attendance/:id` with `{ notes: "…" }` returns the updated row; audit row appended with `action=update`, populated `before_json` and `after_json`. `DELETE /admin/attendance/:id` returns 200; audit row appended with `action=delete`, populated `before_json`, `after_json=null`. Verify employee self-service check-in creates NO audit row.

### Implementation for User Story 5

- [ ] T061 [P] [US5] Create `packages/dto/src/attendance/create-attendance.schema.ts` per [data-model.md](./data-model.md) `CreateAttendanceSchema` (employee_id UUID, date past-or-today, HH:mm times, optional late_minutes override, optional notes maxLength 500).
- [ ] T062 [P] [US5] Create `packages/dto/src/attendance/update-attendance.schema.ts` per `UpdateAttendanceSchema` — partial-style, optional fields.
- [ ] T063 [US5] Update `packages/dto/src/attendance/index.ts` to re-export the two new schemas.
- [ ] T064 [US5] Extend `apps/api/src/attendance/attendance.service.ts` with:
  - `createManual(actorAdminId: string, dto: CreateAttendanceDto): Promise<AttendanceResource>` — in `prisma.$transaction`: parse `date + check_in_time` into full TIMESTAMPTZ via `TimeService.parseHmOn`; if `check_out_time` present, same. If `check_out_time < check_in_time` on same date, add 24h (overnight). Compute `working_hours`, `missing_hours`, and respect any provided `late_minutes` override (otherwise default 0 per spec — admin manual entries do NOT auto-calc late, see spec Business Rule #4). `tx.attendance.create({ data: { ..., isManual: true } })`. Then `tx.attendanceAudit.create({ data: { attendanceId: created.id, actorAdminId, action: 'create', beforeJson: null, afterJson: serializeSnapshot(created) } })`. Return serialized resource.
  - `updateRecord(actorAdminId: string, id: string, dto: UpdateAttendanceDto)` — in `$transaction`: fetch current row (404 if missing), apply updates, re-derive `working_hours` / `missing_hours` if time fields changed, write the `update` audit row with `beforeJson = snapshot(before)`, `afterJson = snapshot(after)`.
  - `deleteRecord(actorAdminId: string, id: string)` — in `$transaction`: fetch current row (404 if missing), write `delete` audit row with `beforeJson = snapshot(before)`, `afterJson = null`, then `tx.attendance.delete({ where: { id } })`. The audit FK `attendance_id` becomes null via `ON DELETE SET NULL`; the `before_json` still carries the id.
  - All three methods return via the serializer. Prisma `P2002` on create maps to `ConflictException('An attendance record already exists for that employee and date')`.
- [ ] T065 [US5] Extend `apps/api/src/attendance/attendance.controller.ts` with routes:
  - `POST /api/v1/admin/attendance` → `@Permissions(PERMISSIONS.ATTENDANCE_CREATE)`
  - `PUT /api/v1/admin/attendance/:id` → `@Permissions(PERMISSIONS.ATTENDANCE_UPDATE)`
  - `DELETE /api/v1/admin/attendance/:id` → `@Permissions(PERMISSIONS.ATTENDANCE_DELETE)`
  - Each calls the matching service method, passing the current admin id from `@CurrentUser()`.

### Tests for User Story 5

- [ ] T066 [P] [US5] Add to `apps/api/src/attendance/tests/attendance.service.spec.ts`:
  - `createManual` writes exactly one audit row with `action=create`, `beforeJson=null`, `afterJson` containing all snake_case row keys
  - `createManual` returns 409 on unique-constraint violation (P2002)
  - `updateRecord` writes exactly one audit row with `action=update`, both jsonb fields populated
  - `deleteRecord` writes the audit BEFORE deleting the row, with `action=delete`, `afterJson=null`
  - Employee self-service check-in (US1 path) writes ZERO audit rows — assert `tx.attendanceAudit.create` was NOT called
  - All three admin methods are wrapped in `prisma.$transaction` (assert the service calls `prisma.$transaction` exactly once per admin mutation)
  - Admin create with explicit `late_minutes: 12` stores `12` even when the supplied `check_in_time` would have computed 0 otherwise (business rule #4)

**Checkpoint**: US5 fully functional. All admin mutations audited; employee flows remain un-audited.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Final validation, documentation, and deployment hygiene. No new features.

- [ ] T067 [P] Run `pnpm --filter @hrm/api test` and verify all `*.service.spec.ts` pass. Fix any flakes.
- [ ] T068 [P] Walk through [quickstart.md](./quickstart.md) end-to-end against a fresh DB: seed, log in as admin, create work plans, assign an employee, log in as employee, check in/out, verify audit trail. Record any doc corrections as inline edits.
- [ ] T069 [P] Update `docs/STATUS.md` to mark M06 as `in-progress → complete` once all US phases are merged. Include a one-line summary of what shipped.
- [ ] T070 [P] Boot-time warning: in `apps/api/prisma/seed.ts`, after seeding, emit `console.warn` if the HR Manager role does not include `attendance.delete` permission (guard against stale deployments). This ensures operators running `db:seed` on an existing DB notice the new permission.
- [ ] T071 [P] Add a minimal `.env.example` section in `apps/api/.env.example` documenting the `TZ` env var alongside existing examples (if not already covered by T002).
- [ ] T072 Verify no `new Date()` call exists anywhere under `apps/api/src/attendance/**` or `apps/api/src/work-plan/**` — all date math must route through `TimeService`. Grep the modules and refactor any stragglers.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories.
- **User Stories (Phase 3–7)**: All depend on Foundational completion.
  - US1 (P1) unblocks the MVP path; remaining stories may then proceed in parallel or sequentially.
- **Polish (Phase 8)**: Depends on all shipped user stories.

### User Story Dependencies

- **US1 (P1)** — Employee check-in/out flow. Requires at least one default work plan (seeded in T025). No cross-story dependencies.
- **US2 (P2)** — Employee history + stats. Independent of US3–US5; uses attendance rows created by US1 in practice but logic is self-contained.
- **US3 (P3)** — Admin work plan management. Independent of US1/US2. Running US3 before US1 gives HR tools to configure plans.
- **US4 (P4)** — Admin attendance oversight. Reads data written by US1; tests can use fixtures or run after US1 in staging.
- **US5 (P5)** — Admin manual entry + audit. Extends the same `attendance.controller.ts` and `attendance.service.ts` created in US4. **US5 has a soft dependency on US4** (controller file). If reordered, US5 must first create the admin controller skeleton.

### Within Each User Story

- Pure calculator services (no Prisma) before orchestrator service.
- DTO schemas before services that consume them.
- Serializers before controllers that call them.
- Tests can be authored in parallel with implementation, but must FAIL before the implementation lands and PASS after.
- Controller before module update.

### Parallel Opportunities

- **Phase 1**: T002 and T003 run in parallel (different files).
- **Phase 2**: T007 ∥ T008 ∥ T009 ∥ T010 ∥ T013 all [P]; T011, T012, T014, T015 are sequential.
- **US1**: T016 ∥ T017 ∥ T018 ∥ T019 ∥ T021 ∥ T022 [P]. T020 depends on T016/T017/T018. T023 depends on T020/T021/T022. T024 serializes after T023. Tests T026–T029 are all [P] relative to each other and relative to implementation.
- **US2**: T030 ∥ T031 ∥ T032 ∥ T034 ∥ T036 [P]. T033 after T032. T035 ∥ T036. T037 after T034 and T035. T038 after T037.
- **US3**: T042–T046 all [P] (separate schema files). T047 after T046. T048 [P]. T049 after T042–T048. T050 after T049. T051 after T050.
- **US4**: T053 ∥ T055 ∥ T056 [P]. T054 after T053. T057 after T055/T056. T058 after T057. T059 after T058.
- **US5**: T061 ∥ T062 [P]. T063 after T061/T062. T064 after T063 and T057 (extends the same service file). T065 after T064 and T058.
- **Phase 8**: T067 ∥ T068 ∥ T069 ∥ T070 ∥ T071 [P]; T072 sequential.

### Cross-story file-contention notes

- `apps/api/src/attendance/attendance.service.ts` is extended in US1 (T020), US2 (T037), US4 (T057), US5 (T064). These four tasks **must be sequential** (no [P] across them).
- `apps/api/src/attendance/attendance.controller.ts` is created in US4 (T058) and extended in US5 (T065). US5 depends on US4 for this file.
- `apps/api/src/attendance/attendance-employee.controller.ts` is created in US1 (T023) and extended in US2 (T038). US2 depends on US1 for this file.
- `apps/api/src/attendance/attendance.module.ts` is touched in T012 (create), T024 (US1), T039 (US2), T051 is WorkPlanModule, T059 (US4) — all sequential.
- `packages/dto/src/attendance/index.ts` is touched in T032 (US2), T054 (US4), T063 (US5) — sequential.
- `packages/dto/src/index.ts` is touched in T033 (US2) and T047 (US3) — sequential.

---

## Parallel Example: User Story 1

```bash
# After T015 (foundation complete), launch US1 parallel batch 1:
Task: T016 — Create late-calculator.service.ts
Task: T017 — Create working-hours-calculator.service.ts
Task: T018 — Create work-plan-resolver.service.ts
Task: T019 — Create audit-payload.interface.ts
Task: T021 — Create attendance-today.serializer.ts
Task: T022 — Create attendance-duration.serializer.ts

# Then T020 (attendance.service.ts — depends on T016–T018), T023 (controller), T024 (module).

# Tests can be written in parallel with or after implementation:
Task: T026 — attendance-check-in.service.spec.ts
Task: T027 — attendance-check-out.service.spec.ts
Task: T028 — working-hours-calculator.service.spec.ts
Task: T029 — late-calculator.service.spec.ts
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001–T003).
2. Complete Phase 2: Foundational (T004–T015).
3. Complete Phase 3: US1 (T016–T029).
4. **STOP and VALIDATE**: Log in as seeded employee, clock in/out, verify overnight math. Run `pnpm test -- attendance`.
5. Deploy to staging if ready — employees can clock in/out against the seeded default work plan.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. US1 → **MVP** (employee self-service).
3. US2 → employees see their history and monthly stats.
4. US3 → HR configures custom work plans and assignments (replaces the seeded default).
5. US4 → HR sees oversight dashboard + list.
6. US5 → HR can correct records with a complete audit trail.

Each story is independently deployable, though US5's admin controller depends on US4's admin controller file.

### Parallel Team Strategy

With 2–3 devs after Foundational is complete:

- Dev A: US1 (check-in/out) → US2 (history/stats)
- Dev B: US3 (work plan CRUD)
- Dev C: US4 (oversight) → US5 (manual entry + audit)

Devs sync on `attendance.service.ts` and `attendance.controller.ts` via PR sequencing.

---

## Notes

- **[P]** tasks touch different files. Same-file edits across stories are explicitly called out in "Cross-story file-contention notes" above.
- **[Story]** label maps tasks to a user story for traceability.
- Each user story should be independently completable and testable — US5's soft dependency on US4's controller is the only cross-story code coupling and is documented.
- **Verify tests fail before implementing** (standard TDD); since implementation and tests are co-authored, run tests after each task to confirm correctness.
- **Commit after each task or logical group** — the user manages git (see CLAUDE.md).
- **Stop at any checkpoint** to validate the story in isolation.
- **Avoid**: introducing `new Date()` anywhere in the new modules (must route through `TimeService`), bypassing `prisma.$transaction` on admin mutations, reading `req.user` without the `@CurrentUser()` decorator.

---

## Task Count Summary

| Phase | Count |
|---|---|
| Phase 1 — Setup | 3 |
| Phase 2 — Foundational | 12 |
| Phase 3 — US1 (P1) MVP | 14 |
| Phase 4 — US2 (P2) | 12 |
| Phase 5 — US3 (P3) | 11 |
| Phase 6 — US4 (P4) | 8 |
| Phase 7 — US5 (P5) | 6 |
| Phase 8 — Polish | 6 |
| **Total** | **72** |
