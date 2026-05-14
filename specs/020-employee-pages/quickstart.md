# Quickstart: M020 — Employee Pages

## Prerequisites

1. M04 (Employee API) — `complete` ✅
2. M018 (Next.js Setup) — `complete` ✅
3. M019 (Dashboard Shell) — `complete` ✅ (full sidebar, TopNav, Zustand stores, navigation)

## Setup

```bash
# Add missing shadcn component (only missing dep)
cd apps/web && pnpm dlx shadcn add progress

# Start dev server
pnpm dev
```

## Dev URLs

- Employee list: http://localhost:3000/en/employees
- Create: http://localhost:3000/en/employees/new
- Detail: http://localhost:3000/en/employees/<uuid>
- Edit: http://localhost:3000/en/employees/<uuid>/edit
- Arabic RTL: http://localhost:3000/ar/employees

## API Base

`http://localhost:3001/api/v1/admin/employees` — requires `hrm_access_token` cookie (login first at `/en/login`)

## Key Implementation Notes

- Use `DataTable` with `isLoading` for skeleton rows — do not render a separate spinner
- All form selects for department/position/reporting-to use the `Command` + `Popover` combobox pattern
- Avatar upload (edit only): separate `POST /admin/employees/:id/avatar` call after the main `PUT`
- Import retry: keep `File` in component state; re-submit same `FormData` on retry click
- Optimistic status update: `onMutate` snapshots cache → updates → `onError` rolls back
- Dependency API failure (departments/positions): show inline error + `refetch` button inside select, rest of form remains interactive
- Toasts: use `useUIStore.getState().pushToast(...)` — never import `toast` from `sonner` directly (M019 convention)
- `<Toaster>` is already in the locale layout (M019)
