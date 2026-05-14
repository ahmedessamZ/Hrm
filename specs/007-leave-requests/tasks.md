# Tasks: M07 — Leave & Request API

**Input**: Design documents from `specs/007-leave-requests/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: Service-level unit tests are MANDATORY per Constitution Principle V. E2E tests are deferred to M32 per plan.md. Controller-level and integration tests are NOT included at the feature-module level (M32 responsibility).

**Organization**: Tasks are grouped by user story. The spec's scope has been decomposed into 5 user stories ordered by implementation priority. Each story is independently testable via the smoke flows in [quickstart.md](./quickstart.md).

**User Stories derived from spec**:
- **US1 (P1 MVP)** — Single-stage HR-approved vacation requests: employee submits, HR approves/rejects, balance updates, per-year/month/week caps enforced.
- **US2 (P2)** — Multi-stage approval (direct-manager → HR) with workflow snapshot, manager authorization, and team visibility.
- **US3 (P2)** — Attendance-type requests (permission, WFH, business trip) with monthly limits.
- **US4 (P3)** — Request attachments (multipart upload at submission, JPEG/PNG/PDF, ≤5MB, ≤5 files).
- **US5 (P3)** — HR escalation to another admin with escalated-to authorization.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Monorepo paths rooted at repository root:
- Backend code: `apps/api/src/leave/`
- Prisma schema: `apps/api/prisma/schema.prisma`
- Shared types: `packages/types/src/leave/`
- Shared DTOs: `packages/dto/src/leave/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Directory scaffolding. No code yet — just empty directories so subsequent parallel tasks don't fight for directory creation.

- [ ] T001 Create backend module directory `apps/api/src/leave/` with subdirectories `apps/api/src/leave/serializers/` and `apps/api/src/leave/tests/`
- [ ] T002 [P] Create shared-types directory `packages/types/src/leave/`
- [ ] T003 [P] Create shared-DTO directory `packages/dto/src/leave/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema, shared types/DTOs, and utility services that every user story depends on. No user-story-specific business logic.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T004 Add enums `RequestType`, `RequestStatus`, `RequestStage`, `ReviewerType`, `ApprovalStage`, `ApprovalAction` to `apps/api/prisma/schema.prisma` per [data-model.md § New Enums](./data-model.md#new-enums)
- [ ] T005 Add models `Request`, `VacationType`, `AttendanceType`, `RequestApproval`, `RequestAttachment` to `apps/api/prisma/schema.prisma` per [data-model.md § New Models](./data-model.md#new-models) (NOTE: `Request` must include snapshot columns `workflowRequiresManagerApproval` and `workflowRequiresHrApproval` per Clarification Q11)
- [ ] T006 Add reverse relation `requestAttachments RequestAttachment[]` to the existing `File` model in `apps/api/prisma/schema.prisma` (the single permitted cross-module edit per plan.md)
- [ ] T007 Generate migration by running `cd apps/api && pnpm prisma migrate dev --name m07_leave_and_requests`; verify `apps/api/prisma/migrations/20260420_m07_leave_and_requests/migration.sql` was created and applies cleanly
- [ ] T008 [P] Create Zod DTO for vacation-request submission in `packages/dto/src/leave/create-vacation-request.schema.ts` per [contracts/employee-requests.md](./contracts/employee-requests.md) body rules
- [ ] T009 [P] Create Zod DTO for attendance-request submission in `packages/dto/src/leave/create-attendance-request.schema.ts` per [contracts/employee-requests.md](./contracts/employee-requests.md) body rules
- [ ] T010 [P] Create Zod DTOs for approve/reject/escalate/cancel actions in `packages/dto/src/leave/approve-request.schema.ts`, `packages/dto/src/leave/reject-request.schema.ts`, `packages/dto/src/leave/escalate-request.schema.ts`, `packages/dto/src/leave/cancel-request.schema.ts`
- [ ] T011 [P] Create Zod DTOs for vacation-type CRUD in `packages/dto/src/leave/create-vacation-type.schema.ts` and `packages/dto/src/leave/update-vacation-type.schema.ts` per [contracts/admin-vacation-types.md](./contracts/admin-vacation-types.md) (including cross-field rules: `maxDaysPerWeek ≤ maxDaysPerMonth ≤ balance`; `maxDaysPerWeek ≤ 7`)
- [ ] T012 [P] Create Zod DTOs for attendance-type CRUD in `packages/dto/src/leave/create-attendance-type.schema.ts` and `packages/dto/src/leave/update-attendance-type.schema.ts` per [contracts/admin-attendance-types.md](./contracts/admin-attendance-types.md)
- [ ] T013 [P] Create Zod DTO for admin/employee/manager query filters in `packages/dto/src/leave/request-query.schema.ts` covering `status`, `stage`, `type`, `employee_id`, `department_id`, `date_from`, `date_to`, `sort_by`, `sort_order`, pagination
- [ ] T014 [P] Create DTO barrel export in `packages/dto/src/leave/index.ts` re-exporting all schemas from T008–T013
- [ ] T015 Add `export * from './leave';` line to `packages/dto/src/index.ts`
- [ ] T016 [P] Create TypeScript resource types (`RequestResource`, `RequestListItem`, `ApprovalRow` incl. `current_stage`, `workflow_requires_manager_approval`, `workflow_requires_hr_approval`, `attachments[]`) in `packages/types/src/leave/request.ts` matching [spec.md § Resource Shape](./spec.md#resource-shape-json-examples)
- [ ] T017 [P] Create `VacationTypeResource` in `packages/types/src/leave/vacation-type.ts` matching [contracts/admin-vacation-types.md § VacationTypeResource](./contracts/admin-vacation-types.md)
- [ ] T018 [P] Create `AttendanceTypeResource` in `packages/types/src/leave/attendance-type.ts` matching [contracts/admin-attendance-types.md § AttendanceTypeResource](./contracts/admin-attendance-types.md)
- [ ] T019 [P] Create `BalanceResource` in `packages/types/src/leave/balance.ts` matching [contracts/employee-requests.md § GET /balance](./contracts/employee-requests.md)
- [ ] T020 [P] Create types barrel export in `packages/types/src/leave/index.ts` re-exporting all from T016–T019
- [ ] T021 Add `export * from './leave';` line to `packages/types/src/index.ts`
- [ ] T022 [P] Create `HolidayLookupService` interface + `NoOpHolidayLookupService` implementation in `apps/api/src/leave/holiday-lookup.service.ts` per [research.md Decision 1](./research.md)
- [ ] T023 [P] Create `HolidayLookupService` unit test in `apps/api/src/leave/tests/holiday-lookup.service.spec.ts` (asserts no-op returns empty Set)
- [ ] T024 Create `LeaveModule` skeleton in `apps/api/src/leave/leave.module.ts` importing `PrismaModule`, `StorageModule`, `RbacModule`, `AttendanceModule` (for `WorkPlanResolverService`); no providers yet
- [ ] T025 Register `LeaveModule` in `apps/api/src/app.module.ts` imports array (after `AttendanceModule`)
- [ ] T026 Build shared packages to verify types/DTOs compile: `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build`

**Checkpoint**: Schema migrated, DB tables exist, shared types/DTOs compile, LeaveModule is wired into the app. Ready for user-story work.

---

## Phase 3: User Story 1 — Single-stage HR-approved vacation requests (Priority: P1) 🎯 MVP

**Goal**: Employee can submit a vacation request against a vacation type configured with `requires_manager_approval=false`, `requires_hr_approval=true`. HR admin lists requests, approves or rejects them. Employee sees their requests, can cancel pending ones, and views their balance per vacation type for the current calendar year (with cross-year split, proration for mid-year joiners, per-month/per-week cap enforcement on submission).

**Independent Test**: Per [quickstart.md Flow C + G + H](./quickstart.md):
1. Admin creates vacation type "Annual Leave" with `balance=21`, `max_days_per_month=7`, `max_days_per_week=5`, `requires_hr_approval=true`.
2. Employee submits vacation for 3 business days → 201, `status=pending`, `current_stage=hr_review`.
3. Admin lists requests → sees the new one.
4. Admin approves → `status=approved`.
5. Employee GET /balance → `used=3`, `pending=0`, `available=18`.
6. Employee tries to submit 6 days in the same month → 422 weekly-limit error (5 working days).

### Service Layer — Vacation Type CRUD

- [ ] T027 [P] [US1] Create `VacationTypeSerializer` in `apps/api/src/leave/serializers/vacation-type.serializer.ts` mapping `VacationType` Prisma entity → `VacationTypeResource`
- [ ] T028 [P] [US1] Create `VacationTypeService` in `apps/api/src/leave/vacation-type.service.ts` with methods `list(query)`, `findById(id)`, `create(dto)`, `update(id, dto)`, `delete(id)` — enforce 409 on delete when there are pending/escalated `Request`s referencing the type; enforce name uniqueness (409) on create/update
- [ ] T029 [US1] Add `VacationTypeService` unit tests in `apps/api/src/leave/tests/vacation-type.service.spec.ts` covering: list pagination, create uniqueness conflict, update name conflict, delete blocked by pending request, delete blocked by escalated request

### Service Layer — Balance Computation

- [ ] T030 [P] [US1] Create `BalanceSerializer` in `apps/api/src/leave/serializers/balance.serializer.ts` mapping aggregated balance data → `BalanceResource`
- [ ] T031 [US1] Create `BalanceService` in `apps/api/src/leave/balance.service.ts` with methods:
  - `daysInYear(year, req)` — working days intersecting that year
  - `daysInMonth(yearMonth, req)` — working days intersecting that calendar month
  - `daysInIsoWeek(isoWeekKey, req)` — working days intersecting that ISO week (key format `YYYY-Www`)
  - `workingDatesInRange(employeeId, start, end, tx?)` — applies WorkPlan and HolidayLookupService exclusions
  - `calculateForYear(employeeId, vacationTypeId, year)` — returns `{ total, used, pending, available, unlocked }` with proration, unlock gate, and `available=0` if not unlocked
  - Uses `dayjs` with `isoWeek` plugin for ISO week math
- [ ] T032 [US1] Add `BalanceService` unit tests in `apps/api/src/leave/tests/balance.service.spec.ts` covering: full-year join (no proration), mid-year join proration, used/pending aggregation over approved+pending, unlock gate, cross-year split (request spanning Dec→Jan: days_in_year split correctly), ISO-week boundary (request spanning two ISO weeks), holiday + non-working-day exclusion via WorkPlan + HolidayLookupService

### Service Layer — Approval State Machine (MVP subset)

- [ ] T033 [US1] Create `ApprovalService` in `apps/api/src/leave/approval.service.ts` with MVP methods:
  - `initialStageForSubmission(request, snapshot, employee)` — returns `{ status, current_stage }` per [spec.md § Approval Flow rule 0](./spec.md#approval-flow) (includes the `manager_id` null fallback: if `workflow_requires_manager_approval=true` but `employee.reportingTo=null`, skip manager stage)
  - `hrApprove(requestId, actingAdminId, notes?)` — validates `status='pending' AND current_stage='hr_review'`; writes `request_approvals` row; updates request; transactional
  - `hrReject(requestId, actingAdminId, rejection_reason)` — same validation; writes approval row; sets `status='rejected'`, `rejection_reason`
  - `employeeCancel(requestId, employeeId)` — validates ownership + status pending; sets `status='cancelled'`, `current_stage=null`
  - `adminCancel(requestId, actingAdminId, notes?)` — validates status is pending/approved; sets `status='cancelled'`
- [ ] T034 [US1] Add `ApprovalService` unit tests (MVP subset) in `apps/api/src/leave/tests/approval.service.spec.ts` covering: all 4 initial-stage combinations (only the 3 relevant to US1: hr-only, manager-id-null fallback to hr, auto-approve when both false), HR approve at hr_review, HR approve when NOT at hr_review returns 422, HR reject with missing reason returns 422, employee cancel of someone else's request returns 403, admin cancel at pending succeeds, admin cancel at rejected returns 422

### Service Layer — Request Service (MVP subset)

- [ ] T035 [P] [US1] Create `RequestSerializer` in `apps/api/src/leave/serializers/request.serializer.ts` mapping `Request` + relations → `RequestResource` (includes `current_stage`, `workflow_requires_manager_approval`, `workflow_requires_hr_approval`, empty `attachments[]` placeholder for now, `approvals[]` ordered ascending by `createdAt`)
- [ ] T036 [P] [US1] Create `RequestListSerializer` in `apps/api/src/leave/serializers/request-list.serializer.ts` mapping to lightweight `RequestListItem`
- [ ] T037 [P] [US1] Create `RequestApprovalSerializer` in `apps/api/src/leave/serializers/request-approval.serializer.ts` mapping one approval row → `ApprovalRow`
- [ ] T038 [US1] Create `RequestService` in `apps/api/src/leave/request.service.ts` with MVP methods:
  - `submitVacation(employeeId, dto)` — serializable transaction: validate vacation type exists + active; compute working dates via `BalanceService.workingDatesInRange`; run all submission validations in order (balance per intersected year, unlock, notice, overlap, holiday/non-working-day exclusion, per-month cap, per-week cap); capture `workflow_requires_manager_approval` and `workflow_requires_hr_approval` snapshot from vacation type; call `ApprovalService.initialStageForSubmission`; insert request; return serialized resource
  - `listOwn(employeeId, query)` — paginated
  - `listAdmin(query)` — paginated, supports all admin filters
  - `getById(id, scopeCheck)` — scope check: admin sees all, employee sees own only (403 otherwise)
  - `cancelOwn(id, employeeId)` — delegates to `ApprovalService.employeeCancel`
  - `adminCancel(id, adminId, notes?)` — delegates to `ApprovalService.adminCancel`
  - `getBalanceForCurrentYear(employeeId)` — iterates active vacation types, returns list of `BalanceResource`
- [ ] T039 [US1] Add `RequestService` unit tests in `apps/api/src/leave/tests/request.service.spec.ts` covering: submit happy path (single-month, business-days-only), submit fails on insufficient balance per year (single-year and cross-year), submit fails on unlock gate, submit fails on notice period, submit fails on overlap, submit returns 422 with specific month when monthly cap exceeded, submit returns 422 with specific ISO week when weekly cap exceeded, submit with all dates being holidays returns 422, listOwn scopes to caller, listAdmin returns all, getById employee scope check, balance returned per vacation type with used/pending/available/unlocked

### Controller Layer

- [ ] T040 [US1] Create `LeaveController` in `apps/api/src/leave/leave.controller.ts` mounted at `admin` (relative; global prefix adds /api/v1) with guards `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally); endpoints for this story:
  - `GET /admin/requests` → `RequestService.listAdmin`
  - `GET /admin/requests/:id` → `RequestService.getById` (admin scope)
  - `PUT /admin/requests/:id/approve` → `ApprovalService.hrApprove`
  - `PUT /admin/requests/:id/reject` → `ApprovalService.hrReject`
  - `PUT /admin/requests/:id/cancel` → `RequestService.adminCancel`
  - `GET /admin/vacation-types` → `VacationTypeService.list`
  - `POST /admin/vacation-types` → `VacationTypeService.create`
  - `GET /admin/vacation-types/:id` → `VacationTypeService.findById`
  - `PUT /admin/vacation-types/:id` → `VacationTypeService.update`
  - `DELETE /admin/vacation-types/:id` → `VacationTypeService.delete`
- [ ] T041 [US1] Create `LeaveEmployeeController` in `apps/api/src/leave/leave-employee.controller.ts` mounted at `employee` (relative; global prefix adds /api/v1) with guards `EmployeeGuard` (JwtAuthGuard runs globally); endpoints for this story:
  - `GET /employee/requests` → `RequestService.listOwn`
  - `POST /employee/requests` with `multipart/form-data` body → `RequestService.submitVacation` (only `type='vacation'` accepted at this stage; attendance added in US3, attachments in US4). Use `@UseInterceptors(FilesInterceptor)` only for US4; for now accept only JSON form fields.
  - `GET /employee/requests/:id` → `RequestService.getById` (employee scope)
  - `PUT /employee/requests/:id/cancel` → `RequestService.cancelOwn`
  - `GET /employee/balance` → `RequestService.getBalanceForCurrentYear`
- [ ] T042 [US1] Wire `VacationTypeService`, `BalanceService`, `ApprovalService`, `RequestService`, `HolidayLookupService`, and serializers into `LeaveModule` providers in `apps/api/src/leave/leave.module.ts`; add `LeaveController` and `LeaveEmployeeController` to controllers array
- [ ] T043 [US1] Hook permissions `PERMISSIONS.LEAVE_VIEW`, `LEAVE_APPROVE`, `LEAVE_REJECT`, `LEAVE_MANAGE_TYPES` to admin endpoints via `@Permissions()` decorator in `apps/api/src/leave/leave.controller.ts`

**Checkpoint**: Run `pnpm --filter api test apps/api/src/leave/tests`. Exercise quickstart.md Flow C (HR-only approval), Flow G (per-month cap), Flow H (cross-year). US1 complete and testable.

---

## Phase 4: User Story 2 — Multi-stage approval (manager + HR) (Priority: P2)

**Goal**: When a vacation type has `requires_manager_approval=true`, submissions first go through the employee's direct manager (`Employee.reportingTo`), then optionally to HR. The request's workflow flags are snapshotted at submission (edits to the vacation type do not retroactively affect in-flight requests). Managers can list their team's pending-at-manager-stage requests, approve/reject, and view all team requests regardless of stage.

**Independent Test**: Per [quickstart.md Flow B + D + J](./quickstart.md):
1. Vacation type has `requires_manager_approval=true`, `requires_hr_approval=false`.
2. Employee submits → `status=pending`, `current_stage=manager_review`.
3. Manager `GET /employee/requests/to-review` → sees the request.
4. Manager approves → `status=approved`, no HR step.
5. Another employee submits vacation under a type with both flags true → `current_stage=manager_review`; manager approves → `current_stage=hr_review`; admin approves → `status=approved`, `approvals[]` has both entries.
6. Snapshot test: flip type's flag mid-pending; request continues per original flags (Flow J).

### Service Layer

- [ ] T044 [US2] Extend `ApprovalService` in `apps/api/src/leave/approval.service.ts` with multi-stage methods:
  - `managerApprove(requestId, actingEmployeeId)` — dynamic authorization (`request.employee.reportingTo === actingEmployeeId` AND acting employee `status='active'`; resolved at action time per Clarification Q9); validates `status='pending' AND current_stage='manager_review'`; reads `request.workflow_requires_hr_approval` snapshot; if true, sets `current_stage='hr_review'` (still pending); if false, sets `status='approved'`, `current_stage=null`, `reviewed_by`/`reviewer_type='employee'`/`reviewed_at=now()`
  - `managerReject(requestId, actingEmployeeId, rejection_reason)` — same authorization; sets `status='rejected'`, `current_stage=null`, `rejection_reason`
  - Tighten `hrApprove` / `hrReject` to return 422 when `current_stage='manager_review'` (admin cannot bypass manager per Clarification Q12)
  - Ensure NO `request_approvals` row is ever written with `stage='manager' AND reviewer_type='admin'` (invariant enforced at service layer per spec acceptance criterion)
- [ ] T045 [US2] Extend `ApprovalService` unit tests in `apps/api/src/leave/tests/approval.service.spec.ts` covering: manager approve advances to hr_review when `workflow_requires_hr_approval=true`; manager approve finalizes to approved when false; manager approve by non-direct-manager returns 403; manager approve by deactivated caller returns 403; dynamic resolution (reassigning `reportingTo` mid-pending makes NEW manager the authorized reviewer); manager reject; admin approve at `current_stage='manager_review'` returns 422; admin reject at `manager_review` returns 422; no approval row is ever written with `stage='manager' AND reviewer_type='admin'`; snapshot-immutable behavior (flipping vacation type flag mid-pending does not change request behavior)
- [ ] T046 [US2] Extend `RequestService` in `apps/api/src/leave/request.service.ts` with methods:
  - `listToReview(managerEmployeeId, query)` — paginated list where `employee.reportingTo = managerEmployeeId` AND `status='pending'` AND `current_stage='manager_review'`
  - `listTeamRequests(managerEmployeeId, query)` — paginated list where `employee.reportingTo = managerEmployeeId` (any status/stage); supports `status`, `stage`, `type`, `employee_id`, `date_from`/`date_to`
  - `getByIdAsManager(id, managerEmployeeId)` — 403 if subject's `reportingTo != managerEmployeeId`
- [ ] T047 [US2] Extend `RequestService` unit tests covering: to-review scopes to direct reports only, empty list when caller has no reports, team-requests includes all stages/statuses, team-requests excludes ex-reports (employees whose `reportingTo` was reassigned away), getByIdAsManager 403 on non-reports

### Controller Layer

- [ ] T048 [US2] Create `LeaveManagerController` in `apps/api/src/leave/leave-manager.controller.ts` mounted at `employee` (relative; global prefix adds /api/v1) with guards `EmployeeGuard` (JwtAuthGuard runs globally); endpoints:
  - `GET /employee/requests/to-review` → `RequestService.listToReview`
  - `GET /employee/team-requests` → `RequestService.listTeamRequests`
  - `GET /employee/requests/:id/detail-as-manager` → `RequestService.getByIdAsManager`
  - `PUT /employee/requests/:id/approve` → `ApprovalService.managerApprove`
  - `PUT /employee/requests/:id/reject` → `ApprovalService.managerReject`
- [ ] T049 [US2] Register `LeaveManagerController` in `apps/api/src/leave/leave.module.ts` controllers array

**Checkpoint**: Run service tests. Exercise quickstart.md Flows B (manager-only), D (both stages), E (manager rejects), J (snapshot immutability). US2 complete and independently testable.

---

## Phase 5: User Story 3 — Attendance-type requests (Priority: P2)

**Goal**: Admin manages attendance types (e.g., Permission with `has_limit=true`, `max_hours_per_month=8`, `max_requests_per_month=4`, `max_hours_per_request=3`). Employees submit attendance requests (single day + time range) for approval. Monthly limits enforced. Attendance types never require manager approval (always `workflow_requires_manager_approval=false`).

**Independent Test**: Per [quickstart.md](./quickstart.md) (implied attendance flow):
1. Admin creates attendance type "Permission" with limits and `requires_approval=false` → auto-approve.
2. Employee submits 2-hour Permission request for today → 201, `status=approved` (auto).
3. Admin creates attendance type "Work From Home" with `requires_approval=true`.
4. Employee submits WFH request → `status=pending`, `current_stage=hr_review`.
5. Admin approves → `status=approved`.
6. Employee submits 5th Permission this month (when max=4) → 422 with monthly-request-limit error.

### Service Layer

- [ ] T050 [P] [US3] Create `AttendanceTypeSerializer` in `apps/api/src/leave/serializers/attendance-type.serializer.ts` mapping `AttendanceType` → `AttendanceTypeResource`
- [ ] T051 [P] [US3] Create `AttendanceTypeService` in `apps/api/src/leave/attendance-type.service.ts` with methods `list`, `findById`, `create`, `update`, `delete` — enforce 409 on delete when pending/escalated requests reference the type; enforce name uniqueness (409)
- [ ] T052 [US3] Add `AttendanceTypeService` unit tests in `apps/api/src/leave/tests/attendance-type.service.spec.ts` covering: create uniqueness, update uniqueness, delete blocked by pending request, `hasLimit=true` requires at least one limit field set
- [ ] T053 [US3] Extend `RequestService.submitAttendance` in `apps/api/src/leave/request.service.ts` — serializable transaction: validate attendance type exists + active; validate `end_time > start_time`; compute hours from start/end; overlap check (same `request_date` with overlapping times); if `attendance_type.has_limit=true`: monthly request count + monthly hours sum + per-request hours checks; set `workflow_requires_manager_approval=false`, `workflow_requires_hr_approval=attendance_type.requires_approval`; call `ApprovalService.initialStageForSubmission` (will return either `hr_review` pending or `approved` auto); insert and return
- [ ] T054 [US3] Extend `RequestService` unit tests covering: attendance submit happy path, end_time <= start_time returns 422, overlap with existing same-day request returns 422, monthly count limit exceeded returns 422 with specific message, monthly hours limit exceeded returns 422, per-request hours exceeded returns 422, auto-approval when `requires_approval=false`, hr_review pending when `requires_approval=true`

### Controller Layer

- [ ] T055 [US3] Extend `LeaveController` in `apps/api/src/leave/leave.controller.ts` with attendance-type endpoints:
  - `GET /admin/attendance-types` → `AttendanceTypeService.list`
  - `POST /admin/attendance-types` → `AttendanceTypeService.create`
  - `GET /admin/attendance-types/:id` → `AttendanceTypeService.findById`
  - `PUT /admin/attendance-types/:id` → `AttendanceTypeService.update`
  - `DELETE /admin/attendance-types/:id` → `AttendanceTypeService.delete`
- [ ] T056 [US3] Extend `LeaveEmployeeController` POST `/employee/requests` in `apps/api/src/leave/leave-employee.controller.ts`. Validation uses `CreateLeaveRequestSchema = z.union([CreateVacationRequestSchema, CreateAttendanceRequestSchema])` from `@hrm/dto/leave/create-request.schema` — Zod's union picks the correct branch by the `type` literal at parse time, so the handler body just dispatches by `dto.type` to `RequestService.submitVacation` / `submitAttendance`. Do NOT call `schema.parse()` manually — wire the union schema through `ZodValidationPipe`.
- [ ] T057 [US3] Register `AttendanceTypeService` in `apps/api/src/leave/leave.module.ts` providers

**Checkpoint**: Exercise attendance flows (auto-approve, HR-approved, monthly limit). US1+US2+US3 all functional.

---

## Phase 6: User Story 4 — Request attachments (Priority: P3)

**Goal**: Employees can attach up to 5 files (JPEG/PNG/PDF, ≤5MB each) when submitting a request. Attachments are uploaded multipart and persisted via the existing `StorageService`, linked through the `request_attachments` junction table. `GET request detail` responses include `attachments[]` with URLs.

**Independent Test**: Per [quickstart.md Flow I](./quickstart.md):
1. Employee submits vacation with 2 attached PDFs → 201 with `data.attachments[]` having 2 entries with URLs.
2. Attempt 6-file submission → 422.
3. Attempt 6MB file → 422.
4. Attempt .docx → 422.

### Service Layer

- [ ] T058 [US4] Extend `RequestService.submitVacation` and `RequestService.submitAttendance` in `apps/api/src/leave/request.service.ts` to accept optional `files: Express.Multer.File[]`; inside the same submission transaction:
  - Validate count ≤ 5, each file size ≤ 5MB, MIME ∈ {`image/jpeg`, `image/png`, `application/pdf`} (any failure → 422 with the specific field error)
  - Call `StorageService.upload(buffer, mime, 'request_attachments', originalName)` for each file
  - Insert a `RequestAttachment` row linking `requestId` to each returned `fileId`
- [ ] T059 [US4] Extend `RequestSerializer` in `apps/api/src/leave/serializers/request.serializer.ts` to populate `attachments[]` by loading `RequestAttachment` + `File` relations and mapping each to `{ id, original_name, mime_type, size, url }` (use existing `StorageService.getUrl`)
- [ ] T060 [US4] Extend `RequestService` unit tests in `apps/api/src/leave/tests/request.service.spec.ts` covering: submit with 1 valid attachment succeeds and creates RequestAttachment row; 6 files returns 422; file >5MB returns 422; wrong MIME returns 422; detail response includes attachments array; cancelling a request retains attachments (no deletion); deleting a request cascades attachments (verify ON DELETE CASCADE through RequestAttachment but NOT through File, since File has `onDelete: Restrict`)

### Controller Layer

- [ ] T061 [US4] Update `LeaveEmployeeController` POST `/employee/requests` in `apps/api/src/leave/leave-employee.controller.ts` to apply `@UseInterceptors(FilesInterceptor('attachments', 5, { limits: { fileSize: 5 * 1024 * 1024 } }))` and pass `files` parameter (`@UploadedFiles()`) to `RequestService.submitVacation` / `submitAttendance`

**Checkpoint**: Exercise attachment flows. All prior stories still work.

---

## Phase 7: User Story 5 — HR escalation (Priority: P3)

**Goal**: HR admin can escalate a request at `hr_review` to another admin. Only the `escalated_to` admin can approve or reject the escalated request; other admins get 403. Cancellation from `escalated` status is permitted: the owning employee can cancel their own request, and ANY admin can cancel.

**Independent Test**: Per [quickstart.md Flow F](./quickstart.md):
1. Submit a request that reaches `hr_review`.
2. Admin A escalates to Admin B → `status=escalated`, `escalated_to=B.id`, `current_stage='hr_review'`.
3. Admin C attempts approve → 403.
4. Admin B approves → `status=approved`; approval history shows hr/escalated then hr/approved.
5. New escalated request, employee cancels it → 200, `status=cancelled`.
6. Another escalated request, non-escalated_to admin cancels → 200.

### Service Layer

- [ ] T062 [US5] Extend `ApprovalService` in `apps/api/src/leave/approval.service.ts` with `hrEscalate(requestId, actingAdminId, escalatedToAdminId)`:
  - Validates `status='pending' AND current_stage='hr_review'`
  - Validates `escalatedToAdminId !== actingAdminId` (422 otherwise per Clarification Q5 / acceptance criterion)
  - Validates target admin exists (422 if not)
  - Writes `request_approvals` row with `stage='hr'`, `action='escalated'`, `escalated_to`, `reviewer_type='admin'`, `reviewer_id=actingAdminId`
  - Sets `request.status='escalated'`, `request.escalated_to=escalatedToAdminId` (retain `current_stage='hr_review'`)
- [ ] T063 [US5] Tighten `hrApprove` and `hrReject` in `apps/api/src/leave/approval.service.ts`: when `status='escalated'`, enforce `actingAdminId === request.escalated_to`; else return 403. Keep original rule for `status='pending' AND current_stage='hr_review'`.
- [ ] T064 [US5] Extend `adminCancel` in `apps/api/src/leave/approval.service.ts` to accept `status='escalated'` (in addition to pending / approved). Per Clarification Q13, ANY admin may cancel an escalated request — no `escalated_to` restriction applies to cancel.
- [ ] T065 [US5] Extend `employeeCancel` in `apps/api/src/leave/approval.service.ts` to accept `status='escalated'` (in addition to pending). Per Clarification Q13, the owning employee may cancel their own escalated request.
- [ ] T066 [US5] Extend `ApprovalService` unit tests in `apps/api/src/leave/tests/approval.service.spec.ts` covering: escalate happy path; escalate-to-self returns 422; escalate from non-hr stage returns 422; escalate-to-nonexistent-admin returns 422; approve by non-escalated_to admin on escalated request returns 403; approve by escalated_to admin on escalated request succeeds; reject by escalated_to admin succeeds; employee cancel at escalated succeeds; any-admin cancel at escalated succeeds; employee cancel at rejected returns 422

### Controller Layer

- [ ] T067 [US5] Add `PUT /admin/requests/:id/escalate` route to `LeaveController` in `apps/api/src/leave/leave.controller.ts` → `ApprovalService.hrEscalate`
- [ ] T068 [US5] Verify existing `LeaveController` approve/reject/cancel routes still work by re-running the US1/US2 tests; behavior now varies by status (the service-layer changes should be transparent to the controller)

**Checkpoint**: Exercise escalation flow (F). All stories now complete.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T069 [P] Add structured state-transition log lines in `apps/api/src/leave/approval.service.ts` using the NestJS `Logger` — one line per transition with request_id, from_state, to_state, actor_type, actor_id (no PII in message body)
- [ ] T070 [P] Verify `PERMISSIONS.LEAVE_VIEW`, `LEAVE_APPROVE`, `LEAVE_REJECT`, `LEAVE_MANAGE_TYPES` are pre-seeded in RBAC (check `apps/api/src/rbac/seeders/` or equivalent); if not seeded for this deployment, seed them via a one-off script referenced from the quickstart (do not create new migrations)
- [ ] T071 Run the full M07 service-test suite: `pnpm --filter api test apps/api/src/leave`; ensure >95% line coverage on services per Principle V
- [ ] T072 Build shared packages end-to-end: `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build`
- [ ] T073 Manually execute quickstart.md flows A–J locally to validate end-to-end behavior
- [ ] T074 Update `docs/STATUS.md` to mark M07 as `complete` with today's date (user merges the PR)
- [ ] T075 Before opening PR: diff `CLAUDE.md` against `origin/main` and revert any accidental mutation (Principle I compliance check)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1, T001–T003)**: No dependencies; can start immediately.
- **Foundational (Phase 2, T004–T026)**: Depends on Setup. BLOCKS all user stories. Must complete (schema migrated, types/DTOs compiled, LeaveModule wired) before any story task runs.
- **US1 (Phase 3)**: Depends on Foundational. The MVP increment.
- **US2 (Phase 4)**: Depends on Foundational + US1 (because it extends `ApprovalService` and `RequestService`).
- **US3 (Phase 5)**: Depends on Foundational + US1 (shares `POST /employee/requests` endpoint and submission transaction).
- **US4 (Phase 6)**: Depends on Foundational + US1. Can be parallel to US3 (different files: attachments vs. attendance logic).
- **US5 (Phase 7)**: Depends on Foundational + US1. Can be parallel to US3, US4.
- **Polish (Phase 8)**: Depends on all preceding stories.

### User Story Dependencies

- **US1 (P1, MVP)**: Standalone after Foundational. Testable independently via quickstart flows C / G / H.
- **US2 (P2)**: Extends US1 services; requires US1 controllers to be in place. Adds a new controller (`LeaveManagerController`).
- **US3 (P2)**: Extends US1's submission flow to handle attendance type. Adds new service + serializer + attendance-type CRUD endpoints. Independently testable.
- **US4 (P3)**: Extends US1's submission flow with multipart attachment handling. Independently testable.
- **US5 (P3)**: Extends US1's admin flow with escalation logic. Independently testable.

### Within Each User Story

- Serializers and DTOs → Services → Controllers → Module registration.
- Each service has its unit test task (can run alongside implementation).
- Controller tests are deferred to M32 per Principle V.

### Parallel Opportunities

- **Phase 2 parallelism**: T008–T013 (DTOs) all [P], T016–T019 (types) all [P], T022 (service stub) [P], T023 (service test) [P].
- **US1 parallelism**: T027 (VacTypeSerializer), T030 (BalanceSerializer), T035 / T036 / T037 (request serializers) all [P]. Services T028/T031/T033/T038 are sequential because they depend on each other (BalanceService used by RequestService, ApprovalService used by RequestService).
- **US3 parallelism**: T050 (AttTypeSerializer) and T051 (AttTypeService) are [P] with each other.
- **Stories US3 / US4 / US5**: All three can proceed in parallel by separate developers since they touch different services and endpoints.

---

## Parallel Example: Phase 2 Foundational

```bash
# After T004-T007 complete (schema + migration), launch these in parallel:
Task: "T008 Create Zod DTO for vacation-request submission ..."
Task: "T009 Create Zod DTO for attendance-request submission ..."
Task: "T010 Create Zod DTOs for approve/reject/escalate/cancel actions ..."
Task: "T011 Create Zod DTOs for vacation-type CRUD ..."
Task: "T012 Create Zod DTOs for attendance-type CRUD ..."
Task: "T013 Create Zod DTO for admin/employee/manager query filters ..."
Task: "T016 Create TypeScript resource types RequestResource ..."
Task: "T017 Create VacationTypeResource ..."
Task: "T018 Create AttendanceTypeResource ..."
Task: "T019 Create BalanceResource ..."
Task: "T022 Create HolidayLookupService interface + NoOpHolidayLookupService ..."
Task: "T023 Create HolidayLookupService unit test ..."
```

## Parallel Example: User Story 1

```bash
# Independent tasks within US1 that can run in parallel:
Task: "T027 Create VacationTypeSerializer ..."
Task: "T030 Create BalanceSerializer ..."
Task: "T035 Create RequestSerializer ..."
Task: "T036 Create RequestListSerializer ..."
Task: "T037 Create RequestApprovalSerializer ..."

# After serializers exist, launch service tests alongside implementation:
Task: "T029 VacationTypeService unit tests ..." (runs while T028 is implemented)
Task: "T032 BalanceService unit tests ..." (runs while T031 is implemented)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. **Phase 1 + Phase 2 + Phase 3** = MVP. Ship US1.
2. **Stop and validate**: Run quickstart Flow C (HR-only approval), Flow G (per-month cap), Flow H (cross-year). Confirm balance math and submission validations.
3. Internal demo / first deploy.

### Incremental Delivery

1. MVP (US1) → deploy.
2. Add US2 (manager review) → next release.
3. Add US3 (attendance) → parallel or next.
4. Add US4 (attachments) → parallel or next.
5. Add US5 (escalation) → parallel or next.
6. Polish → final PR.

### Parallel Team Strategy

Once Foundational (Phase 2) is complete:
- **Engineer A**: US1 end-to-end (P1 MVP).
- After US1 ships:
  - **Engineer A**: US2 (manager review) since it extends shared services.
  - **Engineer B**: US3 (attendance) — works on new `AttendanceTypeService` and extends submission.
  - **Engineer C**: US4 (attachments) — works on `RequestService` multipart extension.
- US5 (escalation) can slot in once US1 is stable, in parallel with US2/US3/US4.

---

## Notes

- `[P]` tasks = different files, no internal dependencies at the task level.
- `[Story]` label maps tasks to user stories for traceability.
- Each user story is independently testable via service-level unit tests per Principle V. E2E tests are M32's responsibility per plan.md.
- Principle I: No task in this list mutates `CLAUDE.md`. Final polish task (T075) explicitly verifies CLAUDE.md is unchanged before PR.
- Principle III: Only one cross-module edit (T006 — reverse relation on `File`), declared explicitly in plan.md.
- All service tasks include a companion test task or extend an existing test file; do not skip tests.
- Commit after each task or logical group; user manages git (plan.md note).
- If a task can't proceed because M04/M06 state in `apps/api/src` doesn't match what the code audit found, STOP and reconcile before adding workarounds.
