# M034 — Departments & Positions Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M05
**Required by:** _(none — but unblocks the dropdowns currently used by M020 employee form)_

---

## User Story

**Title:** HR admins can manage the company's organizational structure (departments and positions) directly from the dashboard.

**Description:**

> **As an** HR admin
> **I want to** create, edit, deactivate, and delete the departments and positions that make up our company's org structure
> **so that** the employee form's department/position dropdowns stay accurate, new business units can be onboarded without a developer, and I can audit which departments still have employees attached.

**Why this exists (gap analysis):** The M005 backend API has been complete since 2026-04-19, but the original 33 specs jumped from M020 (Employee Pages) straight to M021 (Attendance Pages). There is currently **no UI** to manage departments or positions — HR admins are blocked from any org-structure change without a developer running raw SQL or hitting the API directly. The employee form (M020) consumes departments and positions as dropdowns, but nothing populates them.

**Primary user:** HR Manager / HR Admin (role: `hr_manager`, permissions: `DEPARTMENTS_VIEW/CREATE/UPDATE/DELETE`, `POSITIONS_VIEW/CREATE/UPDATE/DELETE`).

**Success looks like:**
- An HR admin lands on `/departments`, sees every department with its parent, headcount, and position count, and can add a new one in under 30 seconds via a modal.
- They can navigate to `/positions`, see positions grouped by department, and add/edit/deactivate without leaving the page.
- They cannot accidentally delete a department that still has employees, child departments, or positions attached — the row's Delete action is disabled with a tooltip explaining what's blocking it.
- All UI text renders in Arabic when the locale is `ar`, with logical CSS so the layout mirrors correctly.

---

## Spec

The departments and positions management pages for the HR Dashboard. HR admins can list, search, filter, create, edit, and (when safe) delete departments and positions. Both entities use **flat tables** for the list (with parent / department columns rather than tree expansion) and **modal dialogs** for create and edit — no dedicated detail pages. Positions live on their own `/positions` page with a department-grouped layout. All data comes from the NestJS admin API endpoints built in M005.

**Platform context:** PaaS (no multi-tenancy, no tenant_id, no feature flags). Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`). The backend is NestJS at `/api/v1/`. Bilingual from day one — `en` and `ar`, RTL-clean.

---

## Scope (In/Out)

### In scope

- **Departments page** at `/[locale]/departments`:
  - Flat table with columns: Name, Parent, Employees, Positions, Status, Actions.
  - Server-side search (by name), parent filter, active/inactive filter, sort, pagination.
  - "Add Department" primary button → opens `DepartmentFormDialog` in create mode.
  - Row actions: Edit (opens dialog in edit mode), Activate/Deactivate (toggles `is_active`), Delete (conditionally disabled — see below).
- **Positions page** at `/[locale]/positions`:
  - Department-grouped layout: each department renders as a collapsible group with its positions listed under it.
  - Filters: Department (single select), Status (active/inactive/all), Search (by name).
  - "Add Position" primary button → opens `PositionFormDialog` in create mode.
  - Row actions on each position: Edit, Activate/Deactivate, Delete.
- **DepartmentFormDialog** — modal with fields: Name, Parent (searchable select, prevents self/descendant cycles per M005 backend rule), Description, Active toggle.
- **PositionFormDialog** — modal with fields: Name, Department (required, searchable select), Description, Active toggle.
- **Delete protection (pre-check + disabled):** Dept Delete is disabled when `employees_count`, `positions_count`, or `children_count` is > 0; tooltip lists the blockers. `children_count` is derived client-side from `children.length` on the response — the frontend always sends `?include_children=true` on Department list / detail queries so the children array is present (see contracts/departments.md). Position Delete uses the same pattern with `employees_count`. Backend 409 still surfaces as a toast if state changed between fetch and submit.
- **Sidebar navigation:** Add a new **"Organization"** group to the dashboard sidebar containing two new entries: Departments and Positions. The existing "Employees" link stays where it is (in the "Workspace" group) — moving it would be a sidebar IA cleanup that belongs in a separate PR (Constitution Principle III, Module Scope Discipline).
- **API client functions** in `lib/api/dashboard/departments.ts` and `lib/api/dashboard/positions.ts`.
- **TanStack Query hooks** in `lib/hooks/dashboard/useDepartments.ts` and `lib/hooks/dashboard/usePositions.ts`.
- **Translations** — both `en.json` and `ar.json` updated under new namespaces `departments` and `positions` (frontend `messages/`), with the same key set on both. CI rejects parity drift.

### Out of scope

- Backend API endpoints (M005, complete).
- True org-chart visualization (tree view, drag-to-reparent, SVG node graph) — explicitly deferred to a future module.
- Bulk import of departments/positions — not in M005 API surface.
- Department/position-scoped RBAC editor (i.e. editing which roles can see which departments) — out of scope.
- Position-level salary bands or pay-grade fields — not in the current Prisma schema.
- Soft-deleted record restoration UI — backend supports `deletedAt`, but no admin "Trash" view in this module (matches M020 pattern).
- Employee portal does not see this module at all.

---

## Routes

| Route | Page | Description |
|---|---|---|
| `/[locale]/departments` | Department List | Flat table with search, filter, sort, pagination, modal CRUD |
| `/[locale]/positions` | Position List | Department-grouped list with filters, modal CRUD |

No `/new`, `/[id]`, or `/[id]/edit` sub-routes — all create/edit happens in modal dialogs above the list.

---

## Key Components

### DepartmentTable (`components/dashboard/departments/DepartmentTable.tsx`)

TanStack Table displaying departments with server-side operations.

**Columns:**
- Name (primary text, clickable → opens edit dialog)
- Parent (department name link or `—` for root)
- Employees count (numeric badge)
- Positions count (numeric badge)
- Status (`StatusBadge`: active/inactive)
- Actions (dropdown: Edit, Activate/Deactivate, Delete)

**Toolbar:**
- `SearchInput` — debounced 300ms, searches name (passed as `?search=`).
- Parent filter — `Select` dropdown: "All / Root only / <each department>". Sends `?parent_id=null` for root, `?parent_id=<uuid>` otherwise.
- Status filter — `Select`: "Active / Inactive / All". Sends `?is_active=true|false|all`.
- "Add Department" button (primary) → opens `DepartmentFormDialog` in create mode.

**Behavior:**
- Server-side pagination via `?page` and `?per_page` (10/20/50 — default 15 per backend).
- Sortable columns: Name, Created At.
- Row click → opens edit dialog (does NOT navigate — there is no detail page).
- Empty state: `EmptyState` component with "No departments found" + "Add your first department" CTA.
- Delete row action is **disabled** when `employees_count + positions_count + children_count > 0`, where `children_count = row.children?.length ?? 0` (computed by the API client; the underlying list call sends `?include_children=true`). Disabled state renders a tooltip listing the blockers (interpolated from translation keys, e.g. "Cannot delete — has 5 employees, 2 positions, 1 child department").

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `Tooltip`, `TooltipProvider`, `TooltipTrigger`, `TooltipContent`, `Badge`.

### DepartmentFormDialog (`components/dashboard/departments/DepartmentFormDialog.tsx`)

Modal dialog used for both create and edit flows.

**Props:**
- `mode: 'create' | 'edit'`
- `department?: Department` — required when `mode === 'edit'`
- `open: boolean`
- `onOpenChange: (open: boolean) => void`

**Fields:**
1. **Name** * — `Input`, required, min 1 / max 255 chars (Zod `CreateDepartmentSchema`).
2. **Parent** — searchable `Combobox` (Command + Popover). Options come from `useDepartments({ per_page: 100, is_active: 'all' })`. In edit mode, the current department and all its descendants are excluded from the options (client-side filter — backend also enforces).
3. **Description** — `Textarea`, optional, max 500 chars.
4. **Active** — `Switch`, defaults to `true` on create.

**Zod Schema:** import `CreateDepartmentSchema` (or `UpdateDepartmentSchema`) directly from `@hrm/dto` — do NOT redefine.

**Validation behavior:**
- `mode: 'onBlur'` for inline field errors.
- On submit: call `useCreateDepartment` or `useUpdateDepartment` mutation. On 409 (name conflict, parent cycle): map server `errors.name` / `errors.parent_id` back to RHF field errors.

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `Input`, `Textarea`, `Switch`, `Label`, `Button`, `Command`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`, `Popover`, `PopoverTrigger`, `PopoverContent`.

### PositionList (`components/dashboard/positions/PositionList.tsx`)

Department-grouped list view (not a flat table — see clarification below).

**Layout:**
- One collapsible group per department (sorted by department name asc), each rendering as a `Collapsible`/`Accordion` item with:
  - Group header: department name + count badge (`Engineering (3)`).
  - Group body: list of positions in that department, each row showing: position name, status badge, employee count (when M005 returns it — TBD), action menu.
- "Uncategorized" group at the bottom only if backend ever returns positions with no department (defensive — current schema requires `department_id`).

**Toolbar:**
- `SearchInput` — debounced 300ms (passed as `?search=`).
- Department filter — `Select` (All / each department). Sends `?department_id=`. When set, only that group renders.
- Status filter — `Select` (Active / Inactive / All).
- "Add Position" button (primary) → opens `PositionFormDialog` in create mode.

**Behavior:**
- Single API call: `GET /api/v1/admin/positions?per_page=100&is_active=all` (positions are typically <1000 per company; pagination is in the API but the UI groups client-side).
- If the company has >100 positions, surface a "Load more" button (per_page max is 100 per backend).
- Empty state per group: hide group entirely. Empty state for whole list: `EmptyState` with "No positions found".
- Delete row action: same pre-check pattern as departments (disabled with tooltip if `employees_count > 0`).

**shadcn/ui used:** `Accordion`, `AccordionItem`, `AccordionTrigger`, `AccordionContent`, `Button`, `Select`, `Badge`, `DropdownMenu`, `Tooltip`.

### PositionFormDialog (`components/dashboard/positions/PositionFormDialog.tsx`)

Modal dialog for create/edit.

**Props:** mirror `DepartmentFormDialog` — `mode`, `position?`, `open`, `onOpenChange`.

**Fields:**
1. **Name** * — `Input`, required.
2. **Department** * — searchable `Combobox`, required. Options from `useDepartments({ per_page: 100, is_active: 'all' })`.
3. **Description** — `Textarea`, optional.
4. **Active** — `Switch`, defaults to `true` on create.

**Zod Schema:** `CreatePositionSchema` / `UpdatePositionSchema` from `@hrm/dto`.

**shadcn/ui used:** same as `DepartmentFormDialog`.

### DeleteConfirmDialog (reuses existing `components/shared/ConfirmDialog.tsx`)

Reused from M020 — destructive variant, "Are you sure you want to delete <name>?" + Cancel / Delete buttons. Triggered only when the row is **not** blocked (counts == 0). On 409 from server (rare race), close dialog and show error toast with messageKey from server.

---

## API Consumption (endpoints used)

All endpoints already exist (M005, complete).

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/departments` | `useDepartments` | List with `?search=`, `?parent_id=`, `?is_active=`, `?include_children=`, `?sort_by=`, `?sort_order=`, `?page=`, `?per_page=` |
| `GET` | `/api/v1/admin/departments/:id` | `useDepartment` | Get full detail (used to prefill edit dialog) |
| `POST` | `/api/v1/admin/departments` | `useCreateDepartment` | Create |
| `PUT` | `/api/v1/admin/departments/:id` | `useUpdateDepartment` | Update (also used for activate/deactivate via `is_active` toggle) |
| `DELETE` | `/api/v1/admin/departments/:id` | `useDeleteDepartment` | Soft delete (returns 409 if references exist) |
| `GET` | `/api/v1/admin/departments/:id/positions` | (rarely used — covered by global `?department_id`) | Department-scoped position list |
| `GET` | `/api/v1/admin/positions` | `usePositions` | List with `?search=`, `?department_id=`, `?is_active=`, `?sort_by=`, `?sort_order=`, `?page=`, `?per_page=` |
| `GET` | `/api/v1/admin/positions/:id` | `usePosition` | Get detail |
| `POST` | `/api/v1/admin/positions` | `useCreatePosition` | Create |
| `PUT` | `/api/v1/admin/positions/:id` | `useUpdatePosition` | Update |
| `DELETE` | `/api/v1/admin/positions/:id` | `useDeletePosition` | Soft delete |

### Expected API Response Shape (Department list item)

Per M005 serializer (`apps/api/src/department/serializers/department-list.serializer.ts`):

```json
{
  "id": "uuid",
  "name": "Engineering",
  "description": "All software engineering teams",
  "parent": { "id": "uuid", "name": "Technology" } || null,
  "employees_count": 12,
  "positions_count": 3,
  "is_active": true,
  "created_at": "2026-04-19T10:00:00Z",
  "updated_at": "2026-04-30T14:00:00Z"
}
```

When `?include_children=true` is sent, each item also has:

```json
"children": [
  { "id": "uuid", "name": "Backend", "employees_count": 5, "positions_count": 2 }
]
```

### Expected API Response Shape (Position)

To be confirmed against `apps/api/src/position/serializers/` — see Open Questions. Expected:

```json
{
  "id": "uuid",
  "name": "Senior Developer",
  "description": "...",
  "department": { "id": "uuid", "name": "Engineering" },
  "employees_count": 3,
  "is_active": true,
  "created_at": "...",
  "updated_at": "..."
}
```

### Error Mapping

| Status | Cause | UI handling |
|---|---|---|
| 409 (delete) | `errors: { employees_count, positions_count, children_count }` | Close confirm dialog, show toast with translated message. Re-fetch list (counts may be stale). |
| 409 (create/update name) | `errors: { name: [...] }` | Map to RHF field error on `name`. |
| 409 (create/update parent_id) | `errors: { parent_id: [...] }` | Map to RHF field error on `parent_id`. |
| 422 | Zod validation (shouldn't happen if FE schema matches) | Generic toast; log to console. |
| 401 / 403 | Auth / RBAC | Global handler — redirect or "no permission" fallback. |

---

## Hooks (`lib/hooks/dashboard/useDepartments.ts`)

```ts
export function useDepartments(filters: DepartmentFilters) {
  return useQuery({
    queryKey: ['departments', filters],
    queryFn: () => departmentsApi.list(filters),
  })
}

export function useDepartment(id: string) {
  return useQuery({
    queryKey: ['departments', id],
    queryFn: () => departmentsApi.get(id),
    enabled: !!id,
  })
}

export function useCreateDepartment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: departmentsApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['departments'] }),
  })
}

export function useUpdateDepartment(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateDepartmentPayload) => departmentsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] })
      queryClient.invalidateQueries({ queryKey: ['departments', id] })
    },
  })
}

export function useDeleteDepartment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: departmentsApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['departments'] }),
  })
}
```

`usePositions.ts` mirrors this exactly — `usePositions`, `usePosition`, `useCreatePosition`, `useUpdatePosition`, `useDeletePosition`.

---

## i18n (Constitution Principle VI — NON-NEGOTIABLE)

Every user-facing string lives in `apps/web/messages/{en,ar}.json` under new namespaces `departments` and `positions`.

**Required keys (illustrative — final list locked in plan.md):**

```jsonc
{
  "departments": {
    "title": "Departments",
    "subtitle": "Manage your company's organizational structure",
    "add": "Add Department",
    "edit": "Edit Department",
    "delete": "Delete Department",
    "name": "Name",
    "parent": "Parent Department",
    "no_parent": "— None (root)",
    "description": "Description",
    "active": "Active",
    "inactive": "Inactive",
    "employees_count": "{count, plural, =0 {No employees} =1 {1 employee} other {# employees}}",
    "positions_count": "{count, plural, =0 {No positions} =1 {1 position} other {# positions}}",
    "children_count": "{count, plural, =0 {No sub-departments} =1 {1 sub-department} other {# sub-departments}}",
    "delete_blocked_tooltip": "Cannot delete — has {employees}, {positions}, {children}",
    "delete_confirm_title": "Delete department?",
    "delete_confirm_body": "This will soft-delete \"{name}\". This action cannot be undone from the UI.",
    "search_placeholder": "Search departments...",
    "filter_parent_all": "All",
    "filter_parent_root": "Root only",
    "filter_status_all": "All",
    "filter_status_active": "Active only",
    "filter_status_inactive": "Inactive only",
    "empty_title": "No departments yet",
    "empty_cta": "Add your first department",
    "created_toast": "Department created",
    "updated_toast": "Department updated",
    "deleted_toast": "Department deleted",
    "activated_toast": "Department activated",
    "deactivated_toast": "Department deactivated"
  },
  "positions": {
    "title": "Positions",
    "subtitle": "Manage job positions across departments",
    "add": "Add Position",
    "edit": "Edit Position",
    "delete": "Delete Position",
    "name": "Name",
    "department": "Department",
    "department_required": "Department is required",
    "description": "Description",
    "active": "Active",
    "search_placeholder": "Search positions...",
    "filter_department_all": "All departments",
    "filter_status_all": "All",
    "filter_status_active": "Active only",
    "filter_status_inactive": "Inactive only",
    "empty_title": "No positions yet",
    "empty_cta": "Add your first position",
    "delete_blocked_tooltip": "Cannot delete — {employees}",
    "delete_confirm_title": "Delete position?",
    "delete_confirm_body": "This will soft-delete \"{name}\". This action cannot be undone from the UI.",
    "created_toast": "Position created",
    "updated_toast": "Position updated",
    "deleted_toast": "Position deleted",
    "group_header": "{department} ({count})"
  }
}
```

**Both `en.json` and `ar.json` MUST contain the identical key set in the same PR.** Any toast that comes from the backend `messageKey` (e.g. `department.created`) is already translated by the API's `ResponseInterceptor` — the frontend just renders the response `message` field as-is for those.

---

## Files to Create

> **Note:** This list is illustrative. The authoritative file manifest for this feature lives in `plan.md` § "File Inventory" (it uses absolute repo paths and lists files-to-modify and files-to-delete as well). If the two diverge, plan.md wins.

```
app/[locale]/(dashboard)/departments/
└── page.tsx                                       # Department list page

app/[locale]/(dashboard)/positions/
└── page.tsx                                       # Position list page

components/dashboard/departments/
├── DepartmentTable.tsx                            # TanStack Table
├── DepartmentFormDialog.tsx                       # Create/edit modal
├── DepartmentFilters.tsx                          # Toolbar (parent + status filter)
└── DeleteDepartmentRowAction.tsx                  # Disabled-when-blocked menu item + tooltip

components/dashboard/positions/
├── PositionList.tsx                               # Department-grouped list
├── PositionFormDialog.tsx                         # Create/edit modal
├── PositionFilters.tsx                            # Toolbar (department + status filter)
└── DeletePositionRowAction.tsx                    # Disabled-when-blocked menu item + tooltip

lib/api/dashboard/departments.ts                   # Department API client
lib/api/dashboard/positions.ts                     # Position API client
lib/hooks/dashboard/useDepartments.ts              # TanStack Query hooks
lib/hooks/dashboard/usePositions.ts                # TanStack Query hooks
```

**Files to modify:**

```
apps/web/messages/en.json                          # Add `departments` and `positions` namespaces
apps/web/messages/ar.json                          # Same key set, Arabic copy
components/dashboard/Sidebar/nav-links.ts          # Add /departments and /positions entries
```

---

## Acceptance Criteria

### Departments

- [ ] `/[locale]/departments` renders a paginated table from `GET /api/v1/admin/departments` with columns Name, Parent, Employees, Positions, Status, Actions.
- [ ] Search input debounces 300ms and filters via `?search=`.
- [ ] Parent filter dropdown lists "All / Root only / each existing department" and filters via `?parent_id=`.
- [ ] Status filter (Active / Inactive / All) filters via `?is_active=`.
- [ ] Sorting by Name and Created At toggles asc/desc and persists in URL query.
- [ ] Pagination shows 10/20/50 page sizes (default 15 from backend).
- [ ] "Add Department" button opens `DepartmentFormDialog` in create mode.
- [ ] Row click opens `DepartmentFormDialog` in edit mode pre-filled with that row's data.
- [ ] Activate/Deactivate dropdown action calls PUT with `{ is_active: !current }`, applies optimistic update, rolls back on API error with toast.
- [ ] Delete dropdown action is **disabled** when `employees_count + positions_count + children_count > 0`, where `children_count` is derived from `row.children?.length ?? 0` (the list query sends `?include_children=true`).
- [ ] Hovering disabled Delete shows a `Tooltip` listing the blockers (e.g. "Cannot delete — has 5 employees, 2 positions, 1 sub-department"), using ICU plural keys for both `en` and `ar`.
- [ ] Delete on enabled rows shows `ConfirmDialog`, then calls DELETE, shows success toast, removes row from list.
- [ ] If DELETE returns 409 (race condition), close confirm dialog, show error toast with the server-translated message, refetch list.
- [ ] Form dialog `Name` field is required (Zod), max 255 chars.
- [ ] Form dialog `Parent` is a searchable combobox; in edit mode, the current department and all its descendants are filtered out of options.
- [ ] On 409 from server with `errors.name` or `errors.parent_id`, the dialog maps these into RHF field errors (no toast).
- [ ] Successful create/update closes dialog and shows success toast; the list re-fetches.
- [ ] Empty state (no rows) renders with "Add your first department" CTA that opens the create dialog.

### Positions

- [ ] `/[locale]/positions` renders departments as collapsible groups, with their positions listed under each.
- [ ] Search input filters position name across all groups.
- [ ] Department filter narrows to a single group (or shows all).
- [ ] Status filter (Active / Inactive / All) filters position rows.
- [ ] "Add Position" button opens `PositionFormDialog` in create mode.
- [ ] Position row click opens `PositionFormDialog` in edit mode pre-filled.
- [ ] Activate/Deactivate works with optimistic update + rollback on error.
- [ ] Delete is disabled when `employees_count > 0`; tooltip explains (e.g. "Cannot delete — has 3 employees", ICU plural).
- [ ] Form dialog has Name (required), Department (required, searchable combobox), Description, Active.
- [ ] On 409 server errors, map to RHF field errors.
- [ ] Empty state with "Add your first position" CTA.
- [ ] If DELETE returns 409 (race condition where an employee was assigned between fetch and submit), close the confirm dialog, show an error toast with the server-translated `message`, and refetch the list (mirrors the Department behaviour).

### Cross-cutting

- [ ] Sidebar has new "Departments" and "Positions" links visible to admins with the relevant `*_VIEW` permissions.
- [ ] Routes are server-side RBAC-gated by the backend (`PermissionsGuard` on M005 endpoints). A user without `DEPARTMENTS_VIEW` / `POSITIONS_VIEW` will get 403 from `apiFetch`, which surfaces via `useUIStore.pushToast` as an error toast carrying the server-translated `message`. **No bespoke "no-permission" page state is required for this PR** — this matches M021/M022 behaviour. A dedicated permission-fallback component is out of scope and would belong in a future M032 / RBAC-UX module.
- [ ] All text strings come from `next-intl` translations (`en.json` and `ar.json` — same key set).
- [ ] All CSS uses logical properties only (`ms-`, `me-`, `ps-`, `pe-`); no `ml-`, `mr-`, `pl-`, `pr-`.
- [ ] RTL layout works correctly for Arabic locale — table mirrors, dialog mirrors, accordion chevron flips, sidebar group headers align.
- [ ] Navigating to `/ar/departments` and `/ar/positions` renders all UI text in Arabic — table headers, filter labels, dialog titles, button labels, status badges, tooltips, toasts, empty states, plural counts.
- [ ] Loading states use skeleton loaders (table rows, accordion groups, dialog form fields) — no spinner overlays.
- [ ] Mobile responsive at 375px — table scrolls horizontally; accordion collapses fluidly; dialog goes full-width with sticky footer.
- [ ] All form schemas import directly from `@hrm/dto` (`CreateDepartmentSchema`, `UpdateDepartmentSchema`, `CreatePositionSchema`, `UpdatePositionSchema`) — no local redefinition.

---

## Implementation Notes

- IDs are UUIDs from the backend — all route params and API calls use `string`.
- **No client-side cycle check needed for parent_id** — the backend `assertParentExists` + `getAncestorIds` rejects with 409. We just map the error to the field. We DO filter descendants from the dropdown options in edit mode for UX (no point letting the user pick something the server will reject).
- Searchable selects (parent department, position's department) use shadcn `Command` inside `Popover` (same pattern as M020 EmployeeForm `department_id` field).
- The `ResponseInterceptor` already translates `messageKey` on the API side, so for success toasts we render `response.message` directly. For client-driven toasts (optimistic update rollback, validation), use `useTranslations()`.
- Use `Switch` for the `is_active` field (not Checkbox) — matches M022 vacation/attendance type dialogs.
- The form dialogs use `react-hook-form` with `zodResolver` and `mode: 'onBlur'` (same as M020).
- For the position list's department filter, hydrate options from the same `useDepartments({ per_page: 100, is_active: 'all' })` call that the create/edit dialog uses — share the cache via TanStack Query.
- When backend returns >100 positions, render a "Load more" button at the bottom that increments `page` and concatenates results client-side (rather than building a full table pagination UI for what is normally a small dataset).
- **Do NOT** add a delete-restoration UI in this module — soft-delete restore is out of scope.

---

## Clarifications

### Session 2026-05-10

- **Q:** How should the departments list be displayed — tree, flat table, or both? **A:** Flat table only. Parent renders as a column. Tree visualization is deferred to a future module.
- **Q:** Where do positions live? **A:** Separate `/positions` page with department-grouped layout (collapsible groups per department).
- **Q:** Create/edit UX? **A:** Modal dialogs for both entities. No dedicated `/new` or `/[id]/edit` routes.
- **Q:** Delete-blocker UX? **A:** Pre-check the row's reference counts and disable the Delete action with a tooltip listing the blockers. Backend 409 still surfaces as a toast for race conditions.
- **Q:** Does the position serializer return `employees_count` for the disabled-Delete pre-check? **A:** Yes — `apps/api/src/position/serializers/position.serializer.ts` already returns it via `_count: { employees }`. No backend change needed.
- **Q:** How should the Parent filter dropdown on the Department table handle high cardinality (200+ departments)? **A:** Keep it as a simple `Select` — the table's own pagination handles the browsing burden. The combobox pattern is reserved for the Parent **picker inside the create/edit dialog** (where searching through descendants is required for cycle prevention). If a future tree view is added, that picker would also use combobox.
- **Q:** Where do "Departments" and "Positions" sit in the sidebar? **A:** A **new "Organization" group** is added containing Departments + Positions. The existing "Employees" link stays in the "Workspace" group; moving it would be cross-module IA scope creep (Constitution Principle III).

### Session 2026-05-10b — `/speckit-analyze` remediation

- **Q (CRITICAL — I1):** The acceptance criterion for disabled-Delete references `children_count`, but the M005 default list serializer (`department-list.serializer.ts`) does not expose it. How is `children_count` obtained? **A:** The Department list and detail API client always sends `?include_children=true`. The frontend computes `childrenCount = row.children?.length ?? 0`. No backend change. Cost is one additional Prisma include per list page (acceptable at typical org sizes <200 departments).
- **Q (HIGH — C1):** Acceptance criterion promises a "no-permission state" for users without `DEPARTMENTS_VIEW` / `POSITIONS_VIEW`, but no implementation pattern exists in M021/M022. **A:** Drop the bespoke fallback. The pages rely on the existing global `apiFetch` 403 → toast pathway. A dedicated permission-fallback component is out of scope and recorded as a future M032 / RBAC-UX concern.
- **Q (HIGH — U1):** How does the parent combobox in `DepartmentFormDialog` (edit mode) compute the descendant set to exclude? **A:** Build a blocked-id set by BFS over the parent-link graph: seed the set with the current dept's id; iterate the full department list, adding any dept whose `parent.id` is already in the set; repeat until no new additions. Filter the combobox options to `dept => !blocked.has(dept.id)`. Single pass over the full list, O(N · depth) in the worst case.
- **Q (MEDIUM — C2):** What is the loading-skeleton pattern for `PositionList.tsx` (which uses `<details>` rather than `DataTable`)? **A:** Render N (= 3) accordion-shaped skeletons — group-header skeleton + 3 row skeletons each — when `isLoading && !data.length`. Use the existing `<Skeleton />` shadcn primitive.
- **Q (MEDIUM — A1):** Sidebar icons. **A:** `Building2` (lucide) for Departments, `IdCard` for Positions. Avoid `Briefcase` (already used by the Recruitment link).
- **Q (LOW — U2):** Does the M005 backend reject duplicate position names within a department? **A:** To be confirmed during T014 by reading `position.service.ts.create()`. If no uniqueness check exists, this is a known limitation (not a blocker for this PR).

---

## Log

| Date       | Event             | Notes                                                                                                                                                          |
|------------|-------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 2026-05-10 | Spec drafted      | Branch `035-departments-positions-pages` cut from `main` (renamed from `feature/m035-...` to satisfy speckit's `NNN-` naming convention). Scope decisions captured under Clarifications Session 2026-05-10. Awaiting `/speckit-plan`. |
| 2026-05-10 | Open questions resolved | Position serializer already exposes `employees_count` (verified `position.serializer.ts`), Parent filter stays as `Select` (table pagination handles cardinality, combobox reserved for the dialog form picker), sidebar group is **Organization**. |
| 2026-05-10 | `/speckit-analyze` remediation | 1 CRITICAL + 2 HIGH + 3 MEDIUM + 3 LOW findings resolved. Key decisions (see Session 2026-05-10b): (a) frontend always sends `?include_children=true` and derives `children_count` client-side, (b) bespoke "no-permission" page state dropped — global 403 toast is the fallback, (c) descendant-exclusion BFS algorithm locked, (d) Position list skeleton pattern locked, (e) sidebar icons locked (`Building2`, `IdCard`), (f) Position name-uniqueness check deferred to T014 verification. spec.md, plan.md, research.md, data-model.md, contracts/departments.md, tasks.md updated to match. |
