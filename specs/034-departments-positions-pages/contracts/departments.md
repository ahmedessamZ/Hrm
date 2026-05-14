# Contract — Department Endpoints (consumed by M035 frontend)

> All endpoints are **already implemented and shipped** in M005 (`apps/api/src/department/`).
> This document is a frontend-side audit of the contract surface this feature consumes.
> Source of truth: `apps/api/src/department/department.controller.ts`,
> `apps/api/src/department/department.service.ts`,
> `apps/api/src/department/serializers/department-list.serializer.ts`.

**Base URL**: `${API_BASE}/admin/departments` where `API_BASE` is `process.env.NEXT_PUBLIC_API_URL` (typically `http://localhost:3001/api/v1` in dev).

**Auth**: httpOnly JWT cookie `hrm_access_token` (forwarded automatically by `apiFetch` in the browser and by `serverApiFetch` in RSC).

**Required permission**: `DEPARTMENTS_VIEW` for reads, `DEPARTMENTS_CREATE`/`UPDATE`/`DELETE` for the corresponding mutations. Enforced by `PermissionsGuard` server-side.

**Locale resolution**: `Accept-Language` header (forwarded by `apiFetch`). Server's `ResponseInterceptor` translates `messageKey` to the active locale before responding.

---

## GET /admin/departments

List departments with filters, sorting, and pagination.

### Query parameters

(See `data-model.md` for the full table.)

```
search             string
parent_id          UUID | 'null'
include_children   boolean (string-ok)   default false   ← M035 sends true on every list/detail call
is_active          boolean | 'all'        default (server-side: only-active)
sort_by            'name' | 'created_at'  default 'created_at'
sort_order         'asc' | 'desc'         default 'desc'
page               int >= 1               default 1
per_page           int 1-100              default 15
```

> **`include_children=true` is always sent by this feature.** The client uses it to derive
> `children_count = response.data[i].children?.length ?? 0` for the disabled-Delete pre-check.
> The cost is one extra Prisma include per list page, which is acceptable at typical org sizes
> (<200 departments). See `data-model.md` § "Frontend-derived fields".

### Response: 200

```json
{
  "status": true,
  "message": "<localized>",
  "data": [ DepartmentListItem ],
  "meta": { "page": 1, "limit": 15, "total": 0, "totalPages": 1 }
}
```

### Frontend wiring

- API client function: `listDepartments(filters)` in `apps/web/lib/api/dashboard/departments.ts`.
- Hook: `useDepartments(filters)` — `queryKey: ['departments', filters]`.
- Used by: `DepartmentTable.tsx`, `DepartmentFilters.tsx` (parent dropdown options),
  `PositionFilters.tsx` (department dropdown options), `PositionFormDialog.tsx`
  (department combobox options), `DepartmentFormDialog.tsx` (parent combobox options).

---

## POST /admin/departments

Create a new department.

### Request body (validated by `CreateDepartmentSchema` from `@hrm/dto`)

```ts
{
  name: string;                  // required, 1..255
  description?: string | null;   // 0..500
  parent_id?: string | null;     // UUID
  is_active?: boolean;           // default true
}
```

### Response: 201

```json
{ "status": true, "message": "<localized>", "data": DepartmentResource }
```

### Errors

| Status | Cause | `errors` body | Frontend handling |
|--------|-------|---------------|-------------------|
| 422    | Zod schema failure | `{ <field>: ["…"] }` | `setError` on `react-hook-form` field |
| 409    | Duplicate name (case-insensitive) | `{ name: ["…"] }` | `setError('name', …)` — show inline |
| 409    | `parent_id` not found / soft-deleted | `{ parent_id: ["…"] }` | `setError('parent_id', …)` |
| 401    | No auth cookie | — | `apiFetch` auto-handles (refresh or redirect to login) |
| 403    | Missing `DEPARTMENTS_CREATE` permission | — | Surface "no permission" toast |

### Frontend wiring

- API client function: `createDepartment(data)`.
- Hook: `useCreateDepartment()` — invalidates `['departments']` on success.
- Used by: `DepartmentFormDialog.tsx` in `mode='create'`.

---

## GET /admin/departments/:id

Fetch one department.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": DepartmentResource }
```

### Errors

| Status | Cause |
|--------|-------|
| 404    | Department does not exist or has been soft-deleted |

### Frontend wiring

- API client function: `getDepartment(id)`.
- Hook: `useDepartment(id)` — `enabled: !!id`.
- Used by: prefilling `DepartmentFormDialog` in `mode='edit'` when the row's full data isn't
  already in the list cache. **In practice the list response carries everything we need**, so
  this hook is mostly defensive and may not be invoked in v1.

---

## PUT /admin/departments/:id

Update a department, including `is_active` toggling.

### Request body (validated by `UpdateDepartmentSchema`)

All fields optional; same rules as create. To toggle activation, send only `{ is_active: true|false }`.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": DepartmentResource }
```

### Errors

Same shape as POST, plus:

| Status | Cause | `errors` body | Frontend handling |
|--------|-------|---------------|-------------------|
| 409    | Cycle detected (`parent_id == self` or descendant) | `{ parent_id: ["…"] }` | `setError('parent_id', …)` |
| 404    | Department doesn't exist | — | Toast "Not found"; close dialog; refetch list |

### Frontend wiring

- API client function: `updateDepartment(id, data)`.
- Hook: `useUpdateDepartment(id)` — invalidates `['departments']` and `['departments', id]`.
- Used by: `DepartmentFormDialog.tsx` (mode='edit'), and the Activate/Deactivate row action
  (sends only `{ is_active }`).
- **Optimistic update for activate/deactivate**: set the row's `is_active` immediately,
  rollback on error.

---

## DELETE /admin/departments/:id

Soft-delete a department.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": null }
```

### Errors

| Status | Cause | `errors` body | Frontend handling |
|--------|-------|---------------|-------------------|
| 409    | Reference exists (employees, positions, or child departments) | `{ employees_count?, positions_count?, children_count? }` (server-side count keys; the frontend's row-level pre-check uses derived `children.length`, but **the server's 409 body still names a `children_count` integer when it's the blocker**) | Close confirm; toast `response.message`; refetch list |
| 404    | Department doesn't exist | — | Toast "Not found"; close confirm; refetch |

### Frontend wiring

- API client function: `deleteDepartment(id)`.
- Hook: `useDeleteDepartment()` — invalidates `['departments']`.
- Used by: `DepartmentRowActions.tsx` Delete dropdown item, **only enabled** when
  `employees_count + positions_count + (children_count ?? 0) === 0`.
  Hovering when disabled shows the blocker tooltip (see spec acceptance criteria).

---

## GET /admin/departments/:id/positions

Department-scoped position list. **Not consumed by this feature** (the global
`/admin/positions?department_id=…` covers the same need). Listed here for completeness.

---

# Cross-cutting

## Translation keys server-side (M005, already shipped)

The server emits `messageKey`s like `department.created`, `department.updated`,
`department.deleted`, `department.not_found`, `department.name_exists`. These resolve to the
active locale via `apps/api/src/i18n/{en,ar}/department.json`. The frontend reads
`response.message` directly — no client-side translation of these strings.

## Examples used in the quickstart

See `quickstart.md` for `curl` / browser smoke-test commands.
