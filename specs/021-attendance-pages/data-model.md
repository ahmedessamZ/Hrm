# Phase 1 — Data Model (frontend types)

M21 is a frontend module. There are **no Prisma models, no database migrations, no backend types** added by this plan. This document records the TypeScript shapes the React components and hooks will work with — sourced from `@hrm/types` (shared with the API) plus a handful of frontend-only auxiliary types.

---

## 1. Shared shapes (re-exported from `@hrm/types`)

Already published by M18/M06; no edits required.

### `AdminProfile`

```ts
type AdminProfile = {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
  permissions: string[]; // e.g. ['attendance.view', 'work-plans.update']
  // ...other fields owned by M02 / M18
};
```

Hydrated into `useAuthStore` from `GET /auth/me` by `(dashboard)/layout.tsx`. M21's `usePermission` hook reads `permissions` from the store.

### `AttendanceRecord`

```ts
type AttendanceStatus = 'present' | 'absent' | 'late' | 'on_leave';

type AttendanceRecord = {
  id: string;
  employee: {
    id: string;
    name: string;
    employee_id: string;       // human-readable code, e.g. "EMP-0001"
    avatar_url: string | null;
  };
  date: string;                // YYYY-MM-DD
  check_in: string | null;     // HH:mm:ss or null when absent
  check_out: string | null;    // HH:mm:ss or null
  working_hours: string | null;// "HH:MM" or null
  late_minutes: number;        // 0 when not late
  status: AttendanceStatus;
  is_late: boolean;
  is_manual: boolean;
  notes: string | null;
};
```

Returned by `GET /admin/attendance` (paginated) and `GET /admin/attendance/:id`.

### `AttendanceStats`

Today-only snapshot — exact wire shape from M06's `todayStats()`:

```ts
type AttendanceStats = {
  checked_in_today: number;
  total_active_employees: number;
  absent_today: number;
  late_today: number;
  average_hours_today: number;
};
```

Returned by `GET /admin/attendance/stats`. Verified against `apps/api/src/attendance/attendance.service.ts:271` during plan-time research.

### `WorkPlan`

```ts
type WeekDay = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

type WorkPlan = {
  id: string;
  name: string;
  start_time: string;          // "HH:mm"
  end_time: string;
  grace_period_minutes: number;
  permission_minutes: number;
  is_default: boolean;
  is_active: boolean;
  working_days: WeekDay[];
  employees_count: number;     // active assignments only (effective_from <= today < effective_to|null)
  employees?: WorkPlanEmployee[]; // present on detail endpoint, omitted on list
};

type WorkPlanEmployee = {
  id: string;
  name: string;
  employee_id: string;
  effective_from: string;
  effective_to: string | null;
};
```

Returned by `GET /admin/work-plans` (list) and `GET /admin/work-plans/:id` (detail).

### `EmployeeOption` (combobox candidate)

Returned by `GET /admin/employees?per_page=200`. M04's serializer must include `current_work_plan` for M21's UX (this is already present from M06's relation; if not exposed by the employee serializer, it's added in M21 via a focused, M21-scoped extension. **TODO confirmed during /speckit-tasks**.)

```ts
type EmployeeOption = {
  id: string;
  name: string;
  employee_id: string;
  current_work_plan: { id: string; name: string } | null;
};
```

### `Department`

```ts
type Department = { id: string; name: string };
```

Returned by `GET /admin/departments` (M05).

### `ApiResponse<T>` and `PaginatedResponse<T>`

Already defined in `@hrm/types`. Every hook unwraps the `data` field at the boundary.

---

## 2. Frontend-only auxiliary types

These live alongside the components that use them (or in `contracts/*.api.ts`).

### `AttendanceFilterState`

```ts
type AttendanceFilterState = {
  date_from: string;            // YYYY-MM-DD
  date_to: string;              // YYYY-MM-DD
  employee_id: string | null;   // from EmployeeFilterCombobox
  department_id: string | null;
  page: number;
  per_page: 10 | 20 | 50;
  sort_by: 'date' | 'created_at';
  sort_order: 'asc' | 'desc';
};
```

Round-trips through URL search params; the helper `parseAttendanceFiltersFromSearchParams(URLSearchParams)` clamps the date range to 366 days.

### `WorkPlanFormValues`

```ts
type WorkPlanFormValues = {
  name: string;
  start_time: string;          // HH:mm
  end_time: string;
  grace_period_minutes: number;
  working_days: WeekDay[];
  assigned_employee_ids: string[]; // sent only via the assign endpoint, not the create/update body
};
```

Resolved with `zodResolver(CreateWorkPlanSchema)` (or `UpdateWorkPlanSchema` in edit mode). The `assigned_employee_ids` field is post-processed: the form computes the diff vs. each employee's `current_work_plan.id`, opens `WorkPlanReassignConfirm` if needed, then POSTs to `/work-plans/:id/assign`.

### `AttendanceFormValues`

```ts
type AttendanceFormValues = {
  employee_id: string;
  date: string;                // YYYY-MM-DD
  check_in_time: string;       // HH:mm
  check_out_time: string | null;
  late_minutes?: number;       // optional; backend computes if omitted
  notes: string | null;
};
```

Resolved with `zodResolver(CreateAttendanceSchema)` in create mode and `zodResolver(UpdateAttendanceSchema)` in edit mode (where `employee_id` and `date` are absent from the schema and the inputs are disabled).

### Query-key factories

Centralized in each contracts file to avoid stringly-typed keys:

```ts
// contracts/attendance.api.ts
export const attendanceKeys = {
  all: ['attendance'] as const,
  list: (filters: AttendanceFilterState) => ['attendance', 'list', filters] as const,
  stats: () => ['attendance', 'stats'] as const,
  byEmployeeAndDate: (employee_id: string, date: string) =>
    ['attendance', 'lookup', employee_id, date] as const,
};

// contracts/work-plans.api.ts
export const workPlansKeys = {
  all: ['work-plans'] as const,
  list: (query: WorkPlanQueryDto) => ['work-plans', 'list', query] as const,
  detail: (id: string) => ['work-plans', 'detail', id] as const,
  employeeCandidates: () => ['work-plans', 'employee-candidates'] as const,
};
```

---

## 3. State transitions (UX-level, not data-level)

The data model has no enum state machine on the frontend — every state is sourced from the backend. M21's *UI states*:

### `AttendanceFormDialog`

```
closed
  │ (open create)              ┌────────────────────────┐
  ▼                             │                        │
create-mode ──submit──> [201]──▶ closed (toast + refetch)
   │                             │
   └─submit──> [409]──▶ pivot ──▶ edit-mode (prefilled)
                                  │
                                  └─submit──> [200] ──▶ closed (toast + refetch)
edit-mode (opened from row Actions) ─submit──> [200] ──▶ closed
```

### `WorkPlanForm`

```
ready
  │
  ▼
submit ──▶ compute reassignment diff
              │
              ├ diff empty ──▶ POST create/update + (optionally) POST assign ──▶ redirect
              │
              └ diff non-empty ──▶ open WorkPlanReassignConfirm
                                     │
                                     ├ cancel ──▶ ready
                                     │
                                     └ confirm ──▶ POST create/update + POST assign ──▶ redirect
```

Both flows surface non-409/non-validation errors via global toasts (`useUIStore.pushToast`).

---

## 4. What is **not** in this data model

Out-of-scope for Phase 1 / M21:

- Backend Prisma models — owned by M06 (complete).
- Migration files — none.
- Permission table seed — owned by M03 (complete).
- Translation file shapes — covered in `contracts/permissions.ts` only insofar as keys are referenced; the JSON tree is implementation, not contract.
- Audit log shapes (`AttendanceAudit`) — backend-only; not surfaced in M21 UI.
