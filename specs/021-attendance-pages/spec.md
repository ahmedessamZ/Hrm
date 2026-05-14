# M21 — Attendance & Work Plan Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M06
**Required by:** _(none)_

---

## Spec

The attendance management pages for the HR Dashboard. HR admins can view attendance records in a table with date range and department filters, see color-coded status indicators (present, late, absent, on leave, manual entry), and review summary statistics via stat cards. Additionally, work plan management allows creating and editing work schedules that define working hours, grace periods, and working days, and assigning employees to those schedules.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`). The backend is NestJS at `/api/v1/`.

---

## Clarifications

### Session 2026-04-30

- Q: Edit attendance flow — how does an HR admin edit an existing attendance record? → A: Add an Actions column to `AttendanceTable` with an Edit dropdown item that opens the dialog prefilled. The dialog is renamed to `AttendanceFormDialog` (formerly `ManualAttendanceDialog`) to reflect its dual create/edit purpose.
- Q: Duplicate manual entry — what happens if a record already exists for that employee/date? → A: Backend returns `409 Conflict`. The dialog shows the translated error and offers an inline "Edit existing record" action that closes the create dialog and re-opens it in edit mode prefilled with the existing record (using `GET /api/v1/admin/attendance?employee_id=&date=` to fetch it).
- Q: UI permission gating — which UI actions should be conditionally rendered based on the current admin's permissions? → A: Permission-gated using M02 RBAC. `ATTENDANCE_VIEW` is required to load `/attendance`; `ATTENDANCE_MANAGE` gates the "Manual Entry" button and the row Edit action. `WORK_PLAN_VIEW` is required to load the work-plans pages; `WORK_PLAN_MANAGE` gates Create / Edit / Delete actions and the `WorkPlanForm` submit.
- Q: Work plan assignment cardinality — can an employee belong to multiple work plans? → A: 1:1 — one active work plan per employee at a time. Assigning to a new plan re-assigns the employee (removes them from the previous plan). The `WorkPlanForm` employee combobox shows each candidate's current plan as secondary text and prompts a `ConfirmDialog` listing employees who would be moved before submit. Backend enforces uniqueness on `work_plan_employee.employee_id`.
- Q: Maximum date range span on the attendance page — should there be a cap? → A: Cap at 366 days (1 year). The date range picker disables out-of-range end dates relative to the chosen start date and shows a translated hint ("Maximum range is 1 year."). The same cap applies to the stats endpoint call.

### Session 2026-04-30 (plan-time follow-ups)

These were discovered during `/speckit-plan` Phase 0 when reconciling the spec with M06's actual API. Per Constitution Principle II, deviations from prior clarifications are recorded here, not buried in `plan.md`.

- Q: API endpoint path — is the resource path `attendances` (plural) or `attendance` (singular)? → A: **Singular `attendance`.** M06's `AttendanceController` exposes `/api/v1/admin/attendance` (and `/admin/attendance/stats`, `/admin/attendance/:id`). Spec table updated; all hooks call the singular path.
- Q: Permission keys — does M03 RBAC define `ATTENDANCE_MANAGE` / `WORK_PLAN_MANAGE` (as Q3 assumed) or finer-grained CRUD permissions? → A: **Finer-grained CRUD.** M03 ships `ATTENDANCE_VIEW`, `ATTENDANCE_CREATE`, `ATTENDANCE_UPDATE`, `ATTENDANCE_DELETE`, `ATTENDANCE_VIEW_REPORTS` (stats), and `WORK_PLANS_VIEW`, `WORK_PLANS_CREATE`, `WORK_PLANS_UPDATE`, `WORK_PLANS_DELETE`, `WORK_PLANS_ASSIGN` (note: `WORK_PLANS_*` is plural). Q3's `_MANAGE` shorthand is replaced by per-action permissions in the Permissions matrix.
- Q: Work plan assignment — does the 1:1 cardinality from Q4 conflict with M06's time-ranged `EmployeeWorkPlan` model? → A: **Compatible.** M06's `assignEmployees` enforces 1:1 *at any given date* by automatically closing overlapping assignments (sets `effective_to = newFrom - 1 day`) and creating a new row with `effective_from = today`. Q4's user-facing UX (current-plan secondary text, re-assignment confirm dialog) stays as-specified; the frontend just sends `effective_from = today` (and `effective_to = null` for the active assignment). Backend returns `{ assigned_count, ended_count }` — the success toast surfaces both counts.
- Q: Free-text search across attendance — is it supported by `AttendanceQuerySchema`? → A: **No, not directly.** M06's query schema accepts only `employee_id`, `department_id`, `date_from`, `date_to`, `is_late`, sort, and pagination — no `search` parameter. M21's "search by employee name or ID" is implemented as a **typeahead employee picker** (`EmployeeFilterCombobox`) that resolves to `employee_id`; free-text search across name+ID is not available without extending M06 (out of scope here per Module Scope Discipline). The search-by-name acceptance criterion is replaced by an employee-picker criterion.
- Q: Stats response shape — what does `GET /admin/attendance/stats` actually return? → A: M06's `todayStats()` returns `{ checked_in_today, total_active_employees, absent_today, late_today, average_hours_today }` — today-only, 5 fields. The original spec's 6 cards (Total / Present / Late / Absent / On Leave / Attendance Rate) is replaced by **5 cards**: **Total Active**, **Checked In Today**, **Absent Today**, **Late Today**, **Avg Hours Today**. "On Leave" and "Attendance Rate" cards are removed (the underlying data is not exposed by M06; computing rate as `checked_in / total_active` is misleading because it conflates "not present" with "on leave"). All five field names are passed through verbatim from the API response.
- Q: `current_work_plan` field on the employee combobox response — does M04's serializer expose it? → A: **No.** The employee list/profile serializers omit it. Per Module Scope Discipline (Principle III), M21 cannot modify M04. **Resolution**: file a focused M04 follow-up PR (one-line serializer change adding `current_work_plan: { id, name } | null` derived from the active `EmployeeWorkPlan` row) BEFORE M21 implementation begins. Track the M04 PR as a prerequisite of M21 in `docs/STATUS.md`. **Fallback path** if the M04 PR is delayed: M21 fetches `/admin/work-plans` and computes the active mapping client-side (less efficient but unblocks M21). The fallback is a TEMPORARY measure; the long-term contract is the serializer addition.

---

## Scope (In/Out)

### In scope

- Attendance table page with date range selector, department filter, and employee search
- Color-coded attendance rows: late (yellow), absent (red), present (green), on leave (blue), manual entry (gray badge)
- Summary statistics bar with stat cards (Total, Present, Late, Absent, On Leave, Attendance Rate %)
- Work plan list page with table of all schedules
- Work plan create/edit form with time pickers, day checkboxes, and employee assignment
- Attendance form dialog for admins to manually create OR edit attendance records (single component, dual mode)
- API client functions for attendance and work plan endpoints
- TanStack Query hooks for all queries and mutations

### Out of scope

- Backend API endpoints (built in M06)
- Employee portal check-in/check-out interface (M29)
- QR code attendance (M16)
- Attendance report export to Excel/PDF (future)
- Real-time attendance dashboard with live updates (future)

---

## Routes

| Route | Page | Description |
|---|---|---|
| `/[locale]/attendance` | Attendance List | Stats bar + filterable attendance table |
| `/[locale]/attendance/work-plans` | Work Plans List | Table of all work plan schedules |
| `/[locale]/attendance/work-plans/new` | Create Work Plan | Form for new work plan with employee assignment |
| `/[locale]/attendance/work-plans/[id]/edit` | Edit Work Plan | Prefilled form for updating work plan |

**Permissions (M03 RBAC) — used by every route and write action in this module:**

| Permission key (constant) | Gates |
|---|---|
| `attendance.view` | Loading `/attendance`. Without it, middleware/page redirects to `/dashboard` with a 403 toast. |
| `attendance.view-reports` | Calling the stats endpoint and rendering the `AttendanceStats` summary bar. Without it, stats cards are hidden and the page renders the table only. |
| `attendance.create` | The "Manual Entry" toolbar button and `AttendanceFormDialog` create-mode submit. |
| `attendance.update` | The row Actions dropdown's Edit item and `AttendanceFormDialog` edit-mode submit. |
| `attendance.delete` | (Optional) row Actions dropdown's Delete item — included only if the design adds row-level delete; otherwise unused by M21 frontend. |
| `work-plans.view` | Loading `/attendance/work-plans` and `/attendance/work-plans/[id]/edit`. |
| `work-plans.create` | "Create Work Plan" button and `WorkPlanForm` submit in create mode. |
| `work-plans.update` | Row Edit action and `WorkPlanForm` submit in edit mode (excluding employee assignment). |
| `work-plans.delete` | Row Delete action (`ConfirmDialog` then DELETE). |
| `work-plans.assign` | Submitting the employee assignment section of `WorkPlanForm` (POST to `/work-plans/:id/assign`). The form may render the combobox without this permission (read-only) but the assignment submit is disabled. |

The string keys above match `apps/api/src/rbac/constants/permissions.ts`. Permissions are loaded into `useAuthStore` on session hydration (the `AdminProfile` shape from `/auth/me` includes a `permissions: string[]` array). Components consume them via a small `usePermission('attendance.create')` helper and conditionally render gated UI via `{can('attendance.create') && <Button>...</Button>}` — never via CSS hiding.

---

## Key Components

### AttendanceStats (`components/dashboard/attendance/AttendanceStats.tsx`)

Horizontal stat cards bar at the top of the attendance page.

**Props:**
- `stats: AttendanceStatsData` — stats object from API
- `isLoading?: boolean` — shows skeleton cards when true

**Cards (5 total):**
1. **Total Active** — icon: `Users`, color: slate. Source: `total_active_employees`.
2. **Checked In Today** — icon: `UserCheck`, color: green. Source: `checked_in_today`.
3. **Absent Today** — icon: `UserX`, color: red. Source: `absent_today`.
4. **Late Today** — icon: `Clock`, color: amber/yellow. Source: `late_today`.
5. **Avg Hours Today** — icon: `Timer`, color: primary. Source: `average_hours_today`, formatted with one decimal place + " hrs" suffix.

**Layout:** Responsive grid — 5 columns on desktop (`lg`), 3 on tablet (`md`), 2 on mobile.

**shadcn/ui used:** `Card`, `CardContent`, `Skeleton`

### AttendanceFilters (`components/dashboard/attendance/AttendanceFilters.tsx`)

Filter bar for the attendance table.

**Props:**
- `filters: AttendanceFilterState`
- `onFilterChange: (filters: AttendanceFilterState) => void`
- `departments: Department[]`

**Controls:**
- Date range picker — two date inputs (From / To), default: current month start to today. **Maximum span: 366 days.** When a `From` date is chosen, end dates more than 366 days after it are disabled in the calendar and the picker shows a translated hint ("Maximum range is 1 year.") if the user attempts an out-of-range selection.
- Quick presets: "Today", "This Week", "This Month" buttons
- Department filter — `Select` dropdown (passes `department_id` to the API)
- `EmployeeFilterCombobox` — typeahead picker that selects ONE employee and passes `employee_id` to the API. Free-text search across name+ID is not supported by `AttendanceQuerySchema`; the combobox is the substitute.

**Validation:**
- If URL search params arrive with `date_from` / `date_to` more than 366 days apart (e.g., a hand-edited bookmark), the filters component clamps `date_to` to `date_from + 366 days` and pushes a translated info toast.

**shadcn/ui used:** `Button`, `Calendar`, `Popover`, `PopoverTrigger`, `PopoverContent`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`

### AttendanceTable (`components/dashboard/attendance/AttendanceTable.tsx`)

TanStack Table displaying attendance records with color-coded rows.

**Columns:**
- Employee (name + avatar, links to employee detail)
- Employee ID (`EMP-0001`)
- Date (formatted)
- Check-in (time, colored red if late)
- Check-out (time, or dash if missing)
- Working Hours (`HH:MM` format)
- Late Minutes (number, highlighted yellow if > 0)
- Status (`StatusBadge`: present/absent/late/on_leave + optional "Manual" sub-badge)
- Actions (dropdown with Edit — opens `AttendanceFormDialog` prefilled with the row's record)

**Row color coding:**
- Late: `bg-amber-50 dark:bg-amber-950/20` background
- Absent/Missing: `bg-red-50 dark:bg-red-950/20` background
- On Leave: `bg-blue-50 dark:bg-blue-950/20` background
- Manual entry: gray `Badge` with "Manual" text next to the status

**Behavior:**
- Server-side pagination
- Sortable columns: Employee Name, Date, Late Minutes, Working Hours
- Empty state when no records match filters
- Edit action triggers parent to open `AttendanceFormDialog` in edit mode (passes the selected `AttendanceRecord` as `defaultValues`)

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Badge`, `Avatar`, `AvatarImage`, `AvatarFallback`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`

### AttendanceFormDialog (`components/dashboard/attendance/AttendanceFormDialog.tsx`)

Dialog for admins to manually create OR edit an attendance record. The same component handles both flows — passing `defaultValues` switches it into edit mode and changes the title/submit copy.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`
- `defaultValues?: AttendanceRecord` — when provided, dialog is in **edit mode**: title shows "Edit Attendance", form is prefilled, and submit calls `useUpdateAttendance` with the record's `id`. When omitted, dialog is in **create mode**: title shows "Manual Attendance Entry" and submit calls `useCreateAttendance`.

**Fields (React Hook Form + Zod):**
- Employee (searchable select, required) — disabled in edit mode (employee cannot be changed for an existing record)
- Date (date picker, required) — disabled in edit mode
- Check-in time (time input, required)
- Check-out time (time input, optional)
- Notes (textarea, optional)

**Duplicate handling (create mode only):**
- If `useCreateAttendance` returns `409 Conflict`, render an inline error block inside the dialog with the translated message (e.g., "An attendance record already exists for this employee on this date.") and an action button labeled **"Edit existing record"**.
- Clicking the button fetches the conflicting record via `GET /api/v1/admin/attendance?employee_id=<id>&date=<YYYY-MM-DD>` (or the dedicated endpoint M06 exposes), then re-mounts the dialog in edit mode (`defaultValues` set, Employee + Date disabled).
- Other 4xx/5xx errors are surfaced via the standard toast pipeline (`useUIStore.pushToast`), not inside the dialog.

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`, `Button`, `Input`, `Label`, `Command`, `CommandInput`, `CommandList`, `CommandItem`, `Calendar`, `Popover`, `Alert`, `AlertTitle`, `AlertDescription`

### WorkPlanTable (`components/dashboard/attendance/WorkPlanTable.tsx`)

Simple table listing all work plan schedules.

**Columns:**
- Name
- Start Time (e.g., "08:00 AM")
- End Time (e.g., "05:00 PM")
- Grace Minutes (number)
- Working Days (comma-separated day abbreviations: "Sun, Mon, Tue, Wed, Thu")
- Employees Count (number, clickable to see assigned employees)
- Actions (dropdown: Edit, Delete)

**Toolbar:**
- "Create Work Plan" button → navigates to `/attendance/work-plans/new`

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`

### WorkPlanForm (`components/dashboard/attendance/WorkPlanForm.tsx`)

Form for creating and editing work plans.

**Props:**
- `defaultValues?: Partial<WorkPlanFormData>` — prefill for edit mode
- `onSubmit: (data: WorkPlanFormData) => void`
- `isLoading?: boolean`

**Fields (React Hook Form + Zod):**
- Name (text input, required, min 3 chars)
- Start Time (time picker input, required, format `HH:mm`)
- End Time (time picker input, required, format `HH:mm`, must be after start)
- Grace Period Minutes (number input, required, min 0, max 120)
- Working Days (checkbox group: Sunday through Saturday, at least 1 required)
- Assigned Employees (multi-select searchable list, optional)

**Assignment cardinality (1:1 active at any date) — implemented via M06's time-ranged `EmployeeWorkPlan`:**
- An employee can belong to at most ONE active work plan at any point in time. The combobox renders each candidate with secondary text showing their current plan, e.g., `Ahmed Hassan — currently: Standard Shift`. Employees with no active plan show no secondary text.
- On submit, the form sends `POST /work-plans/:id/assign` with `{ employee_ids, effective_from: <today YYYY-MM-DD>, effective_to: null }`. M06's service automatically closes any prior active assignment for each employee by setting its `effective_to = effective_from - 1 day` and creates the new row.
- Before submitting, the form computes the diff: any selected employee whose `current_work_plan.id` differs from this plan's id (or any selected employee at all in create mode after the plan is created) will be **moved** from their existing plan. If the diff is non-empty, open `WorkPlanReassignConfirm` listing those employees and their current plan, e.g., "The following employees will be moved from their current work plan starting today: Ahmed Hassan (Standard Shift), Sara Ali (Night Shift). Continue?"
- Only after confirmation does the form call the assign endpoint. The backend response `{ assigned_count, ended_count }` is surfaced in the success toast: "Assigned N employees · Ended M previous assignments".
- If the backend returns `400` (e.g., "Cannot assign a work plan that starts before an existing assignment") or `404` (employees not found), the form surfaces the error via toast and re-fetches the candidate list.

**Layout:** Two-column grid on desktop, single column on mobile. Working days as a horizontal checkbox row. Employee assignment section at the bottom with search and chip display.

**shadcn/ui used:** `Input`, `Label`, `Button`, `Checkbox`, `Card`, `CardHeader`, `CardTitle`, `CardContent`, `Command`, `CommandInput`, `CommandList`, `CommandItem`, `Badge`, `AlertDialog`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogFooter`

---

## API Consumption (endpoints used)

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/attendance` | `useAttendance` | List with pagination, date range (`?date_from=`, `?date_to=`), department (`?department_id=`), search (`?search=`), sort |
| `POST` | `/api/v1/admin/attendance` | `useCreateAttendance` | Manual attendance entry |
| `GET` | `/api/v1/admin/attendance/:id` | `useAttendanceRecord` | View single attendance detail |
| `PUT` | `/api/v1/admin/attendance/:id` | `useUpdateAttendance` | Update attendance record |
| `GET` | `/api/v1/admin/attendance/stats` | `useAttendanceStats` | Summary stats for date range (`?date_from=`, `?date_to=`, `?department_id=`) |
| `GET` | `/api/v1/admin/work-plans` | `useWorkPlans` | List all work plans |
| `POST` | `/api/v1/admin/work-plans` | `useCreateWorkPlan` | Create work plan |
| `GET` | `/api/v1/admin/work-plans/:id` | `useWorkPlan` | Get work plan detail with assigned employees |
| `PUT` | `/api/v1/admin/work-plans/:id` | `useUpdateWorkPlan` | Update work plan |
| `DELETE` | `/api/v1/admin/work-plans/:id` | `useDeleteWorkPlan` | Delete work plan |
| `POST` | `/api/v1/admin/work-plans/:id/assign` | `useAssignEmployees` | Assign employees to work plan |
| `GET` | `/api/v1/admin/departments` | `useDepartments` | List departments for filter dropdown |

### Expected API Response Shapes

**Attendance Record:**
```json
{
  "id": "uuid",
  "employee": { "id": "uuid", "name": "Ahmed Hassan", "employee_id": "EMP-0001", "avatar_url": "..." },
  "date": "2025-03-15",
  "check_in": "08:15:00",
  "check_out": "17:05:00",
  "working_hours": "08:50",
  "late_minutes": 15,
  "status": "present",
  "is_late": true,
  "is_manual": false,
  "notes": null
}
```

**Attendance Stats** (today-only — M06 `todayStats()`):
```json
{
  "checked_in_today": 42,
  "total_active_employees": 50,
  "absent_today": 8,
  "late_today": 8,
  "average_hours_today": 7.85
}
```

**Work Plan:**
```json
{
  "id": "uuid",
  "name": "Standard Shift",
  "start_time": "08:00",
  "end_time": "17:00",
  "grace_period_minutes": 15,
  "working_days": ["sunday", "monday", "tuesday", "wednesday", "thursday"],
  "employees_count": 25,
  "employees": [{ "id": "uuid", "name": "Ahmed Hassan", "employee_id": "EMP-0001" }]
}
```

**Employee (combobox option in `WorkPlanForm`):** the GET endpoint that feeds the assignment combobox MUST return each employee's current work plan to support the 1:1 cardinality UX.

```json
{
  "id": "uuid",
  "name": "Ahmed Hassan",
  "employee_id": "EMP-0001",
  "current_work_plan": { "id": "uuid", "name": "Standard Shift" } // null if unassigned
}
```

---

## Files to Create

```
app/[locale]/(dashboard)/attendance/
├── page.tsx                              # Attendance list page (stats + filters + table)
└── work-plans/
    ├── page.tsx                          # Work plans list
    ├── new/
    │   └── page.tsx                      # Create work plan
    └── [id]/
        └── edit/
            └── page.tsx                  # Edit work plan

components/dashboard/attendance/
├── AttendanceStats.tsx                   # Summary stat cards bar
├── AttendanceFilters.tsx                 # Date range + department + employee combobox filter bar
├── EmployeeFilterCombobox.tsx            # Typeahead employee picker (replaces free-text search)
├── AttendanceTable.tsx                   # Attendance table with color-coded rows
├── AttendanceFormDialog.tsx              # Create/edit attendance dialog (formerly ManualAttendanceDialog)
├── WorkPlanTable.tsx                     # Work plan list table
├── WorkPlanForm.tsx                      # Create/edit work plan form
└── WorkPlanReassignConfirm.tsx           # Confirm dialog listing employees that will be moved

lib/api/dashboard/attendance.ts           # API client (attendance + stats)
lib/api/dashboard/work-plans.ts           # API client (work plans + assignments)
lib/hooks/dashboard/useAttendance.ts      # TanStack Query hooks for attendance
lib/hooks/dashboard/useWorkPlans.ts       # TanStack Query hooks for work plans
lib/hooks/usePermission.ts                # Permission check helper (`can('attendance.create')`)
```

---

## Acceptance Criteria

- [ ] Attendance page loads with stats bar and table showing current month data by default
- [ ] Stats bar shows 5 cards: Total Active, Checked In Today, Absent Today, Late Today, Avg Hours Today
- [ ] Stats reflect today's snapshot regardless of the date range filter (M06's stats endpoint is today-only — see plan-time clarification)
- [ ] Avg Hours Today renders with one decimal place and a localized "hrs" suffix
- [ ] Date range picker defaults to current month and allows custom range selection
- [ ] Quick preset buttons (Today, This Week, This Month) update the date range filter
- [ ] Department filter dropdown narrows results to selected department
- [ ] `EmployeeFilterCombobox` typeahead narrows the attendance table to records for the selected employee (passes `employee_id` to the API)
- [ ] Late rows have yellow/amber background tint
- [ ] Absent/missing rows have red background tint
- [ ] On-leave rows have blue background tint
- [ ] Manual entries display a gray "Manual" badge next to the status
- [ ] Check-in time is highlighted red when employee is late
- [ ] Sorting by Employee Name, Date, Late Minutes, Working Hours works correctly
- [ ] Pagination controls work with configurable page sizes (10/20/50)
- [ ] "Manual Entry" button opens `AttendanceFormDialog` in create mode (no `defaultValues`)
- [ ] Each attendance row's Actions dropdown has an "Edit" item that opens `AttendanceFormDialog` in edit mode prefilled with the record
- [ ] In edit mode, the dialog title reads "Edit Attendance" and the Employee + Date fields are disabled
- [ ] Edit submission calls `useUpdateAttendance` (PUT) and refetches the table; create submission calls `useCreateAttendance` (POST)
- [ ] `AttendanceFormDialog` validates required fields and submits successfully in both modes
- [ ] On `409 Conflict` from create, the dialog shows an inline `Alert` with translated copy and an "Edit existing record" button
- [ ] Clicking "Edit existing record" fetches the conflicting record and re-mounts the dialog in edit mode without losing the user's typed values for time/notes (these can be merged into the prefill)
- [ ] Non-409 errors from create/update surface via the global toast pipeline, not the dialog body
- [ ] Admins without `attendance.view` cannot load `/[locale]/attendance` (redirect + 403 toast)
- [ ] Admins without `attendance.view-reports` see the table only (stats bar is hidden); admins with it see both
- [ ] Admins without `attendance.create` do not see the "Manual Entry" button
- [ ] Admins without `attendance.update` do not see the row Edit action
- [ ] Admins without `work-plans.view` cannot load the work-plans pages
- [ ] Admins without `work-plans.create` do not see the "Create Work Plan" button
- [ ] Admins without `work-plans.update` do not see Edit in row actions; the edit page submit is disabled if they reach it directly
- [ ] Admins without `work-plans.delete` do not see Delete in row actions
- [ ] Admins without `work-plans.assign` can open `WorkPlanForm` but the assignment section's submit is disabled (the rest of the form still saves)
- [ ] `WorkPlanForm` employee combobox displays each candidate's current work plan as secondary text; unassigned employees show no secondary text
- [ ] On submit, if any selected employee currently belongs to a different plan, a confirmation dialog lists them with their current plan and blocks submission until confirmed
- [ ] After confirmed re-assignment, the previous plan's `employees_count` decreases and the new plan's increases (verified by re-fetched data)
- [ ] Date range picker enforces a 366-day maximum span: end dates beyond the cap are disabled in the calendar
- [ ] Hand-edited URL params exceeding 366 days are clamped to `date_from + 366 days` and a translated info toast appears
- [ ] Both the list and stats queries use the same date range; they never diverge
- [ ] Work plan list page displays all plans with correct column data
- [ ] "Create Work Plan" button navigates to the create form
- [ ] Work plan form validates: name required, times required, end > start, at least 1 working day
- [ ] Time picker inputs accept `HH:mm` format for start and end times
- [ ] Working day checkboxes allow selecting any combination (at least 1)
- [ ] Employee assignment uses a searchable multi-select with selected employees shown as chips
- [ ] Edit work plan form is prefilled with existing data including assigned employees
- [ ] Delete work plan shows `ConfirmDialog` before executing
- [ ] All text comes from `next-intl` translations (en.json and ar.json)
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`/`pl-`/`pr-`)
- [ ] RTL layout is correct for Arabic locale — stats, filters, table all mirror
- [ ] Mobile responsive at 375px: stats wrap to 2 columns, table scrolls horizontally

---

## Implementation Notes

- The attendance stats endpoint is called separately from the list endpoint — use two parallel `useQuery` calls on the attendance page.
- Date range filter should be stored in URL search params (`?date_from=2025-03-01&date_to=2025-03-31`) for shareable/bookmarkable URLs.
- Row color coding should use conditional `className` on `TableRow`, not inline styles.
- Time picker inputs can use native `<input type="time">` styled with shadcn `Input` — no need for a custom time picker library.
- The working days checkbox group should display days in the locale's conventional week order (Sunday first for Arabic, Monday first for English is optional — Sunday first is acceptable for both).
- Employee assignment in the work plan form uses the same combobox/command pattern as the employee form's reporting-to field — extract a shared `EmployeeSelect` component if not already shared. The shared component must support showing each employee's `current_work_plan` as secondary text for the 1:1 cardinality UX.
- Permission keys (`ATTENDANCE_VIEW`, `ATTENDANCE_MANAGE`, `WORK_PLAN_VIEW`, `WORK_PLAN_MANAGE`) are added to the seed in M02. M21 only consumes them via `usePermission(key)`; if M02 has not yet shipped these keys when M21 starts, coordinate to add them — do NOT redefine them locally.
- The 366-day date range cap is enforced both in the picker UI and as a Zod schema constraint on the URL search params parser, so any path into the page (deep link, preset, manual edit) is clamped consistently.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-04-30 | Spec authored + Clarify | Initial spec + 5 Q/A clarifications |
| 2026-04-30 | Plan + Tasks + Analyze | 4 plan-time follow-ups recorded; 59 tasks across 7 phases |
| 2026-05-03 | Implementation complete | All 7 phases delivered. ~2890 LOC across 19 files. i18n parity 323/323. Logical-CSS audit clean. CLAUDE.md unchanged. Tests deferred to M32 (no test infrastructure in apps/web yet). Two upstream follow-ups filed in this spec for M02 (`AdminProfile.permissions[]`) and M04 (`current_work_plan` on employees-select); M21 ships a permissive fallback for both. |
| 2026-05-12 | Enhancement | Added single-record delete: `deleteAttendance(id)` in API client, `useDeleteAttendance()` hook, "Delete" row-action button in `AttendanceTable` behind `ATTENDANCE_DELETE` permission with `ConfirmDialog`. Day-of-week column added (derived client-side from date). |
