# Data Model — Departments & Positions Pages (M035)

**Branch**: `035-departments-positions-pages` | **Date**: 2026-05-10

This is a frontend-only feature; **no Prisma models or migrations are added or changed**.
The shapes documented here are the **API response contracts** consumed by the frontend.
They mirror the existing `@hrm/types` definitions in `packages/types/src/{department,position}.ts`,
which are kept authoritative.

---

## Department

### Source of truth

- Prisma model: `Department` (defined in M005 — `apps/api/src/...` — not changed by this feature).
- TypeScript shape: `DepartmentListItem`, `DepartmentResource`, `DepartmentChildRef`,
  `DepartmentParentRef` from `@hrm/types`.
- Serializer: `apps/api/src/department/serializers/department-list.serializer.ts`.

### `DepartmentParentRef`

Lightweight reference for the `parent` association.

```ts
{
  id: string;        // UUID
  name: string;      // department name
}
```

### `DepartmentChildRef`

Lightweight reference for elements in the `children[]` array (only present when
`?include_children=true` is sent on the list or detail query).

```ts
{
  id: string;
  name: string;
  employees_count: number;
  positions_count: number;
}
```

### `DepartmentListItem` (default list-row shape)

```ts
{
  id: string;                          // UUID
  name: string;                        // unique within the company, max 255
  description: string | null;          // max 500
  parent: DepartmentParentRef | null;  // null = root department
  employees_count: number;             // count of non-deleted employees in this dept
  positions_count: number;             // count of non-deleted positions in this dept
  is_active: boolean;                  // soft-deactivate flag (separate from soft delete)
  created_at: string;                  // ISO 8601
  updated_at: string;                  // ISO 8601
}
```

> ⚠️ **No `children_count` field on the wire.** The backend serializer does not include a child
> count by default. The frontend derives it from `children?.length` on the response — see the
> next type and the "Frontend-derived fields" subsection below.

### `DepartmentResource` (detail shape; equivalent to list item, with optional `children`)

```ts
{
  ...DepartmentListItem,
  /** Present whenever `include_children=true` is sent on list/detail queries. The M035
   *  frontend always sends this flag, so for our purposes `children` is effectively always
   *  present (an empty array `[]` for leaf departments). */
  children?: DepartmentChildRef[];
}
```

### Frontend-derived fields

These are NOT on the wire. They are computed in the API client (`apps/web/lib/api/dashboard/departments.ts`) immediately after `apiFetch` returns, and then attached to the row before it reaches the table / dialogs:

| Derived field | Formula | Used by |
|---------------|---------|---------|
| `children_count` | `row.children?.length ?? 0` | Disabled-Delete pre-check (`DepartmentRowActions`), tooltip text |

Why on the client: M005 already returns the children array we need (with `id` + `name` + nested `_count`), so an extra round-trip to count would be wasteful, and a backend serializer change is out of scope per Principle III.

### Validation rules (consumed by the frontend)

These come from `@hrm/dto` and are imported directly — the frontend does not redefine them.

- `name`: required, min 1 char, max 255 chars; uniqueness enforced server-side
  (case-insensitive). On 409 with `errors.name`, map to a field error on the form's `name`
  input.
- `description`: optional, nullable, max 500 chars.
- `parent_id`: optional, nullable, UUID; server validates existence and rejects cycles
  (self-parent or descendant-parent) with 409 `errors.parent_id`. The frontend dialog
  pre-filters descendants out of the parent picker for UX, but the server is the source
  of truth.
- `is_active`: optional boolean, default `true` on create.

### Lifecycle states

- **Active**: `is_active = true`, `deleted_at` is null. The default state.
- **Inactive**: `is_active = false`. Soft-deactivated — still queryable, hidden from
  default lists unless `is_active=all|false` filter is set. Activate/deactivate is a `PUT`
  to `/admin/departments/:id` with `{ is_active: boolean }`.
- **Deleted**: `deleted_at` is non-null. Server-side soft delete — hidden from all queries.
  Triggered by `DELETE /admin/departments/:id`. **Server rejects with 409** if any of:
  `employees_count > 0`, `positions_count > 0`, `children_count > 0`. The frontend pre-checks
  these counts on the list row and disables the Delete action with a tooltip; 409 still
  surfaces if the state changed between fetch and submit.

State transition diagram:

```text
                (create)
                   │
                   ▼
              ┌──────────┐                     PUT { is_active: false }
              │  Active  │ ─────────────────────────────────────────► ┌──────────┐
              └──────────┘                                              │ Inactive │
                   ▲                          PUT { is_active: true }   └──────────┘
                   │ ◄──────────────────────────────────────────────────       │
                   │                                                            │
                   │ DELETE (only if employees=0, positions=0, children=0)     │
                   ▼                                                            │
              ┌──────────┐  ◄──────────────────────────────────────────────────┘
              │  Deleted │  (soft-delete; not restorable from this UI)
              │  (hidden)│
              └──────────┘
```

### Query parameters consumed by `useDepartments`

Mirrors `DepartmentQuerySchema` in `@hrm/dto`:

| Param              | Type / values                                 | Default       | Frontend usage |
|--------------------|-----------------------------------------------|---------------|---------------|
| `search`           | string                                        | —             | Search input (debounced 300ms) |
| `parent_id`        | UUID OR `'null'` (literal string)             | —             | Parent filter — `'null'` = root only |
| `include_children` | boolean (`true`/`false` strings accepted)     | `false`       | **Always sent as `true` by this feature.** Required so the frontend can derive `children_count` from `row.children.length` for the disabled-Delete pre-check. |
| `is_active`        | boolean OR `'all'`                            | `true` (server-side semantic — only-active) | Status filter — table sends `'all'` to show both |
| `sort_by`          | `'name'` \| `'created_at'`                    | `'created_at'`| Column sort header |
| `sort_order`       | `'asc'` \| `'desc'`                           | `'desc'`      | Column sort header |
| `page`             | int ≥ 1                                       | `1`           | Pagination |
| `per_page`         | int 1–100                                     | `15`          | Pagination size selector (10/20/50) |

### Examples (illustrative — these are server responses, not changes)

Default list response:

```json
{
  "status": true,
  "message": "Departments retrieved",
  "data": [
    {
      "id": "0193dcca-9000-7d2d-b56e-44f0d9a76ea1",
      "name": "Engineering",
      "description": "All software engineering teams",
      "parent": null,
      "employees_count": 12,
      "positions_count": 3,
      "is_active": true,
      "created_at": "2026-04-19T10:00:00Z",
      "updated_at": "2026-04-30T14:00:00Z"
    },
    {
      "id": "0193dccb-1234-7d2d-b56e-44f0d9a76ea2",
      "name": "Backend",
      "description": null,
      "parent": { "id": "0193dcca-9000-7d2d-b56e-44f0d9a76ea1", "name": "Engineering" },
      "employees_count": 5,
      "positions_count": 2,
      "is_active": true,
      "created_at": "2026-04-19T10:05:00Z",
      "updated_at": "2026-04-30T14:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 15, "total": 7, "totalPages": 1 }
}
```

Validation conflict on create (illustrative):

```json
{
  "status": false,
  "message": "A department with this name already exists",
  "errors": { "name": ["A department with this name already exists"] }
}
```

Delete blocker (race condition fallback):

```json
{
  "status": false,
  "message": "Cannot delete department — references exist",
  "errors": {
    "employees_count": 5,
    "positions_count": 2,
    "children_count": 1
  }
}
```

---

## Position

### Source of truth

- Prisma model: `Position` (defined in M005 — not changed by this feature).
- TypeScript shape: `PositionResource`, `PositionDepartmentRef` from `@hrm/types`.
- Serializer: `apps/api/src/position/serializers/position.serializer.ts`.

### `PositionDepartmentRef`

```ts
{
  id: string;
  name: string;
}
```

### `PositionResource`

```ts
{
  id: string;                       // UUID
  name: string;                     // max 255
  description: string | null;       // max 500
  department: PositionDepartmentRef;// always present (department_id is NOT NULL)
  employees_count: number;          // count of non-deleted employees holding this position
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
```

### Validation rules

From `@hrm/dto`:

- `name`: required, min 1 char, max 255 chars.
- `department_id`: required, UUID. Server validates existence and rejects with 422/409 if
  the department is deleted/missing.
- `description`: optional, nullable, max 500 chars.
- `is_active`: optional boolean, default `true` on create.

### Lifecycle states

- **Active** / **Inactive** — same semantics as Department.
- **Deleted** — soft delete via `DELETE /admin/positions/:id`. Server rejects with 409 if
  `employees_count > 0` (assumption — confirmed by the disabled-Delete pre-check pattern in
  research R5; if backend tests show different blockers, update this section during
  `/speckit-tasks`).

### Query parameters consumed by `usePositions`

Mirrors `PositionQuerySchema` in `@hrm/dto`:

| Param           | Type / values                          | Default        | Frontend usage |
|-----------------|----------------------------------------|----------------|---------------|
| `search`        | string                                 | —              | Search input |
| `department_id` | UUID                                   | —              | Department filter |
| `is_active`     | boolean OR `'all'`                     | `true`         | Status filter — list sends `'all'` to show both |
| `sort_by`       | `'name'` \| `'created_at'`             | `'created_at'` | Reserved (not currently surfaced — list groups by department) |
| `sort_order`    | `'asc'` \| `'desc'`                    | `'desc'`       | Reserved |
| `page`          | int ≥ 1                                | `1`            | Pagination (Load More) |
| `per_page`      | int 1–100                              | `15`           | Pagination — list uses `per_page=100` upfront |

### Example

```json
{
  "status": true,
  "message": "Positions retrieved",
  "data": [
    {
      "id": "0193dccc-aaaa-7d2d-b56e-44f0d9a76ea3",
      "name": "Senior Developer",
      "description": "Senior backend engineering",
      "department": { "id": "0193dcca-9000-7d2d-b56e-44f0d9a76ea1", "name": "Engineering" },
      "employees_count": 3,
      "is_active": true,
      "created_at": "2026-04-19T11:00:00Z",
      "updated_at": "2026-04-30T14:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 100, "total": 1, "totalPages": 1 }
}
```

---

## Cross-entity relationships consumed by the UI

| Relationship | Surface |
|--------------|---------|
| Department → parent Department | `DepartmentListItem.parent` (nullable) — rendered in the `Parent` column. |
| Department → child Departments | `DepartmentResource.children[]` (always present because the frontend always sends `?include_children=true`); the table renders `children.length` as the implicit "sub-departments" count and uses it in the disabled-Delete pre-check. |
| Department → employees count | `DepartmentListItem.employees_count` — rendered as a numeric badge; participates in the disabled-Delete pre-check. |
| Department → positions count | `DepartmentListItem.positions_count` — rendered as a numeric badge; participates in the disabled-Delete pre-check. |
| Position → Department | `PositionResource.department` — drives the grouping on `/positions`. |
| Position → employees count | `PositionResource.employees_count` — participates in the disabled-Delete pre-check. |

No frontend-side denormalization; everything is served by M005.

---

## Frontend-local form-state shapes (NOT API contracts)

These exist only inside `react-hook-form` and never cross the network. Documented for completeness.

### `DepartmentFormValues`

Inferred from `CreateDepartmentSchema` / `UpdateDepartmentSchema` via `z.infer`:

```ts
type DepartmentFormValues = {
  name: string;
  description?: string | null;
  parent_id?: string | null;
  is_active?: boolean;
};
```

In edit mode the dialog calls `reset(defaultValuesFromDepartmentResource)` on open. In create
mode the defaults are `{ name: '', description: null, parent_id: null, is_active: true }`.

### `PositionFormValues`

```ts
type PositionFormValues = {
  name: string;
  department_id: string;       // required
  description?: string | null;
  is_active?: boolean;
};
```

---

## What this feature does NOT touch

- `prisma/schema.prisma` — unchanged.
- `prisma/migrations/` — no new migration files.
- `apps/api/src/department/**` — unchanged.
- `apps/api/src/position/**` — unchanged.
- `apps/api/src/i18n/{en,ar}/department.json` — unchanged (already complete from M005).
- `apps/api/src/i18n/{en,ar}/position.json` — unchanged (already complete from M005).
- `packages/types/src/department.ts` — unchanged; the frontend imports as-is.
- `packages/types/src/position.ts` — unchanged.
- `packages/dto/src/department/*.ts` — unchanged.
- `packages/dto/src/position/*.ts` — unchanged.

This list is enforced by Constitution Principle III (Module Scope Discipline). Any deviation
must be added to the plan's Complexity Tracking table with an explicit rationale.
