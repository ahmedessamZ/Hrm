# Phase 1 Data Model — M05 Departments & Positions

## Overview

Two tables, both extended from M04 stubs. No new tables; only column additions plus a self-referential FK on `departments`.

---

## `departments`

### Final column set (after M05 migration)

| Column | Type | Nullable | Default | Source | Notes |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | M04 | PK |
| `name` | `VARCHAR(255)` | NO | — | M04 | `@unique` at DB level; service also enforces case-insensitive uniqueness |
| `description` | `TEXT` | YES | `NULL` | **M05** | Max 500 chars (Zod) |
| `parent_id` | `UUID` | YES | `NULL` | **M05** | FK → `departments.id`; self-reference; `ON DELETE SET NULL` |
| `is_active` | `BOOLEAN` | NO | `true` | M04 | `false` hides from default lists + blocks new employee assignments |
| `created_at` | `TIMESTAMP` | NO | `now()` | M04 | |
| `updated_at` | `TIMESTAMP` | NO | `now()` | M04 | Prisma-managed |
| `deleted_at` | `TIMESTAMP` | YES | `NULL` | **M05** | Soft-delete marker |

### Indexes
- `departments_pkey` on `id` — existing
- `departments_name_key` on `name` — existing
- **NEW:** `departments_parent_id_idx` on `parent_id` (for hierarchy queries)
- **NEW:** `departments_deleted_at_idx` on `deleted_at` (for default-filter queries)

### Relationships
- `parent: Department?` — self-relation via `parent_id` (nullable)
- `children: Department[]` — inverse of above
- `positions: Position[]` — existing, 1-to-many
- `employees: Employee[]` — existing, 1-to-many

### Validation (Zod, `@hrm/dto`)

**`CreateDepartmentSchema`**
| Field | Rule |
|---|---|
| `name` | `z.string().min(1).max(255)` — must be case-insensitive unique |
| `description` | `z.string().max(500).optional().nullable()` |
| `parent_id` | `z.string().uuid().optional().nullable()` — must exist and not be soft-deleted |
| `is_active` | `z.boolean().optional().default(true)` |

**`UpdateDepartmentSchema`**
- All fields optional.
- `parent_id` additionally rejected if it equals `:id` or appears in descendants of `:id` (service-level check, 409).

**`DepartmentQuerySchema`**
| Field | Rule |
|---|---|
| `search` | `z.string().optional()` — matched case-insensitive against `name` |
| `parent_id` | `z.union([z.string().uuid(), z.literal('null')]).optional()` — `'null'` means root only |
| `include_children` | `z.coerce.boolean().optional().default(false)` |
| `is_active` | `z.union([z.coerce.boolean(), z.literal('all')]).optional()` |
| `sort_by` | `z.enum(['name', 'created_at']).default('created_at')` |
| `sort_order` | `z.enum(['asc', 'desc']).default('desc')` |
| `page` | `z.coerce.number().int().min(1).default(1)` |
| `per_page` | `z.coerce.number().int().min(1).max(100).default(15)` |

### State transitions
```
created (deleted_at=null, is_active=true)
   ├── deactivate  → (is_active=false)   [reversible]
   ├── activate    → (is_active=true)
   └── soft-delete → (deleted_at=now())  [terminal; row no longer listed]
```
No hard-delete pathway is exposed by the API. Restoring a soft-deleted department is out of scope for M05.

---

## `positions`

### Final column set (after M05 migration)

| Column | Type | Nullable | Default | Source | Notes |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | M04 | PK |
| `name` | `VARCHAR(255)` | NO | — | M04 | Composite unique with `department_id` |
| `description` | `TEXT` | YES | `NULL` | **M05** | Max 500 chars (Zod) |
| `department_id` | `UUID` | NO | — | M04 | FK → `departments.id` |
| `is_active` | `BOOLEAN` | NO | `true` | M04 | Same semantics as departments |
| `created_at` | `TIMESTAMP` | NO | `now()` | M04 | |
| `updated_at` | `TIMESTAMP` | NO | `now()` | M04 | |
| `deleted_at` | `TIMESTAMP` | YES | `NULL` | **M05** | Soft-delete marker |

### Indexes
- `positions_pkey` on `id`
- `positions_name_department_id_key` unique composite on `(name, department_id)` — existing
- **NEW:** `positions_deleted_at_idx`

### Relationships
- `department: Department` — existing, required
- `employees: Employee[]` — existing

### Validation (Zod, `@hrm/dto`)

**`CreatePositionSchema`**
| Field | Rule |
|---|---|
| `name` | `z.string().min(1).max(255)` — unique within `department_id` |
| `department_id` | `z.string().uuid()` — must exist, not soft-deleted, `is_active=true` |
| `description` | `z.string().max(500).optional().nullable()` |
| `is_active` | `z.boolean().optional().default(true)` |

**`UpdatePositionSchema`**
- All fields optional; name uniqueness re-evaluated if `name` or `department_id` changes.

**`PositionQuerySchema`**
| Field | Rule |
|---|---|
| `search` | `z.string().optional()` |
| `department_id` | `z.string().uuid().optional()` |
| `is_active` | `z.union([z.coerce.boolean(), z.literal('all')]).optional()` |
| `sort_by` | `z.enum(['name', 'created_at']).default('created_at')` |
| `sort_order` | `z.enum(['asc', 'desc']).default('desc')` |
| `page` | `z.coerce.number().int().min(1).default(1)` |
| `per_page` | `z.coerce.number().int().min(1).max(100).default(15)` |

### State transitions
Same three states as `departments` (created → deactivated ↔ activated → soft-deleted).

---

## Response shapes (TypeScript types in `@hrm/types`)

```ts
// packages/types/src/department.ts
export interface DepartmentParentRef { id: string; name: string }
export interface DepartmentChildRef {
  id: string
  name: string
  employees_count: number
  positions_count: number
}

export interface DepartmentListItem {
  id: string
  name: string
  description: string | null
  parent: DepartmentParentRef | null
  employees_count: number
  positions_count: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface DepartmentResource extends DepartmentListItem {
  children?: DepartmentChildRef[] // present only when include_children=true
}
```

```ts
// packages/types/src/position.ts
export interface PositionDepartmentRef { id: string; name: string }

export interface PositionResource {
  id: string
  name: string
  description: string | null
  department: PositionDepartmentRef
  employees_count: number
  is_active: boolean
  created_at: string
  updated_at: string
}
```

## Derived fields (computed at read)

| Field | How computed |
|---|---|
| `employees_count` (Department) | `_count.employees` filtered to `deletedAt: null` via Prisma `where` in include |
| `positions_count` (Department) | `_count.positions` filtered to `deletedAt: null` |
| `employees_count` (Position) | `_count.employees` filtered to `deletedAt: null` |
| `children[]` (Department) | `include: { children: { where: { deletedAt: null }, select: {...} } }` when `include_children=true` |

Prisma recipe:
```ts
include: {
  parent: { select: { id: true, name: true } },
  _count: {
    select: {
      employees: { where: { deletedAt: null } },
      positions: { where: { deletedAt: null } },
    },
  },
}
```
