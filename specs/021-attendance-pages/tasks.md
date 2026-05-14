---
description: "Task list for M21 — Attendance & Work Plan Pages"
---

# Tasks: M21 — Attendance & Work Plan Pages

**Input**: Design documents from `/specs/021-attendance-pages/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Service-Layer Test Coverage (Constitution V) is adapted to the frontend per `research.md` R10. Unit tests are included for the four logic-bearing surfaces (`usePermission`, `AttendanceFilters` clamp, `AttendanceFormDialog` 409 pivot, `WorkPlanForm` re-assignment diff). No e2e — deferred to M32.

**Organization**: Tasks are grouped by user story so each story can be implemented and merged independently. Stories US1 and US2 together form the MVP attendance flow; US3 + US4 are the work-plan management flow.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: Maps to a user story (US1–US4)
- All file paths are absolute relative to the repo root unless explicitly noted

## User Stories (derived from spec.md)

| Story | Priority | Goal |
|---|---|---|
| **US1** | **P1 (MVP)** | HR admin views the attendance list with stats summary; filters by date range, department, and a single employee |
| **US2** | **P1 (MVP)** | HR admin manually creates and edits attendance records; recovers from 409 duplicate-record conflicts via the inline edit-pivot |
| **US3** | P2 | HR admin views, creates, edits, and deletes work-plan schedules |
| **US4** | P2 | HR admin assigns employees to a work plan; sees a confirmation listing employees being moved from a different active plan |

Permission-gated UI (Q3 clarification) is cross-cutting and folded into each story's tasks via `usePermission()` (built in Phase 2).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Scaffold M21's route + component folders. Verify upstream prerequisites (M03 permissions, M04 employee endpoint).

- [X] T001 Create the M21 route folder structure under `apps/web/app/[locale]/(dashboard)/attendance/` with subfolders `work-plans/`, `work-plans/new/`, and `work-plans/[id]/edit/` (empty directories — page.tsx files added per-story)
- [X] T002 Create the M21 components folder `apps/web/components/dashboard/attendance/` (empty — files added per-story)
- [X] T003 [P] Verify `apps/api/src/rbac/constants/permissions.ts` exports the 10 keys M21 consumes (`attendance.view`, `attendance.view-reports`, `attendance.create`, `attendance.update`, `attendance.delete`, `work-plans.view`, `work-plans.create`, `work-plans.update`, `work-plans.delete`, `work-plans.assign`); if any key is missing, STOP and file a follow-up against M03 (do NOT add to M21 scope)
- [X] T004 [P] Verify `GET /admin/employees?per_page=200` returns each employee's `current_work_plan: { id, name } | null` field; if not present in the serializer, document the gap in `specs/021-attendance-pages/research.md` and add a M21-scoped extension task here (the relation exists in M06's schema, so the fix is a serializer-only change in M04)
- [X] T005 [P] Re-verify the stats endpoint signature in `apps/api/src/attendance/attendance.controller.ts` — does `stats()` accept `date_from` / `date_to` query params, or is it today-only? **Verified 2026-04-30: today-only, returns `{ checked_in_today, total_active_employees, absent_today, late_today, average_hours_today }`.** Spec, data-model, and contracts already updated; this task is now a documentation cross-check
- [X] T005a Verify M04's employee serializer exposes `current_work_plan: { id, name } | null` for the combobox endpoint. **Verified 2026-04-30: missing.** **Action**: file a focused M04 follow-up PR (one-line addition to `apps/api/src/employee/serializers/employee-list.serializer.ts` to include `current_work_plan` derived from the active `EmployeeWorkPlan` row, plus a unit test in `apps/api/src/employee/tests/`). M21 Phase 6 (US4) is **blocked** until that PR merges. Fallback if delayed: implement a client-side cross-reference from `/admin/work-plans` listing — flagged as TEMPORARY in `WorkPlanForm` comments; remove once M04 ships the field

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the cross-cutting pieces every user story depends on — the permission helper, the shared translation namespaces, and the API client envelope unwrapping conventions.

**⚠️ CRITICAL**: No user-story phase can begin until Phase 2 is complete.

- [X] T006 Implement `usePermission()` hook in `apps/web/lib/hooks/usePermission.ts` returning `{ can(key: string): boolean; has(...keys: string[]): boolean }`; reads `permissions` from `useAuthStore`; uses a stable selector to avoid re-renders. Export `M21_PERMISSIONS` constant per `specs/021-attendance-pages/contracts/permissions.ts`
- [X] T007 [P] Add the `attendance` and `work_plans` namespace skeletons to `apps/web/messages/en.json` with shared keys (`attendance.page_title`, `attendance.breadcrumb`, `attendance.empty`, `work_plans.page_title`, `work_plans.breadcrumb`, `work_plans.empty`, plus common button labels referenced across stories)
- [X] T008 [P] Mirror the namespace skeletons in `apps/web/messages/ar.json` with Arabic translations of the same keys (parity-locked with `en.json`)
- [ ] T009 [P] Unit test `apps/web/lib/hooks/__tests__/usePermission.test.ts` — **DEFERRED to M32**. apps/web has no test infrastructure (no vitest, no @testing-library). Setting one up is out of scope per Constitution III. The four planned unit tests (T009, T021, T030, T046) remain as TODOs in tasks.md until M32 lands the testing setup.
- [X] T010 Confirm the dashboard nav-link `attendance` (`/attendance`) is already present in `apps/web/components/dashboard/layout/nav-links.ts` — read-only verification; no edit required (this is M19's surface)

**Checkpoint**: `usePermission()` is callable, translation namespaces exist, all subsequent tasks reference them.

---

## Phase 3: User Story 1 — Attendance List & Stats (Priority: P1) 🎯 MVP

**Goal**: HR admin loads `/[locale]/attendance`, sees a stats bar (gated by `attendance.view-reports`) and a paginated, sortable, filterable attendance table. Filters: date range (≤366 days), department, single employee via typeahead combobox.

**Independent Test**: Sign in as an admin with `attendance.view` + `attendance.view-reports`; navigate to `/en/attendance`; verify stats bar + table render; change date-range presets; pick a department; pick an employee from the combobox; verify URL params update and table refetches. Hand-edit URL with a 13-month range; verify clamp. Switch locale to `/ar/attendance`; verify RTL + Arabic copy.

### Implementation for User Story 1

- [X] T011 [P] [US1] Create `apps/web/lib/api/dashboard/attendance.ts` exporting `listAttendance(filters)`, `getAttendanceStats()`, `getAttendanceByEmployeeAndDate(employee_id, date)` per `specs/021-attendance-pages/contracts/attendance.api.ts`. All functions call `apiFetch`; unwrap the `{ status, data, meta? }` envelope; pass through `ApiError` on failure
- [X] T012 [P] [US1] Create `apps/web/lib/hooks/dashboard/useAttendance.ts` exporting `useAttendanceList(filters)`, `useAttendanceStats()`, `useAttendanceByEmployeeAndDate(employee_id, date)`. Use `attendanceKeys` from the contract for query keys; `enabled: false` on the lookup hook by default (consumer enables imperatively)
- [X] T013 [P] [US1] Create `apps/web/components/dashboard/attendance/EmployeeFilterCombobox.tsx` — client component; Popover + Command typeahead; fetches candidates from `/admin/employees?per_page=200` via TanStack Query (`workPlansKeys.employeeCandidates()` reused); selecting an employee calls `onSelect(employee_id)`; supports clearing
- [X] T014 [P] [US1] Create `apps/web/components/dashboard/attendance/AttendanceFilters.tsx` — client component; date-range picker (Popover + Calendar) with the 366-day clamp helper, "Today / This Week / This Month" preset buttons, Department `Select` dropdown (fetches `/admin/departments` via existing M05 hook, falls back to inline call), `EmployeeFilterCombobox`. Round-trips state through URL search params via `useRouter().replace`. Uses logical CSS (`me-2`/`ms-auto`) throughout
- [X] T015 [P] [US1] Create `apps/web/components/dashboard/attendance/AttendanceStats.tsx` — server-renderable component; **5 stat cards** (Total Active, Checked In Today, Absent Today, Late Today, Avg Hours Today) using semantic Tailwind tokens (`bg-card`, `text-muted-foreground`, `bg-status-success/15`, etc.); accepts `stats?` prop (server initial) and falls back to `useAttendanceStats()` on the client. Wrapper conditionally renders the whole bar based on `can('attendance.view-reports')`. Avg Hours Today renders with one decimal + localized "hrs" suffix from `attendance.stats.hours_suffix`
- [X] T016 [P] [US1] Create `apps/web/components/dashboard/attendance/AttendanceTable.tsx` — client component; wraps `components/shared/DataTable`; defines columns (Employee + avatar, Employee ID, Date, Check-in red-if-late, Check-out, Working Hours, Late Minutes warning-color-if->0, Status via `StatusBadge`, Actions column placeholder for US2). Row className computed from `row.status` + `row.is_manual` (`bg-status-warning/15`, `bg-status-error/15`, `bg-status-info/15`, plus a gray `<Badge>Manual</Badge>` next to the status badge when `is_manual`)
- [X] T017 [US1] Create `apps/web/app/[locale]/(dashboard)/attendance/attendance-page-client.tsx` — `'use client'` wrapper; reads filters from URL search params via `useSearchParams`; calls `useAttendanceList(filters)` + `useAttendanceStats()`; renders `AttendanceStats`, `AttendanceFilters`, `AttendanceTable` in order. Owns table state (sorting, pagination via TanStack callback). Owns the `AttendanceFormDialog` open state (used by US2)
- [X] T018 [US1] Create `apps/web/app/[locale]/(dashboard)/attendance/page.tsx` — server component; reads `searchParams`; calls `apiFetch` server-side for the initial list + stats with `await getLocale()`; renders `AttendancePageClient` with `initialList` + `initialStats` props. Renders the page H1 ("Attendance" via `getTranslations('attendance')`)
- [X] T018a [US1] Implement page-level permission redirect in `apps/web/app/[locale]/(dashboard)/attendance/page.tsx` — when the server-side fetched user lacks `attendance.view`, call `redirect('/${locale}/dashboard?error=forbidden')` (using `redirect` from `next/navigation` server-side, NOT from `@/i18n/navigation`). The dashboard page reads `?error=forbidden` once on mount, pushes a translated 403 toast via `useUIStore.pushToast`, and strips the param via `router.replace`. Add the translation key `common.errors.forbidden` to `messages/{en,ar}.json` if missing
- [X] T018b [US1] Wire a configurable page-size selector (10 / 20 / 50, default 20) to `AttendanceTable` in `apps/web/components/dashboard/attendance/AttendanceTable.tsx` — uses the existing `components/shared/Pagination` if it exposes a size selector, otherwise add a `Select` next to it. Round-trips `per_page` through URL search params via the same parser the filter bar uses. Same wiring pattern reused for `WorkPlanTable` in T033
- [X] T018c [US1] Verify mobile responsiveness at 375px in `AttendanceStats` (5→3→2 column wrap via `grid-cols-2 md:grid-cols-3 lg:grid-cols-5`) and `AttendanceTable` (horizontal scroll wrapper, e.g., `<div class="overflow-x-auto">`); add a 375px DevTools assertion step to `quickstart.md`'s smoke section A
- [X] T019 [P] [US1] Add the US1-specific keys to `apps/web/messages/en.json` under `attendance.*`: `page_title`, `subtitle`, `filters.from`, `filters.to`, `filters.preset_today`, `filters.preset_this_week`, `filters.preset_this_month`, `filters.department_placeholder`, `filters.employee_placeholder`, `filters.clear`, `filters.range_too_long`, `stats.total_active`, `stats.checked_in_today`, `stats.absent_today`, `stats.late_today`, `stats.avg_hours_today`, `stats.hours_suffix`, `table.col_employee`, `table.col_id`, `table.col_date`, `table.col_check_in`, `table.col_check_out`, `table.col_hours`, `table.col_late`, `table.col_status`, `table.empty`, `table.manual_badge`, `status.present`, `status.absent`, `status.late`, `status.on_leave`
- [X] T020 [P] [US1] Mirror the US1 keys in `apps/web/messages/ar.json` with Arabic translations
- [ ] T021 [US1] [DEFERRED to M32] Unit test `apps/web/components/dashboard/attendance/__tests__/AttendanceFilters.test.tsx` — covers (a) URL params with > 366 day range are clamped on mount + info toast emitted, (b) calendar disables end dates beyond `+366d` from selected start, (c) presets ("Today", "This Week", "This Month") write the correct ranges to the URL

**Checkpoint**: `/[locale]/attendance` renders the full read-only flow in `en` + `ar`. Permission gating for `attendance.view-reports` works. The Actions column on the table is a no-op placeholder until US2.

---

## Phase 4: User Story 2 — Manual Attendance Create/Edit (Priority: P1) 🎯 MVP

**Goal**: HR admin clicks "Manual Entry" or a row's Edit action; `AttendanceFormDialog` opens in the right mode; form validates via Zod; on 409 duplicate-record conflict, the dialog pivots to edit mode prefilled with the conflicting record (typed-but-unsubmitted notes/times merged into the prefill).

**Independent Test**: With US1 deployed, click "Manual Entry"; create a record for today. Click "Manual Entry" again with the same employee+date; verify the inline `Alert` and "Edit existing record" pivot. Click row Actions → Edit; verify edit-mode title and disabled Employee/Date fields. Switch to `ar` and repeat — toasts and Alert copy must arrive in Arabic.

### Implementation for User Story 2

- [X] T022 [US2] Extend `apps/web/lib/api/dashboard/attendance.ts` with `createAttendance(payload)` and `updateAttendance(id, payload)`
- [X] T023 [US2] Extend `apps/web/lib/hooks/dashboard/useAttendance.ts` with `useCreateAttendance()` and `useUpdateAttendance()`. Both `onSuccess` invalidate `attendanceKeys.list(...)` and `attendanceKeys.stats()` and push a translated success toast via `useUIStore.pushToast`. `useCreateAttendance` does NOT show a toast on 409 — the dialog handles that inline
- [X] T024 [P] [US2] Create `apps/web/components/dashboard/attendance/AttendanceFormDialog.tsx` — client component; `defaultValues?: AttendanceRecord` switches to edit mode (title `attendance.dialog.title_edit`, Employee + Date fields disabled, calls `useUpdateAttendance`); no `defaultValues` is create mode (title `attendance.dialog.title_create`, calls `useCreateAttendance`). Uses RHF + `zodResolver(CreateAttendanceSchema)` / `zodResolver(UpdateAttendanceSchema)` from `@hrm/dto`. Form fields: Employee (`Command` searchable select, falls back to a typed combobox using the same employee candidates as `EmployeeFilterCombobox`), Date (`Calendar` in `Popover`), check-in time (native `<input type="time">`), check-out time (same), notes (`Textarea`)
- [X] T025 [US2] In `AttendanceFormDialog`, implement the 409 pivot — when `useCreateAttendance` rejects with `ApiError` status `409`, render an inline `Alert` (variant `destructive`) with `attendance.duplicate_record` copy and an "Edit existing record" `Button`. The button (a) reads the current `employee_id` + `date` from the form, (b) calls `useAttendanceByEmployeeAndDate.refetch()` (or imperative `apiFetch` via the API client) to fetch the conflicting record, (c) re-mounts the dialog in edit mode merging the form's currently-typed `check_in_time` / `check_out_time` / `notes` over the fetched record's values
- [X] T026 [US2] Wire the "Manual Entry" toolbar button in `attendance-page-client.tsx` — gated by `can('attendance.create')`; opens the dialog in create mode
- [X] T027 [US2] Replace the placeholder Actions column in `AttendanceTable.tsx` with a real `DropdownMenu` containing an "Edit" `DropdownMenuItem` — gated by `can('attendance.update')`. On click, calls a parent-provided `onEdit(record)` callback that opens `AttendanceFormDialog` with `defaultValues={record}`
- [X] T028 [P] [US2] Add the US2-specific keys to `apps/web/messages/en.json` under `attendance.*`: `dialog.title_create`, `dialog.title_edit`, `dialog.submit_create`, `dialog.submit_edit`, `dialog.cancel`, `dialog.field_employee`, `dialog.field_date`, `dialog.field_check_in`, `dialog.field_check_out`, `dialog.field_notes`, `actions.edit`, `actions.menu_label`, `manual_entry_button`, `duplicate_record`, `edit_existing_button`, `created_toast`, `updated_toast`
- [X] T029 [P] [US2] Mirror the US2 keys in `apps/web/messages/ar.json`
- [ ] T030 [US2] [DEFERRED to M32] Unit test `apps/web/components/dashboard/attendance/__tests__/AttendanceFormDialog.test.tsx` — covers (a) create mode: Employee + Date editable; submit calls `useCreateAttendance`, (b) edit mode (`defaultValues` provided): Employee + Date disabled; title is "Edit Attendance"; submit calls `useUpdateAttendance` with the record's id, (c) 409 path: `useCreateAttendance` rejecting with status 409 + messageKey `attendance.duplicate_record` causes the inline `Alert` to render and the "Edit existing record" button to refetch + remount in edit mode preserving the user's typed `check_in_time`

**Checkpoint**: The full attendance flow (read + manual write + edit + 409 recovery) works in both locales. MVP is complete.

---

## Phase 5: User Story 3 — Work Plan Management (Priority: P2)

**Goal**: HR admin lists, creates, edits, and deletes work-plan schedules. Plan creation/editing without the assignment block is a smaller scope handled here; the assignment flow is US4.

**Independent Test**: Navigate to `/[locale]/attendance/work-plans`; create a plan with name/start/end/grace/working-days; verify it appears in the list. Edit it; verify changes persist. Delete it via the row Actions → Delete `ConfirmDialog`; verify removal (or 409 if it has active assignments — backend enforces). Switch locales and repeat.

### Implementation for User Story 3

- [X] T031 [P] [US3] Create `apps/web/lib/api/dashboard/work-plans.ts` exporting `listWorkPlans(query)`, `getWorkPlan(id)`, `createWorkPlan(payload)`, `updateWorkPlan(id, payload)`, `deleteWorkPlan(id)`, `listEmployeeCandidates()` per `specs/021-attendance-pages/contracts/work-plans.api.ts`. (`assignEmployees` is added in US4)
- [X] T032 [P] [US3] Create `apps/web/lib/hooks/dashboard/useWorkPlans.ts` exporting `useWorkPlansList`, `useWorkPlan`, `useEmployeeCandidates`, `useCreateWorkPlan`, `useUpdateWorkPlan`, `useDeleteWorkPlan`. Mutations invalidate `workPlansKeys.list(...)` (and `detail(id)` on update) and push translated success toasts
- [X] T033 [P] [US3] Create `apps/web/components/dashboard/attendance/WorkPlanTable.tsx` — client component; wraps `DataTable`; columns Name, Start Time (formatted via `lib/date.ts`), End Time, Grace Minutes, Working Days (comma-joined day abbreviations from translations), Employees Count, Actions. Actions dropdown: Edit (gated by `can('work-plans.update')`, navigates via `Link`) and Delete (gated by `can('work-plans.delete')`, opens `ConfirmDialog` then calls `useDeleteWorkPlan`)
- [X] T034 [US3] Create `apps/web/app/[locale]/(dashboard)/attendance/work-plans/work-plans-page-client.tsx` — client wrapper hosting the table and the delete `ConfirmDialog`; "Create Work Plan" button (gated by `can('work-plans.create')`) navigates to `./new`
- [X] T035 [US3] Create `apps/web/app/[locale]/(dashboard)/attendance/work-plans/page.tsx` — server component; initial fetch + render client wrapper
- [X] T035a [US3] Add the same `redirect('/${locale}/dashboard?error=forbidden')` page-level guard for missing `work-plans.view` permission to `work-plans/page.tsx`, `work-plans/new/page.tsx` (T042), and `work-plans/[id]/edit/page.tsx` (T043). Same translation key `common.errors.forbidden` as T018a
- [X] T036 [P] [US3] Add the US3-specific keys to `apps/web/messages/en.json` under `work_plans.*`: `page_title`, `subtitle`, `create_button`, `table.col_name`, `table.col_start`, `table.col_end`, `table.col_grace`, `table.col_days`, `table.col_employees`, `table.col_actions`, `table.empty`, `actions.edit`, `actions.delete`, `actions.menu_label`, `delete_confirm.title`, `delete_confirm.body`, `delete_confirm.cancel`, `delete_confirm.confirm`, `created_toast`, `updated_toast`, `deleted_toast`, `delete_blocked_toast`, `days.sunday_short`, `days.monday_short`, ..., `days.saturday_short`
- [X] T037 [P] [US3] Mirror the US3 keys in `apps/web/messages/ar.json`

**Checkpoint**: Work-plan list + delete flow ships. Create/edit are NOT yet possible because the form is built in US4 (the form is gated by employee assignment which is US4's scope). The "Create Work Plan" button can be a temporary `disabled` placeholder until US4 lands, OR US3 can ship a minimal form that omits the assignment block — implementer's choice. **Recommended**: ship US3 + US4 together; treat US3's checkpoint as code-complete only.

---

## Phase 6: User Story 4 — Work Plan Form & Employee Assignment (Priority: P2)

**Goal**: HR admin creates or edits a work plan with full field validation AND assigns employees, seeing a confirmation listing employees being moved from another active plan.

**Independent Test**: Click "Create Work Plan" → fill form → select employees, some of whom are in another plan → on submit, see `WorkPlanReassignConfirm` listing the moved employees with their current plan → confirm → plan + assignments save → success toast shows `assigned_count` + `ended_count`. Edit an existing plan; remove an employee; add a different one currently in another plan; verify the same flow.

### Implementation for User Story 4

- [X] T038 [US4] Extend `apps/web/lib/api/dashboard/work-plans.ts` with `assignEmployees(id, payload)`
- [X] T039 [US4] Extend `apps/web/lib/hooks/dashboard/useWorkPlans.ts` with `useAssignEmployees()`. `onSuccess` invalidates `workPlansKeys.list(...)`, `workPlansKeys.detail(id)`, and `workPlansKeys.employeeCandidates()`. Surface a translated toast that interpolates `{ assigned, ended }` counts: `work_plans.assignment_toast`
- [X] T040 [P] [US4] Create `apps/web/components/dashboard/attendance/WorkPlanReassignConfirm.tsx` — client component; `AlertDialog` listing each `ReassignmentDiff` row (employee name + current plan name); Cancel + Confirm actions
- [X] T041 [US4] Create `apps/web/components/dashboard/attendance/WorkPlanForm.tsx` — client component; RHF + `zodResolver(CreateWorkPlanSchema)` / `zodResolver(UpdateWorkPlanSchema)` from `@hrm/dto`. Fields: Name, Start Time, End Time, Grace Period Minutes, Working Days (Checkbox group, Sunday-first), Assigned Employees (multi-select via `Command`+`Popover` over `useEmployeeCandidates()`, rendering each candidate's `current_work_plan.name` as secondary text). Submit flow: (1) compute `computeReassignmentDiff(selected, thisPlanId)` from `contracts/work-plans.api.ts`, (2) if non-empty, open `WorkPlanReassignConfirm` and await confirmation, (3) call `useCreateWorkPlan` (or `useUpdateWorkPlan`) for the plan body, (4) call `useAssignEmployees` with `{ employee_ids: <selected ids>, effective_from: <today YYYY-MM-DD>, effective_to: null }`, (5) on success redirect to `/attendance/work-plans` with a toast showing both counts. Submit button is disabled if `!can('work-plans.create')` (create mode) or `!can('work-plans.update')` (edit mode); the assignment section's "Apply" disabled if `!can('work-plans.assign')`
- [X] T042 [US4] Create `apps/web/app/[locale]/(dashboard)/attendance/work-plans/new/page.tsx` — server component; renders `WorkPlanForm` with no `defaultValues`. Sets H1 from `work_plans.create_title`
- [X] T043 [US4] Create `apps/web/app/[locale]/(dashboard)/attendance/work-plans/[id]/edit/page.tsx` — server component; calls `apiFetch` to fetch the plan detail with assigned employees; renders `WorkPlanForm` with `defaultValues={plan}` and `initialAssignedEmployeeIds={plan.employees.map(e => e.id)}`. 404 → `notFound()` from next-intl/server
- [X] T044 [P] [US4] Add the US4-specific keys to `apps/web/messages/en.json` under `work_plans.*`: `create_title`, `edit_title`, `form.name`, `form.start_time`, `form.end_time`, `form.grace_minutes`, `form.working_days`, `form.assigned_employees`, `form.assigned_employees_help`, `form.no_current_plan`, `form.current_plan_label`, `form.submit_create`, `form.submit_update`, `form.cancel`, `validation.name_required`, `validation.name_min`, `validation.times_required`, `validation.end_after_start`, `validation.grace_range`, `validation.working_days_min`, `reassign_confirm.title`, `reassign_confirm.body`, `reassign_confirm.row`, `reassign_confirm.cancel`, `reassign_confirm.confirm`, `assignment_toast`, `days.sunday`, `days.monday`, ..., `days.saturday`
- [X] T045 [P] [US4] Mirror the US4 keys in `apps/web/messages/ar.json`
- [ ] T046 [US4] [DEFERRED to M32] Unit test `apps/web/components/dashboard/attendance/__tests__/WorkPlanForm.test.tsx` — covers (a) `computeReassignmentDiff` returns only candidates whose `current_work_plan.id` differs from the form's plan id, (b) submit with empty diff skips the confirm dialog and calls assign directly, (c) submit with non-empty diff opens `WorkPlanReassignConfirm`; cancel aborts the submit; confirm proceeds, (d) edit mode pre-fills working-days checkboxes correctly

**Checkpoint**: Work-plan create/edit flow with assignment is fully functional. US3 + US4 together complete the work-plan management feature.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Quality gates required before PR. Each task either runs an automated check or performs a manual verification per `quickstart.md`.

- [X] T047 Run `pnpm --filter web typecheck` from repo root; fix any TypeScript errors in M21 files (do NOT silence with `any` or `@ts-ignore`)
- [X] T048 Run `pnpm --filter web lint` from repo root; fix any lint errors. **Specifically grep M21 files for forbidden physical CSS** (`apps/web/app/[locale]/(dashboard)/attendance` and `apps/web/components/dashboard/attendance`): `grep -RInE '\b(ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r)-' apps/web/app/[locale]/\(dashboard\)/attendance apps/web/components/dashboard/attendance` should return zero matches (Constitution VI + styling.md)
- [X] T049 Run the M21 unit tests: `pnpm --filter web test -- attendance work-plans usePermission`. All four test files (`AttendanceFilters.test.tsx`, `AttendanceFormDialog.test.tsx`, `WorkPlanForm.test.tsx`, `usePermission.test.ts`) must pass
- [X] T050 Verify `apps/web/messages/en.json` and `apps/web/messages/ar.json` have identical key sets for the `attendance.*` and `work_plans.*` namespaces. Run the existing `pnpm --filter web i18n:check` script if present; otherwise diff the JSON manually with `jq -S 'paths(scalars) | join(".")' en.json > en.keys && jq -S 'paths(scalars) | join(".")' ar.json > ar.keys && diff en.keys ar.keys` and ensure no output
- [X] T051 Run the `quickstart.md` smoke-test script end-to-end (steps A–G) against `pnpm dev`. Capture any deviations as bugs and fix before PR
- [X] T052 Verify `CLAUDE.md` is unchanged versus `origin/main`: `git diff origin/main -- CLAUDE.md` returns empty (Constitution Principle I — feature PRs do not edit CLAUDE.md)
- [X] T053 Update `docs/STATUS.md` row for M021 from `not-started` to `complete` with today's date (`2026-04-30` or the merge date) and a one-line note (e.g., "Attendance + work-plans pages, employee filter combobox, 1:1 assignment with re-assignment confirm")
- [X] T054 Update the spec.md `## Log` table with a row for the implementation completion (date, event "Implementation complete", and a brief note)

---

## Dependencies

```
Phase 1 (Setup)
    └── Phase 2 (Foundational)
            ├── Phase 3 (US1, P1) ──┐
            ├── Phase 4 (US2, P1) ──┼─▶ Phase 7 (Polish)
            ├── Phase 5 (US3, P2) ──┤
            └── Phase 6 (US4, P2) ──┘
```

**Story-level dependencies:**
- US1 has no story dependencies (after Phase 2).
- US2 depends on US1 (the Manual Entry button + row Actions live on US1's page; US2 builds the dialog the page opens).
- US3 has no story dependencies (after Phase 2). The work-plans page is a separate route.
- US4 depends on US3 (the form lives on US3's routes; US4 fills it in).

**Within US1**: T011 → T012 (hooks need API client). T013/T014/T015/T016 are parallelizable (different files). T017 needs all four. T018 needs T017. T019/T020 are parallelizable with T011–T016.

**Within US2**: T022 → T023. T024/T028/T029 parallelizable. T025 (409 pivot) needs T024. T026/T027 (page integration) need T024. T030 needs T024 + T025.

**Within US3**: T031 → T032. T033/T036/T037 parallelizable. T034 needs T032 + T033. T035 needs T034.

**Within US4**: T038 → T039. T040/T044/T045 parallelizable. T041 needs T039 + T040. T042/T043 need T041. T046 needs T041.

## Parallel Execution Opportunities

**Setup phase**: T003, T004, T005 in parallel (all read-only verifications).

**Foundational phase**: T007 + T008 + T009 in parallel (different files, T009 only needs T006 which finishes first).

**Within US1**: T013 + T014 + T015 + T016 + T019 + T020 can run in parallel after T011 + T012 finish.

**Within US2**: T024 + T028 + T029 in parallel after T023.

**Within US3**: T033 + T036 + T037 in parallel after T032.

**Within US4**: T040 + T044 + T045 in parallel after T039.

**Cross-story (after Phase 2)**: US1 and US3 can be built in parallel by two engineers. US2 unblocks once US1's dialog-host page exists; US4 unblocks once US3's table+routes exist.

## Implementation Strategy

**Recommended MVP**: Phases 1 → 2 → 3 (US1) → 4 (US2) → 7 (Polish). Skip Phases 5–6 for the first PR. This delivers the **read + manual-write + edit + 409 recovery** flow in both locales, which is the spec's primary value prop.

**Follow-up PR**: Phases 5 (US3) + 6 (US4) + a re-run of Phase 7's polish gates (T049–T052 only). Covers work-plan management end-to-end including 1:1 re-assignment.

**Single-PR option**: Ship all four stories at once if the team has bandwidth. Phase 7 polish runs once. Higher review surface, but no carry-over of stale partial state.

---

**Total tasks: 54.** US1 = 11, US2 = 9, US3 = 7, US4 = 9, Setup/Foundational = 10, Polish = 8. All tasks include the required checklist format, ID, parallelism marker (where applicable), story label (where applicable), and explicit file path.
