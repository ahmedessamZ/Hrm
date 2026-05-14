# Research: M020 — Employee Pages

All findings derived from live codebase inspection. No external research required.

---

## Decision 1: Loading state pattern

**Decision:** Skeleton loaders via `components/ui/skeleton.tsx`
**Rationale:** `DataTable` already renders skeleton rows when `isLoading=true` (one `<Skeleton>` per cell per row). Extend the same pattern to `EmployeeCard` (skeleton card on detail page) and form fields (skeleton placeholders while prefill data loads in edit mode).
**Alternatives considered:** Spinner overlay — rejected (confirmed in clarifications).

---

## Decision 2: Avatar upload scope

**Decision:** Avatar upload in edit form only (not create)
**Rationale:** Confirmed in clarifications. Keeps create flow simple. Uses the existing M04 avatar endpoint (`POST /api/v1/admin/employees/:id/avatar` via multipart/form-data — separate from the main update call).
**Alternatives considered:** Avatar on create — rejected; No avatar upload (portal only) — rejected.

---

## Decision 3: Import retry behaviour

**Decision:** On network/server failure, keep file in state and show "Retry" button
**Rationale:** Confirmed in clarifications. `FormData` with the `File` object stays alive in component state across the failed request. The retry handler re-submits the same `FormData` without user re-selecting.

---

## Decision 4: Activate/Deactivate status change

**Decision:** Optimistic update via TanStack Query `onMutate` / `onError` rollback
**Rationale:** Confirmed in clarifications. `useUpdateEmployee` mutation's `onMutate` callback updates the query cache immediately; `onError` rolls back to the snapshot captured before the mutation.

---

## Decision 5: Dependency API failure on form

**Decision:** Inline error + "Retry" button inside the failed select; rest of form usable
**Rationale:** Confirmed in clarifications. `useDepartments` and `usePositions` hooks expose `isError` and `refetch`. The `EmployeeFilters` and `EmployeeForm` comboboxes render an error state with a retry trigger when `isError` is true.

---

## Key Codebase Findings

### Enum mismatches (spec vs actual)
The spec used projected enum values. Actual values from `@hrm/types`:
- `EmployeeStatus`: `active | inactive | suspended | terminated` (not `probation`)
- `EmployeeLevel`: `internship | entry | junior | mid | senior | lead | manager`
- `ContractType`: `permanent | fulltime | parttime | freelance | credit_hours | internship`
- Joining date field: `company_date_of_joining` (not `joining_date`)

### Shared components ready to use
`DataTable`, `SearchInput`, `Pagination`, `StatusBadge`, `ConfirmDialog` are all built and RTL-safe. `DataTable` already handles `isLoading` skeletons internally.

### Missing dependencies
- `sonner` already installed (M019); `Toaster` already in locale layout ✅
- `zustand` already installed (M019); `useUIStore.pushToast()` is the correct toast API ✅
- `progress` shadcn component not present → `pnpm --filter @hrm/web dlx shadcn add progress`

### Dashboard route group
`app/[locale]/(dashboard)/layout.tsx` exists and is fully implemented (M019 `complete`). It includes the full sidebar (collapse+persist), TopNav, auth guard (`/auth/me`), `DashboardShellClient` (Zustand hydration), and `MobileSidebar`. M020 pages render inside `<main>` automatically.

### Avatar endpoint
M04 implements avatar as a separate `POST /api/v1/admin/employees/:id/avatar` multipart call, not part of the main `PUT /api/v1/admin/employees/:id`. The edit form handles both calls: save employee data first, then upload avatar if a new file was selected.
