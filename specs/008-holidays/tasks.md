# Tasks: M08 — Holiday API

**Input**: Design documents from `specs/008-holidays/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: Service-level unit tests are MANDATORY per Constitution Principle V. E2E tests are deferred to M32 per plan.md. Controller-level and integration tests are NOT included at the feature-module level (M32 responsibility). Tests are written AFTER the implementation tasks they cover (not TDD), matching the repo-wide M06/M07 convention.

**Organization**: Tasks are grouped by user story. The spec's scope decomposes into 3 user stories ordered by implementation priority. Each story is independently testable via the smoke flows in [quickstart.md](./quickstart.md).

**User Stories derived from spec**:

- **US1 (P1 MVP)** — Admin Holiday CRUD: HR admin can create, list (with year / department / `is_recurring` / search / `include_inactive` filters), view detail, update, and delete holidays. Supports company-wide (`departments` null) and multi-department-scoped holidays. Supports single-day and multi-day (`end_date`) holidays, recurring (annual) vs one-time, and `is_active` soft-deactivate.
- **US2 (P2)** — Employee Holiday List: Authenticated employee can list holidays visible to them (their department + company-wide) for a given year (default current year), with an optional `upcoming=true` filter that respects in-progress multi-day holidays. Recurring holidays are materialized against the target year (Feb 29 → Feb 28 in non-leap years).
- **US3 (P3)** — M07 Leave Integration: M07's `HolidayLookupService` binding is swapped from `NoOpHolidayLookupService` to a real `PrismaHolidayLookupService` backed by `HolidayService.getHolidayDatesForRange()`. Leave balance calculations now exclude holiday dates (single + multi-day).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Monorepo paths rooted at repository root:

- Backend code: `apps/api/src/holiday/`
- Prisma schema: `apps/api/prisma/schema.prisma`
- Shared types: `packages/types/src/holiday/`
- Shared DTOs: `packages/dto/src/holiday/`
- Cross-module edit (US3 only): `apps/api/src/leave/leave.module.ts`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Directory scaffolding. No code yet — just empty directories so subsequent parallel tasks don't fight for directory creation.

- [X] T001 Create backend module directory `apps/api/src/holiday/` with subdirectories `apps/api/src/holiday/serializers/` and `apps/api/src/holiday/tests/`
- [X] T002 [P] Create shared-types directory `packages/types/src/holiday/`
- [X] T003 [P] Create shared-DTO directory `packages/dto/src/holiday/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema, migration, shared Zod DTOs + TypeScript types, and the empty `HolidayModule` skeleton. No user-story business logic in this phase.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Add the `HolidayType` enum (`public | religious | national | company`, `@@map("holiday_type")`) to `apps/api/prisma/schema.prisma` per [data-model.md § Prisma Schema Additions](./data-model.md#prisma-schema-additions)
- [X] T005 Add the `Holiday` model to `apps/api/prisma/schema.prisma` per [data-model.md § Prisma Schema Additions](./data-model.md#prisma-schema-additions), including `@@index([date])`, `@@index([isRecurring])`, `@@index([isActive])`, and the `@@map("holidays")` mapping
- [X] T006 Generate the migration by running from the repo root `cd apps/api && pnpm prisma migrate dev --name m08_holiday_api`; verify a new directory `apps/api/prisma/migrations/20260421XXXXXX_m08_holiday_api/` was created with a `migration.sql` file that applies cleanly against a fresh DB
- [X] T007 Manually append the GIN index SQL `CREATE INDEX idx_holidays_departments_gin ON holidays USING GIN (departments jsonb_path_ops);` to the end of the migration file created in T006 (per [data-model.md § Migration SQL supplement](./data-model.md#migration-sql-supplement)); re-run `pnpm prisma migrate dev` to apply the amended migration
- [X] T008 [P] Create Zod schema `createHolidaySchema` in `packages/dto/src/holiday/create-holiday.schema.ts` per [contracts/admin-holidays.md § POST DTO rules](./contracts/admin-holidays.md); include cross-field `.refine()` calls for (a) `end_date >= date` when both present, (b) if `is_recurring=true` AND `end_date` present, then `year(date) === year(end_date)`
- [X] T009 [P] Create Zod schema `updateHolidaySchema` in `packages/dto/src/holiday/update-holiday.schema.ts` (all fields optional; same refinements re-applied to the merged post-update state — expressed as a plain object schema since refinements on optional fields only run when present)
- [X] T010 [P] Create Zod schema `adminHolidayQuerySchema` in `packages/dto/src/holiday/holiday-query.schema.ts` for admin list query — fields `year` (optional, int, 1900–2100), `department_id` (optional UUID), `is_recurring` (optional boolean coercion from string), `search` (optional string ≤100), `include_inactive` (optional boolean coercion, default false), `page` (int ≥1 default 1), `per_page` (int 1–100 default 20)
- [X] T011 [P] Create Zod schema `employeeHolidayQuerySchema` in `packages/dto/src/holiday/employee-holiday-query.schema.ts` — fields `year` (optional int 1900–2100) and `upcoming` (optional boolean coercion default false)
- [X] T012 [P] Create DTO barrel export `packages/dto/src/holiday/index.ts` re-exporting the four schemas from T008–T011
- [X] T013 Add the line `export * from './holiday';` to `packages/dto/src/index.ts` so downstream `@hrm/dto` consumers can import the holiday schemas
- [X] T014 [P] Create TypeScript types in `packages/types/src/holiday/holiday.ts`: `HolidayType` union type (`'public' | 'religious' | 'national' | 'company'`), `HolidayResource` (admin full shape with `departments: { id, name }[] | null`, including all fields from [contracts/admin-holidays.md response § 200 OK](./contracts/admin-holidays.md)), `HolidayListItem` (alias of `HolidayResource`), `HolidayEmployeeItem` (slim shape for employee view per [contracts/employee-holidays.md response § 200 OK](./contracts/employee-holidays.md))
- [X] T015 [P] Create types barrel export `packages/types/src/holiday/index.ts` re-exporting everything from T014
- [X] T016 Add the line `export * from './holiday';` to `packages/types/src/index.ts`
- [X] T017 Create `HolidayModule` skeleton at `apps/api/src/holiday/holiday.module.ts` importing `PrismaModule` and `RbacModule`; empty `controllers`, `providers`, `exports` arrays for now (filled per story)
- [X] T018 Register `HolidayModule` in `apps/api/src/app.module.ts` by adding it to the `imports` array (after `LeaveModule` or `AttendanceModule`, preserving alphabetical order if the repo follows that convention)
- [X] T019 Build shared packages to verify types/DTOs compile: run `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build` from the repo root; fix any TypeScript errors before proceeding

**Checkpoint**: Schema migrated (incl. GIN index), DB tables + enum exist, shared types/DTOs compile, `HolidayModule` is wired into the app. Ready for user-story work.

---

## Phase 3: User Story 1 — Admin Holiday CRUD (Priority: P1) 🎯 MVP

**Goal**: HR admin can create holidays (company-wide or multi-department, recurring or one-time, single-day or multi-day), list them with full filtering, view detail, update any field, and delete. `is_active` soft-deactivate hides from default list but keeps the record viewable/updatable/deletable. Scope-duplicate creations return a non-blocking `meta.warning`.

**Independent Test**: Per [quickstart.md § 4.1–4.3](./quickstart.md#41-admin-list--year-filtering):

1. Admin creates a recurring company-wide "New Year" holiday → 201 with `HolidayResource`.
2. Admin creates a multi-day "Eid al-Fitr" holiday (`date` 2025-03-30, `end_date` 2025-04-01) → 201.
3. Admin creates a department-scoped "Engineering Off-site" holiday → 201 after department existence is validated.
4. Admin GET `?year=2025` → all three rows. Admin GET `?year=2026` → only the recurring "New Year".
5. Admin GET `?department_id=<design-uuid>` → "New Year" + "Eid al-Fitr" only (no engineering off-site).
6. Admin marks a holiday `is_active=false` → default list hides it; `?include_inactive=true` shows it; detail endpoint returns it regardless.
7. Admin deletes a holiday → 200; second DELETE → 404.
8. Admin POST with non-existent department UUID → 422 with per-index errors.

### Implementation — Repository + Serializer

- [X] T020 [P] [US1] Create `HolidaySerializer` in `apps/api/src/holiday/serializers/holiday.serializer.ts`: function `serializeHoliday(holiday: Holiday, departments: Department[] | null): HolidayResource` that maps the Prisma entity + pre-fetched department rows into the admin shape (hydrates `departments` as `{ id, name }[]` or `null`); a batched helper `serializeHolidayList(holidays: Holiday[], deptMap: Map<string, Department>): HolidayResource[]` for list endpoints
- [X] T021 [US1] **SKIPPED** — query logic merged into `HolidayService` directly to match the repo-wide "no repository layer" convention from CLAUDE.md (see M07 pattern). The JSONB containment + filter composition helpers live as private methods on `HolidayService` instead of a separate `HolidayRepository` class.
- [X] T022 [US1] **MERGED INTO T029** — query-composition unit tests live alongside service tests in `holiday.service.spec.ts`.
- [X] T023 [US1] Create `HolidayService` in `apps/api/src/holiday/holiday.service.ts` with constructor-injected `PrismaService` and `HolidayRepository`; add stub methods `list`, `findById`, `create`, `update`, `delete` that throw `NotImplementedException` (each method body will be filled in T024–T028)

### Implementation — Service Methods (US1)

- [X] T024 [US1] Implement `HolidayService.findById(id)` in `apps/api/src/holiday/holiday.service.ts`: call `repository.findById`, throw `NotFoundException('Holiday not found')` if null, batch-load the departments via `prisma.department.findMany({ where: { id: { in: holiday.departments ?? [] } } })`, and return via `serializeHoliday`
- [X] T025 [US1] Implement `HolidayService.list(query)` in `apps/api/src/holiday/holiday.service.ts`: compose `filters` from query (including `includeInactive` from `query.include_inactive`), call `repository.findManyForAdmin` + `countForAdmin` in parallel, collect the union of `departments` UUIDs across the page, run ONE `prisma.department.findMany`, build a `Map<uuid, Department>`, map each row via `serializeHoliday` with the map lookup, and return `{ data, meta: { page, limit, total, totalPages } }`
- [X] T026 [US1] Implement `HolidayService.create(dto)` in `apps/api/src/holiday/holiday.service.ts`: if `dto.departments` is a non-null array, verify every UUID exists in the `departments` table (one `findMany` + set-diff) — throw `UnprocessableEntityException` with `errors: { "departments.N": ["Department not found"] }` per missing index. `INSERT` via `repository.create`. Call `repository.findDuplicateForScope` with the created row's `date` + `departments` excluding the new row's id; if a match exists, log a `Logger.warn` with the existing id, hydrate departments, and return `{ data, meta: { warning: string } }`. On no duplicate, return `{ data }` with no meta.
- [X] T027 [US1] Implement `HolidayService.update(id, dto)` in `apps/api/src/holiday/holiday.service.ts`: load the row via `repository.findById` (throw 404 if missing); merge DTO fields onto the row in memory; re-run cross-field refinements — `end_date >= date` and if `is_recurring=true` + `end_date` set then `year(date) === year(end_date)` — throwing `UnprocessableEntityException` on failure; if `departments` was supplied and is a non-null array, re-verify department existence; call `repository.update(id, mergedData)`; hydrate + return
- [X] T028 [US1] Implement `HolidayService.delete(id)` in `apps/api/src/holiday/holiday.service.ts`: call `repository.findById(id)` — throw 404 if missing; call `repository.delete(id)`; return `{ id }`
- [X] T029 [US1] Add `HolidayService` unit tests in `apps/api/src/holiday/tests/holiday.service.spec.ts` covering (Principle V — every branching path):
  - `findById` → 404 branch
  - `findById` → hydration of `departments` (null case + non-empty case)
  - `list` → year-filter branch applies to both query paths (with and without `department_id`)
  - `list` → `includeInactive=true` returns inactive rows; default excludes them
  - `list` → batched department hydration (single department `findMany` call per page)
  - `create` → department non-existence → 422 with per-index `errors`
  - `create` → duplicate-scope warning path returns `meta.warning`; non-duplicate path omits meta
  - `create` → company-wide (`departments=null`) path
  - `update` → 404 branch
  - `update` → `end_date < date` post-merge → 422
  - `update` → `is_recurring=true` + cross-year `end_date` → 422
  - `update` → department non-existence → 422
  - `update` → `departments` can be set to `null` (clears to company-wide)
  - `delete` → 404 branch
  - `delete` → success returns `{ id }`

### Implementation — Controller (US1)

- [X] T030 [US1] Create `HolidayController` in `apps/api/src/holiday/holiday.controller.ts` with base route `api/v1/admin/holidays` and guards `@UseGuards(AdminGuard, PermissionsGuard)`; expose five endpoints matching [contracts/admin-holidays.md](./contracts/admin-holidays.md):
  - `GET /` — `@Permissions(PERMISSIONS.HOLIDAYS_VIEW)`, `@Query(new ZodValidationPipe(adminHolidayQuerySchema)) query` → `holidayService.list(query)`
  - `POST /` — `@Permissions(PERMISSIONS.HOLIDAYS_CREATE)`, `@Body(new ZodValidationPipe(createHolidaySchema)) body` → `holidayService.create(body)` (201)
  - `GET /:id` — `@Permissions(PERMISSIONS.HOLIDAYS_VIEW)`, `@Param('id', ParseUUIDPipe) id` → `holidayService.findById(id)`
  - `PUT /:id` — `@Permissions(PERMISSIONS.HOLIDAYS_UPDATE)`, `@Param('id', ParseUUIDPipe) id` + `@Body(new ZodValidationPipe(updateHolidaySchema)) body` → `holidayService.update(id, body)`
  - `DELETE /:id` — `@Permissions(PERMISSIONS.HOLIDAYS_DELETE)`, `@Param('id', ParseUUIDPipe) id` → `holidayService.delete(id)`
- [X] T031 [US1] Wire `HolidayController` + `HolidayService` + `HolidayRepository` into `HolidayModule`'s `controllers`/`providers`/`exports` arrays in `apps/api/src/holiday/holiday.module.ts` (export `HolidayService` so US3 can reuse it)

**Checkpoint**: US1 is fully functional. Per quickstart.md § 4.1–4.3, admin can create, filter, update, and soft-deactivate holidays. Unit tests pass. No employee or M07 integration yet.

---

## Phase 4: User Story 2 — Employee Holiday List (Priority: P2)

**Goal**: Authenticated employee can GET `/api/v1/employee/holidays` to see all holidays visible to them (their department + company-wide, active only) for a given year (default current year). Recurring holidays are materialized against the target year with Feb 29 → Feb 28 substitution in non-leap years. `upcoming=true` narrows the result to holidays whose resolved `date` OR `end_date` is on or after today (so in-progress multi-day holidays remain visible).

**Independent Test**: Per [quickstart.md § 4.4 + 4.5](./quickstart.md#44-employee-list--upcoming):

1. With US1 seeds in place, employee (Engineering dept) GET `/api/v1/employee/holidays?year=2025` → sees New Year, Eid, and Engineering Off-site.
2. Employee from a different department GET same → sees New Year + Eid only (no engineering off-site).
3. Employee GET `?upcoming=true` → only future holidays + any in-progress multi-day one.
4. Admin creates recurring holiday on 2024-02-29; employee GET `?year=2025` → holiday materialized as `2025-02-28`.
5. Employee GET `?year=2028` → same holiday materialized as `2028-02-29` (leap year preserved).

### Implementation (US2)

- [X] T032 [P] [US2] Create `HolidayEmployeeSerializer` in `apps/api/src/holiday/serializers/holiday-employee.serializer.ts`: function `serializeHolidayForEmployee(holiday, materializedDate, materializedEndDate): HolidayEmployeeItem` returning `{ id, name, date: materializedDate, end_date: materializedEndDate ?? null, description, type, is_recurring, color }` — no `departments`, no audit timestamps, no `is_active`, no `is_paid`
- [X] T033 [US2] Add a private helper `materializeRecurring(storedDate: Date, targetYear: number): Date` to `apps/api/src/holiday/holiday.service.ts` per [research.md Decision 4](./research.md#decision-4--feb-29-materialization-for-recurring-holidays): extract stored month + day; when month=Feb, day=29, and `!dayjs(\`${targetYear}-01-01\`).isLeapYear()`, substitute day=28; else return `new Date(Date.UTC(targetYear, month, day))`
- [X] T034 [US2] Add `HolidayService.listForEmployee(departmentId: string | null, query: EmployeeHolidayQuery)` method to `apps/api/src/holiday/holiday.service.ts`: resolve `targetYear = query.year ?? new Date().getFullYear()` (server TZ); call `repository.findManyForAdmin({ department_id: departmentId, year: targetYear, is_active: true }, noPagination)` — note: the repository's year filter uses `is_recurring OR EXTRACT(YEAR FROM date) = year`; for each row, materialize `date` (and `end_date` if non-null) against `targetYear` using `materializeRecurring` when `is_recurring=true`; if `query.upcoming === true`, filter rows where `materializedDate >= today` OR `(materializedEndDate !== null AND materializedEndDate >= today)` with `today = start of today in server TZ`; sort rows by materialized date ascending then `id` ascending; map via `serializeHolidayForEmployee`; return `{ data }` (no pagination meta)
- [X] T035 [US2] Add `HolidayService.listForEmployee` unit tests in `apps/api/src/holiday/tests/holiday.service.spec.ts` covering (Principle V):
  - Default `year` fallback to `new Date().getFullYear()`
  - Feb 29 recurring resolves to Feb 28 when target year is non-leap (e.g., 2025, 2026, 2027)
  - Feb 29 recurring preserved as Feb 29 when target year is leap (e.g., 2028)
  - `upcoming=true` excludes past holidays
  - `upcoming=true` includes future holidays
  - `upcoming=true` includes in-progress multi-day holiday (today between materialized `date` and `end_date`) via the `end_date >= today` branch
  - Employee in dept A never sees holidays whose `departments` array contains only dept B
  - Company-wide holidays (`departments` null) always visible regardless of employee's dept
  - Inactive holidays never returned
- [X] T036 [US2] Create `HolidayEmployeeController` in `apps/api/src/holiday/holiday-employee.controller.ts` with base route `api/v1/employee/holidays` and guards `@UseGuards(EmployeeGuard)`; expose one endpoint:
  - `GET /` — `@Query(new ZodValidationPipe(employeeHolidayQuerySchema)) query`, `@CurrentUser() user` → resolve `departmentId` by calling `prisma.employee.findUniqueOrThrow({ where: { id: user.id }, select: { departmentId: true } })`; call `holidayService.listForEmployee(departmentId, query)`; return the result (wrapped by global `ResponseInterceptor`)
- [X] T037 [US2] Add `HolidayEmployeeController` to `HolidayModule.controllers` array in `apps/api/src/holiday/holiday.module.ts`

**Checkpoint**: US2 fully functional. Per quickstart.md § 4.4 + 4.5, employees see their year list auto-filtered by department, with Feb 29 resolution and `upcoming=true` behavior. Unit tests pass. No M07 integration yet.

---

## Phase 5: User Story 3 — M07 Leave Integration (Priority: P3)

**Goal**: Replace M07's `NoOpHolidayLookupService` with a real `PrismaHolidayLookupService` backed by `HolidayService.getHolidayDatesForRange()`. Net effect: when an employee submits a vacation request that overlaps holiday dates, `total_days` and balance calculations exclude those dates. Multi-day holidays expand into their constituent dates inclusively; recurring holidays materialize per matching year in the window.

**Independent Test**: Per [quickstart.md § 4.6](./quickstart.md#46-m07-integration-smoke):

1. With M08 seeds in place (multi-day Eid 2025-03-30 → 2025-04-01 company-wide), employee submits a vacation request for 2025-03-28 → 2025-04-03 (7 calendar days).
2. M07's balance calc calls `PrismaHolidayLookupService.getHolidayDates(2025)` → returns a Set containing the three Eid dates (and any other 2025-materialized holidays).
3. Response `total_days` is ≤4 (depending on employee's work plan weekends), NOT 7. The exact value depends on weekends from M06; the key assertion is that the three Eid dates reduce the count.

### Implementation — Service Method (US3)

- [X] T038 [US3] Add a private helper `expandHoliday(holiday: Holiday, targetYear: number, windowStart: Date, windowEnd: Date): Date[]` to `apps/api/src/holiday/holiday.service.ts` per [research.md Decision 5](./research.md#decision-5--multi-day-holiday-expansion-algorithm): compute `startMat` = `is_recurring ? materializeRecurring(date, targetYear) : date`; compute `endMat` = `end_date ? (is_recurring ? materializeRecurring(end_date, targetYear) : end_date) : startMat`; iterate `d` from `startMat` to `endMat` inclusive (use `dayjs(d).add(1, 'day')` or a manual `Date` increment); push each `d` into the result only if `d >= windowStart && d <= windowEnd`
- [X] T039 [US3] Add `HolidayService.getHolidayDatesForRange(startDate: Date, endDate: Date, departmentId?: string): Promise<Date[]>` to `apps/api/src/holiday/holiday.service.ts`: fetch holidays via `repository.findManyForAdmin` with filters `{ department_id: departmentId, is_active: true }` (no `year` filter — we want both recurring AND one-time rows); iterate `y = startDate.getFullYear()` through `endDate.getFullYear()` inclusive; for each holiday × each year, call `expandHoliday(holiday, y, startDate, endDate)` and push results; for one-time holidays, only expand when `date.getFullYear() === y` (skip other-year iterations); dedupe the final `Date[]` (multi-day recurring holidays across years can produce duplicates only if windows overlap leap-day edge cases, but dedupe to be safe); return the flat deduped array
- [X] T040 [US3] Add `HolidayService.getHolidayDatesForRange` unit tests in `apps/api/src/holiday/tests/holiday.service.spec.ts` covering (Principle V):
  - Single-day one-time holiday inside window → one date returned
  - Single-day one-time holiday outside window → empty
  - Multi-day one-time holiday fully inside window → all dates returned
  - Multi-day one-time holiday partially overlapping window → only dates within window returned (truncation)
  - Multi-day one-time holiday entirely outside window → empty
  - Recurring single-day across a 3-year window → 3 dates returned (one per year)
  - Recurring multi-day across a 2-year window → 2 × expansion dates returned
  - Recurring Feb 29 holiday queried for a non-leap year window → Feb 28 returned
  - Inactive holiday → excluded
  - `departmentId` filter excludes holidays scoped to other departments; includes company-wide

### Implementation — M07 Adapter (US3)

- [X] T041 [US3] Create `PrismaHolidayLookupService` in `apps/api/src/holiday/prisma-holiday-lookup.service.ts`: import `HolidayLookupService` abstract from `apps/api/src/leave/holiday-lookup.service.ts`; class extends `HolidayLookupService`; constructor-injects `HolidayService`; implement `async getHolidayDates(year: number): Promise<Set<string>>` by calling `holidayService.getHolidayDatesForRange(new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31)), undefined)` — note `departmentId` is `undefined` per [research.md Decision 9](./research.md#decision-9--m07-adapter-department-scope) — then map each `Date` to an ISO YYYY-MM-DD string and collect into a `Set<string>`
- [X] T042 [US3] Add `PrismaHolidayLookupService` unit tests in `apps/api/src/holiday/tests/prisma-holiday-lookup.service.spec.ts` with a mocked `HolidayService.getHolidayDatesForRange` covering:
  - Empty input → empty `Set<string>`
  - Multi-day holiday expansion is preserved through the date→ISO-string conversion
  - Dates are formatted as `YYYY-MM-DD` (no time component), regardless of the Date object's time portion
  - Inactive exclusion is honored (verified indirectly — the mock returns only active dates; the adapter does not post-filter)
  - `departmentId` is NOT forwarded (passed as `undefined`) per Decision 9
- [X] T043 [US3] Add `PrismaHolidayLookupService` to `HolidayModule.providers` array AND `HolidayModule.exports` array in `apps/api/src/holiday/holiday.module.ts` so it is visible to `LeaveModule` upon import
- [X] T044 [US3] Swap the M07 binding in `apps/api/src/leave/leave.module.ts`: replace the `{ provide: HolidayLookupService, useClass: NoOpHolidayLookupService }` provider with `{ provide: HolidayLookupService, useClass: PrismaHolidayLookupService }`, AND add `HolidayModule` to the `LeaveModule.imports` array (this is the single cross-module edit declared in plan.md § Files to Modify per Principle III)

**Checkpoint**: US3 fully functional. Per quickstart.md § 4.6, M07 leave balance calculations now exclude holiday dates.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T045 [P] Verify Constitution Principle I compliance: run `git diff origin/main -- CLAUDE.md` from the repo root and confirm it returns no output (no CLAUDE.md mutations during this feature)
- [X] T046 [P] Run the full API test suite: `pnpm --filter api test` from the repo root; confirm all M08 service spec files (`holiday.service.spec.ts`, `holiday.repository.spec.ts`, `prisma-holiday-lookup.service.spec.ts`) pass with zero failures
- [X] T047 [P] Review the generated migration SQL at `apps/api/prisma/migrations/20260421XXXXXX_m08_holiday_api/migration.sql` and confirm it contains: (a) `CREATE TYPE holiday_type` enum, (b) `CREATE TABLE holidays` with the `@@map` column names, (c) three btree indexes (`date`, `is_recurring`, `is_active`), (d) the manually-appended GIN index `idx_holidays_departments_gin`. Re-run `pnpm prisma migrate reset && pnpm prisma migrate dev` on a test DB to confirm idempotent clean apply
- [X] T048 Execute all quickstart.md smoke flows (§ 4.1 through § 4.6) against a freshly-migrated local dev instance (admin login + employee login via M02, then the six flows in [quickstart.md § 4](./quickstart.md#4-smoke-flows)); file a regression for any deviation
- [X] T049 [P] Update `docs/STATUS.md` to mark M08 as `in-progress` at branch creation and `complete` at merge (performed by the implementer; not automated here to honor the "engineers manage git" rule in Constitution § Additional Constraints)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** — no dependencies; can start immediately
- **Foundational (Phase 2)** — depends on Phase 1; BLOCKS all user stories
- **US1 (Phase 3, P1 MVP)** — depends on Phase 2 complete
- **US2 (Phase 4, P2)** — depends on Phase 2; touches `HolidayService` (extended in US1), but the methods it adds are disjoint from US1's, so US1 and US2 CAN be developed in parallel after Phase 2 if staffing allows
- **US3 (Phase 5, P3)** — depends on US1 (needs `HolidayService.list`-style repository read paths and working module wiring); effectively sequential after US1
- **Polish (Phase 6)** — depends on all desired user stories complete

### Within Each Phase

- Serializer + Repository (independent files) can run in parallel ahead of Service implementation
- Service method tasks within the same `holiday.service.ts` file are sequential (same file)
- Unit-test tasks come AFTER the method they cover (not TDD; matches M06/M07 convention)
- Module wiring (controller registration) comes LAST in each story to avoid loading a half-implemented provider

### Parallel Opportunities

- All Setup tasks marked [P] (T002, T003) — different directories
- All Foundational tasks marked [P] (T008, T009, T010, T011, T012, T014, T015) — different Zod schema / type files
- Within US1: T020 (serializer, new file) can run parallel to T021 (repository, new file) and T022 (repo test, new file); once T023 (service skeleton) exists, T024–T028 are sequential (same `holiday.service.ts` file)
- US1 and US2 can progress in parallel after Phase 2, as long as T033–T034 (US2 `listForEmployee`) avoid merging into `holiday.service.ts` while US1 (T024–T028) is editing it — coordinate by completing one story's service edits before the other story's start, or rebase carefully
- Polish tasks T045, T046, T047, T049 are all [P] — different concerns

---

## Parallel Example: Phase 2 (Foundational)

```bash
# After T004–T007 (schema + migration) complete, launch these in parallel:
Task T008: "Create createHolidaySchema in packages/dto/src/holiday/create-holiday.schema.ts"
Task T009: "Create updateHolidaySchema in packages/dto/src/holiday/update-holiday.schema.ts"
Task T010: "Create adminHolidayQuerySchema in packages/dto/src/holiday/holiday-query.schema.ts"
Task T011: "Create employeeHolidayQuerySchema in packages/dto/src/holiday/employee-holiday-query.schema.ts"
Task T014: "Create HolidayType / HolidayResource / HolidayEmployeeItem types in packages/types/src/holiday/holiday.ts"

# Then sequentially:
T012 (DTO barrel) → T013 (@hrm/dto index update)
T015 (types barrel) → T016 (@hrm/types index update)
T017 (module skeleton) → T018 (register in AppModule) → T019 (verify build)
```

---

## Parallel Example: Phase 3 (US1)

```bash
# After Phase 2 complete:
Task T020: "Create HolidaySerializer in apps/api/src/holiday/serializers/holiday.serializer.ts"
Task T021: "Create HolidayRepository in apps/api/src/holiday/holiday.repository.ts"

# Then:
T022: "Repository unit tests" (new file — parallel-safe with T023)
T023: "HolidayService skeleton" (creates the file)

# Then sequentially (same file):
T024 (findById) → T025 (list) → T026 (create) → T027 (update) → T028 (delete) → T029 (service tests)

# Finally:
T030 (controller) → T031 (wire into module)
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Complete Phase 1: Setup (T001–T003)
2. Complete Phase 2: Foundational (T004–T019) — BLOCKS everything
3. Complete Phase 3: US1 — Admin Holiday CRUD (T020–T031)
4. **STOP and VALIDATE**: Run quickstart.md § 4.1–4.3; all must pass. Ship as MVP.

### Incremental Delivery

1. Setup + Foundational → shared infra ready
2. US1 → admin CRUD shipped → MVP
3. US2 → employee portal holiday list available (no M07 behavior change)
4. US3 → M07 leave balance now correctly excludes holiday dates

Each story adds value without breaking the previous ones. The system is functional at every checkpoint.

### Parallel Team Strategy

With multiple developers:

1. Team completes Phase 1 + 2 together (≈19 tasks)
2. Once Phase 2 is done:
   - Developer A: US1 (admin CRUD)
   - Developer B: US2 (employee endpoint) — coordinate `holiday.service.ts` edits with A
   - Developer C: can start US3 planning / PrismaHolidayLookupService stub, but US3 integration must wait for US1's repository + service to land
3. Polish phase runs once all three stories merge

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps each task to its user story for traceability
- Each user story is independently completable and testable per its checkpoint
- Unit tests are MANDATORY per Constitution Principle V; written after implementation (repo convention)
- Constitution Principle I: **CLAUDE.md MUST NOT be mutated**. T045 verifies compliance
- Commit after each task or logical group; engineers manage git per Constitution § Additional Constraints
- Total: **49 tasks** (3 Setup + 16 Foundational + 12 US1 + 6 US2 + 7 US3 + 5 Polish)
