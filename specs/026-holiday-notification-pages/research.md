# Research — M26 Holiday & Notification Pages

**Phase:** 0 (Outline & Research) — output of `/speckit-plan 026`.

This document records every material decision and finding made between reading the ratified spec.md and starting Phase 1. Each finding is referenced from `plan.md` by its R-number.

---

## 1. Endpoint reconciliation

The M26 spec was clarified against an internal model of the shipped M08 + M13 APIs. Plan-time inspection of `apps/api/src/holiday/`, `apps/api/src/notification/`, `packages/dto/src/holiday/`, `packages/dto/src/notification/`, and `packages/types/src/{holiday,notification}.ts` found the shipped contracts mostly aligned with the ratified clarifications, with four drifts called out below (R1–R4).

### 1.1 Holiday endpoints

| Spec | Backend (verified) | Status |
|---|---|---|
| `GET /api/v1/admin/holidays` | `holiday.controller.ts:findAll` — query schema `AdminHolidayQuerySchema` (`year`, `department_id`, `is_recurring`, `search`, `include_inactive`, `page`, `per_page`) | ✅ aligned. Default sort `[date asc, id asc]` matches spec Q5. |
| `POST /api/v1/admin/holidays` | `CreateHolidaySchema` validates all 10 fields ratified in spec Q2 (`name`, `date`, `end_date`, `description`, `type`, `is_recurring`, `is_paid`, `departments[]`, `color`, `is_active`) | ✅ aligned. Two cross-field refinements: `end_date >= date` AND recurring → end_date in same year (R3). |
| `GET /api/v1/admin/holidays/:id` | `holiday.controller.ts:findOne` | ✅ aligned. |
| `PUT /api/v1/admin/holidays/:id` | `UpdateHolidaySchema` (all fields optional, same refinements) | ✅ aligned. |
| `DELETE /api/v1/admin/holidays/:id` | `holiday.controller.ts:remove` | ✅ aligned. |
| Type filter | **No `type` param in query schema** | ⚠ R4 — client-side filter |

### 1.2 Notification endpoints

| Spec | Backend (verified) | Status |
|---|---|---|
| `GET /api/v1/admin/notifications` | `notification.controller.ts:findAll` — `QueryNotificationSchema` (`search`, `type`, `target_type`, `sort_by`, `sort_order`, `page`, `limit`) | ⚠ R1 — `type` enum drifts; ⚠ R2 — `target_type` includes `position` |
| `POST /api/v1/admin/notifications/broadcast` | `CreateBroadcastSchema` (`title`, `body`, `type`, `target_type`, `target_ids[]`, `data?`, `send_push`) | ⚠ R1 — `type` enum; ⚠ R2 — `target_type=position` |
| `GET /api/v1/admin/notifications/:id` | `notification.controller.ts:findOne` | ✅ aligned. |
| `data` field | `Record<string, string>` for FCM payload | Out of scope for M26 broadcast UI — leave undefined. |

### 1.3 Supporting endpoints

| Use | Backend |
|---|---|
| `GET /admin/departments?per_page=100` | Already used by `useDepartments()` hook in `lib/hooks/dashboard/useEmployees.ts`. M26 reuses without change. |
| `GET /admin/employees?department_id=X&per_page=1` | Used by `getRecipientCountForDepartments` for live broadcast preview. Returns `meta.total`. Schema confirms employees have a single `department_id` so no double-counting across departments. |
| `GET /admin/employees?per_page=200` | Already used by `useEmployeesSelect()` for the typeahead employee picker. M26 reuses without change. |

---

## R1 — Notification `type` enum drift

**Decision:** Use the M13 backend enum. The spec text is stale.

**Finding.** spec.md (in scope, BroadcastForm spec, Translation Keys, and acceptance criteria) names the notification `type` enum as `general / announcement / request_update / system`. The shipped backend ships:

```ts
// packages/dto/src/notification/create-broadcast.schema.ts:7
type: z.enum(['announcement', 'reminder', 'alert', 'system']).default('announcement'),
```

```ts
// packages/types/src/notification.ts:5
type: 'announcement' | 'reminder' | 'alert' | 'system';
```

`general` and `request_update` do not exist in the backend. `reminder` and `alert` were not ratified in the spec.

**Resolution.** The implementation uses the M13 enum. The translation keys delivered in this PR will be:

```json
"notifications": {
  "type": {
    "announcement": "Announcement",
    "reminder": "Reminder",
    "alert": "Alert",
    "system": "System"
  }
}
```

(Arabic equivalents in `ar.json`.) The spec.md `notifications.type.*` block was written before the backend shipped its final enum. Per Constitution Principle II this is a corrective edit (no clarification ratified the stale enum), not a deviation from a ratified clarification. Reviewer must verify the `en.json` / `ar.json` keys match the M13 enum.

**Alternatives considered.**

- *(Rejected)* Add `general` + `request_update` to the M13 backend. Out of scope for a frontend module; would also require a Prisma migration on `NotificationType` (which doesn't exist as an enum — it's a `String` column with the Zod-enforced enum, so technically additive at the DB layer, but the M13 broadcast service has no semantics for those types).
- *(Rejected)* Keep the spec's enum and silently translate at the API boundary. Brittle (the round-trip through the list endpoint would echo back the M13 values, breaking type filters); also a Principle II violation (silent deviation).

---

## R2 — `target_type=position` exists in the M13 backend

**Decision:** Do **not** expose the position branch in M26. Track as a follow-up.

**Finding.**

```ts
// packages/dto/src/notification/create-broadcast.schema.ts:8
target_type: z.enum(['all', 'department', 'position', 'individual']),
```

```ts
// packages/types/src/notification.ts:6
target_type: 'all' | 'department' | 'position' | 'individual';
```

The M26 spec (and ratified clarification Q3) specifies three target types. Position-targeted broadcasts are a real M13 capability that no UI surfaces today.

**Resolution.** Three target types in the BroadcastForm radio group, matching the ratified clarification. The notification list's `target_type` filter dropdown also exposes only three options. If the database contains a legacy position-targeted broadcast (e.g., from API-direct calls during dogfooding), the card displays the `target_type` raw value and the expanded panel falls back to "(unknown target)" — defensive, but should never appear.

**Alternatives considered.**

- *(Rejected)* Add a 4th radio option for "Specific Position(s)". Adds another picker (`PositionMultiSelect`), another `useRecipientCountForPositions`, ~15 more translation keys. Out of scope per ratified spec Q3 — should be a separate clarification or follow-up spec.

---

## R3 — Recurring holidays cannot span across years

**Decision:** Surface as a Zod refinement error in the form. Add helper text.

**Finding.**

```ts
// packages/dto/src/holiday/create-holiday.schema.ts:31-41
.refine(
  (d) =>
    !d.is_recurring ||
    d.end_date == null ||
    d.end_date.slice(0, 4) === d.date.slice(0, 4),
  {
    message: 'Recurring holidays cannot span across years — end_date must have the same year as date',
    path: ['end_date'],
  },
);
```

The spec didn't surface this constraint. A recurring multi-day Eid (Dec 31 → Jan 2) is a plausible HR scenario that this refinement rejects.

**Resolution.** RHF's `zodResolver` runs the refinement client-side, so the form blocks submission and renders the error inline next to the `end_date` field (translation key `holidays.form.recurringCrossYearError`). To preempt the error, helper text "Recurring holidays must end in the same year" appears under the `is_recurring` switch only when both `is_recurring=true` and `end_date` is non-null.

**Alternatives considered.**

- *(Rejected)* Lift the constraint at the backend. Out of scope — operationally meaningful (recurring expansion math in M07 leave-day calculation hits this constraint too).

---

## R4 — Holiday `type` is not a backend filter param

**Decision:** Implement the Type filter **client-side** over the cached page results.

**Finding.**

```ts
// packages/dto/src/holiday/holiday-query.schema.ts
year, department_id, is_recurring, search, include_inactive, page, per_page
// — no `type`
```

The spec.md (after Q2) lists "Filter by: type (select: All / Public / Religious / National / Company)" in the toolbar, ratified by my own spec amendment (not by user clarification — Q2 ratified a *Type column*, not a *Type filter*).

**Resolution.** Two design choices:

1. *Display:* The Type filter dropdown in the toolbar drives a local `selectedType` state. The list query (`?per_page=100`) returns the year's holidays unfiltered by type; the rendered rows are filtered client-side.
2. *Why this works:* Typical company holidays per year are 10–25 entries, all within a single `per_page=100` request. Client-side type filter never hits a pagination boundary because the entire year fits in one page. Pagination controls remain backend-driven for years with > 100 holidays (rare; deployment-specific religious calendars may approach but rarely exceed).

If a deployment exceeds 100 holidays in a year (e.g., a multinational with religious + national + company holidays in many regions), the backend extension is single-line:

```ts
// holiday-query.schema.ts (future extension)
type: z.enum(['public', 'religious', 'national', 'company']).optional(),
```

Track as a follow-up if it ever happens.

**Alternatives considered.**

- *(Rejected)* Drop the Type filter from the toolbar. The Type column is ratified; a Type filter is a natural UX companion. Removing it would reduce M26's value.
- *(Rejected)* Add `type` to the backend now. M26 is a frontend-only module per spec; backend extension would expand scope and require a new M08 PR.

---

## R5 — V2 design-system styling: Tailwind + shadcn, no class porting

**Decision:** Same approach as M25.

**Finding.** The user attached the `HRM Platform Design System-handoff (1).zip` bundle, which contains V2 layout reference HTML/JSX files in `project/preview/dashboard-v2/` and `project/delivery/`. M25 (Medical Insurance) was the first module to adopt the V2 layout. The bundle's V1 vs V2 distinction is purely visual — both render with the same data and shadcn primitives.

`apps/web/.claude/rules/styling.md` explicitly forbids porting raw class names like `.toolbar-v2` / `.data-table-v2`:

> ❌ Global class overrides in `globals.css` targeting arbitrary components.
> ❌ `bg-[#ff00ff]` one-off colors — add a token to the design system.

`design-system.md` says:

> Components use `bg-primary`, `text-foreground`, `border-border` — never `bg-sky-500`, `text-slate-900`. That's the contract that lets us re-skin the entire app by editing one file.

**Resolution.** V2 visuals (toolbar layout, table cell density, card hover states, sticky filter chips) are realized via Tailwind utility compositions on existing shadcn primitives, using design tokens from `app/globals.css`. The bundle's HTML is read as a layout reference, not copied as CSS.

**Alternatives considered.**

- *(Rejected)* Port `.toolbar-v2` and `.data-table-v2` as raw CSS classes. Forbidden by `apps/web/.claude/rules/styling.md`.
- *(Rejected)* Install new shadcn primitives to match V2 visuals. Forbidden by `apps/web/.claude/rules/design-system.md` (existing primitives only).

---

## R6 — Multi-select pickers: extraction decision

**Decision:** Extract `DepartmentMultiSelect` to `components/shared/`. Keep `EmployeeMultiSelect` inside `components/dashboard/notifications/`.

**Finding.** The design-system rule of three (per `apps/web/.claude/rules/design-system.md`):

> If a pattern appears 3+ times across features, extract it. Two is coincidence; three is a pattern.

**For `DepartmentMultiSelect`:**
- HolidayForm uses it (chip combobox over departments)
- BroadcastForm uses it (when target_type = "department")
- Both live in different feature folders (`dashboard/holidays/` and `dashboard/notifications/`)

Two callers in two feature folders is borderline. Cross-feature import (e.g., `BroadcastForm` importing from `dashboard/holidays/`) is an anti-pattern — feature folders should not depend on each other. Placing it in `components/shared/` is the cleaner option, even before rule-of-three is met. The component is also generic enough that a third caller (e.g., assets-by-department, leave-by-department) is plausible.

**For `EmployeeMultiSelect`:**
- Only one caller (BroadcastForm individual mode)
- Living next to its caller in `dashboard/notifications/` is simpler
- If a second caller appears (e.g., M27 portal requests assignee picker), extract then

**Resolution.** `DepartmentMultiSelect` lives at `apps/web/components/shared/DepartmentMultiSelect.tsx`. `EmployeeMultiSelect` lives at `apps/web/components/dashboard/notifications/EmployeeMultiSelect.tsx`.

Both follow the chip-combobox pattern from M21's `EmployeeFilterCombobox` and M25's extracted `EmployeeSelect`: `Popover` + `Command` + `CommandInput` + `CommandList` + chip rendering of selected items in the trigger button.

**Alternatives considered.**

- *(Rejected — too eager)* Extract `EmployeeMultiSelect` to shared. Only one caller; speculative reuse violates the rule of three.
- *(Rejected — too cautious)* Keep `DepartmentMultiSelect` in `dashboard/holidays/` and import from `dashboard/notifications/`. Cross-feature dep; ugly file path.

---

## R7 — Permission gating

**Decision:** Extend `apps/web/lib/permissions.ts` with M26 keys.

**Finding.** `lib/permissions.ts` today contains only M24 keys (`ASSETS_*`, `DOCUMENTS_*`). The file is a frontend-only mirror of `apps/api/src/rbac/constants/permissions.ts`. M08 + M13 already declare:

```ts
HOLIDAYS_VIEW: 'holidays.view',
HOLIDAYS_CREATE: 'holidays.create',
HOLIDAYS_UPDATE: 'holidays.update',
HOLIDAYS_DELETE: 'holidays.delete',

NOTIFICATIONS_VIEW: 'notifications.view',
NOTIFICATIONS_SEND: 'notifications.send',
NOTIFICATIONS_MANAGE: 'notifications.manage',
```

**Resolution.** Append all seven keys to the frontend `PERMISSIONS` constant. Cross-Module Edit #1.

```ts
// apps/web/lib/permissions.ts (after extension)
export const PERMISSIONS = {
  // ... existing M24 keys ...
  HOLIDAYS_VIEW: 'holidays.view',
  HOLIDAYS_CREATE: 'holidays.create',
  HOLIDAYS_UPDATE: 'holidays.update',
  HOLIDAYS_DELETE: 'holidays.delete',
  NOTIFICATIONS_VIEW: 'notifications.view',
  NOTIFICATIONS_SEND: 'notifications.send',
  NOTIFICATIONS_MANAGE: 'notifications.manage',
} as const;
```

Usage sites:
- Sidebar entry visibility for `holidays` link → `usePermission().can(PERMISSIONS.HOLIDAYS_VIEW)`
- Sidebar entry visibility for `notifications` link → `usePermission().can(PERMISSIONS.NOTIFICATIONS_VIEW)`
- "Add Holiday" button → `HOLIDAYS_CREATE`
- Edit / Delete actions → `HOLIDAYS_UPDATE` / `HOLIDAYS_DELETE`
- "Send Notification" button → `NOTIFICATIONS_SEND`

**Alternatives considered.**

- *(Rejected)* Skip frontend RBAC and rely on server-side enforcement. The button gating is UX (greyed-out / hidden), not security; the backend remains the source of truth, but unprivileged users should not see actions they can't perform.

---

## R8 — Sidebar nav placement

**Decision:** Add to the `operations` group, after `documents`.

**Finding.** `nav-links.ts` exports `NAV_GROUPS` with three groups: `workspace` (Overview/Employees/Attendance/Requests), `operations` (Recruitment/Assets/Documents/Medical Insurance), `system` (Settings).

Holidays + Notifications are operational, not workspace, not system. The `operations` group is the right home.

**Resolution.**

```ts
// apps/web/components/dashboard/layout/nav-links.ts (after extension)
{
  groupKey: 'operations',
  links: [
    { key: 'recruitment',        href: '/recruitment',        icon: Briefcase },
    { key: 'assets',             href: '/assets',             icon: Package },
    { key: 'documents',          href: '/documents',          icon: FolderOpen },
    { key: 'medical_insurance',  href: '/medical-insurance',  icon: HeartPulse },
    { key: 'holidays',           href: '/holidays',           icon: CalendarDays },  // NEW (M26)
    { key: 'notifications',      href: '/notifications',      icon: Bell },          // NEW (M26)
  ],
},
```

`CalendarDays` and `Bell` are both standard Lucide icons. Cross-Module Edit #2.

The `nav.holidays` and `nav.notifications` translation keys must exist in `en.json` + `ar.json` (the existing nav-rendering component reads `nav.<key>`). Adding them is part of M26's i18n delta.

**Alternatives considered.**

- *(Rejected)* Create a new `communication` group for Notifications. Premature — one entry doesn't justify a group. If M27 adds Announcements + Polls, revisit.

---

## R9 — Mobile breakpoint for Holiday table → card swap

**Decision:** `< md` (768 px), matching M25's pattern.

**Finding.** M25's `MedicalRecordTable` and `MedicalRecordMobileCard` swap at `< md` via `hidden md:block` / `md:hidden`. Holidays follow the same pattern. The Notifications page is already card-based at all breakpoints, so no swap.

**Resolution.** `HolidayTable` wraps in `<div className="hidden md:block">`. `HolidayMobileCard` wraps in `<div className="md:hidden">`. Both render the same data via the same hooks; component variance is layout only.

---

## R10 — Recipient-preview multi-dept aggregation

**Decision:** N parallel `/admin/employees?department_id=X&per_page=1` calls; sum `meta.total`.

**Finding.** When the broadcaster selects N departments, the live preview should show "Will reach ~K employees across N departments". Two options for K:

1. *Backend extension:* `GET /admin/employees?department_ids=A,B,C&per_page=1` returns aggregate `meta.total`. Single call, but requires M03 schema/controller changes (out of scope for a frontend module).
2. *Parallel fan-out:* N parallel calls, each `?department_id=X&per_page=1`. Sum `meta.total` across responses. No backend changes.

**Resolution.** Parallel fan-out via TanStack Query's parallel-query pattern. Wrapped in `useRecipientCountForDepartments(deptIds: string[])` which returns `{ data: number; isLoading: boolean }`. Cached by sorted-deptIds key so the same selection set in different orders shares cache.

```ts
// Sketch
function useRecipientCountForDepartments(deptIds: string[]) {
  const sortedIds = [...deptIds].sort();
  const queries = useQueries({
    queries: sortedIds.map((id) => ({
      queryKey: ['employees', 'count-by-dept', id],
      queryFn: () =>
        apiFetch<PaginatedResponse<unknown>>(
          `/admin/employees?department_id=${id}&per_page=1`
        ).then((r) => r.meta.total),
      staleTime: 5 * 60 * 1000,
    })),
  });
  const data = queries.every((q) => q.isSuccess)
    ? queries.reduce((sum, q) => sum + (q.data ?? 0), 0)
    : undefined;
  const isLoading = queries.some((q) => q.isLoading);
  return { data, isLoading };
}
```

**No double-counting.** Employees have a single `department_id` per the M03 schema (`packages/dto/src/employee/create-employee.schema.ts:department_id: z.string().uuid()`). Sums are accurate.

**Alternatives considered.**

- *(Rejected — backend extension)* Adds scope; a deployment-tier latency concern doesn't yet exist (≤ 20 departments per company is typical).
- *(Rejected — single denormalized call)* Caching `total` per department in a separate endpoint adds maintenance burden for a one-feature optimization.

---

## R11 — Holiday default sort

**Decision:** Honor backend default. No `sort` param sent.

**Finding.** `holiday.service.ts:294-297`:

```ts
this.prisma.holiday.findMany({
  where,
  orderBy: [{ date: 'asc' }, { id: 'asc' }],
  ...
});
```

Spec Q5 ratified "Date ascending, no user-facing sort selector. Matches the shipped M08 backend." Frontend sends no `sort` param.

**Resolution.** `listHolidays` does not include `sort` in its query string. Toolbar has no sort UI. Acceptance criterion: "Holidays render in ascending date order (Jan → Dec within the selected year), matching the M08 backend default — no client-side re-sort, no sort UI."

---

**Phase 0 complete.** Output: 11 research items resolved (4 with concrete drift findings, 7 with design decisions). All inform Phase 1 contracts and the implementation file inventory.
