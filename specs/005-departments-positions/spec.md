# M05 — Departments & Positions API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M03
**Required by:** M09

---

## Spec

CRUD API for managing the organizational structure: departments and positions. Departments support optional hierarchical nesting via `parent_id`. Positions belong to a department. Departments and positions cannot be deleted if employees are assigned to them (returns 409 Conflict). Admin-only module -- employees view department/position data through their employee detail resource (M04).

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT with guards (JwtAuthGuard, AdminGuard, EmployeeGuard, RolesGuard).

---

## Clarifications

### Session 2026-04-19

- Q: Should department/position deletion be hard or soft delete? → A: Soft delete (add `deleted_at` timestamp; exclude soft-deleted rows from list/detail queries by default)
- Q: What does `is_active=false` do on a department/position? → A: Hides record from default lists and blocks new employee assignments; existing assignments remain intact
- Q: Can a department with positions (but no employees) be deleted? → A: No — return 409 with `positions_count` in the error body; positions must be deleted first
- Q: Pagination query param naming — `per_page` or `limit`? → A: Use `limit` everywhere (query and response meta) to match the shared `PaginationDto`
- Q: Should endpoints be gated by specific RBAC permissions or only AdminGuard? → A: Gate with permissions — reads require `departments.view`/`positions.view`, writes require `departments.manage`/`positions.manage`; seed the default admin role with all four
- Q: Follow-up on pagination param naming — conflict with M04 convention? → A: Use `per_page` in query schemas to match M04's `employee-query.schema.ts`; keep `limit` in response meta (matches shared `PaginationMeta`). Project-wide unification is a separate task out of M05 scope.
- Q: Follow-up on RBAC — use 2-perm (`view`/`manage`) or 4-perm scheme? → A: Use the already-seeded 4-perm scheme per resource (`view`, `create`, `update`, `delete`). This is a superset of the 2-perm design — the default admin role already holds all 8 permissions, so no migration needed.

---

## Scope

### In scope
- Admin: list all departments (with optional hierarchy flattening)
- Admin: create / update / delete departments
- Admin: list all positions (optionally filtered by department)
- Admin: list positions within a specific department
- Admin: create / update / delete positions
- Departments support optional `parent_id` for hierarchical nesting
- Positions linked to a department via `department_id`
- Delete protection: cannot delete department/position with assigned employees (409)
- Department name uniqueness enforcement

### Out of scope
- Employee-facing department/position endpoints (employees see this via EmployeeResource)
- Org chart visualization (frontend module)
- Department managers (handled via employee `reporting_to` field)
- Bulk import of departments/positions

---

## Database Tables

### `departments` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL, UNIQUE |
| `description` | TEXT | NULLABLE |
| `parent_id` | UUID | FK -> departments.id, NULLABLE (self-referencing) |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |
| `deleted_at` | TIMESTAMP | NULLABLE (soft delete) |

### `positions` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL |
| `description` | TEXT | NULLABLE |
| `department_id` | UUID | FK -> departments.id, NOT NULL |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |
| `deleted_at` | TIMESTAMP | NULLABLE (soft delete) |

**Composite unique:** (`name`, `department_id`) on positions -- position name must be unique within a department.

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally) + RolesGuard)

Permission-gated. Each endpoint requires a specific permission from the 4-action scheme (`view`, `create`, `update`, `delete`) per resource. The default admin role seed (M03) already includes all 8 permissions (`departments.*`, `positions.*`), so existing admins continue to work.

| Method | Path | Required Permission | Description |
|---|---|---|---|
| GET | `/api/v1/admin/departments` | `departments.view` | List all departments |
| POST | `/api/v1/admin/departments` | `departments.create` | Create department |
| GET | `/api/v1/admin/departments/:id` | `departments.view` | Get department detail |
| PUT | `/api/v1/admin/departments/:id` | `departments.update` | Update department |
| DELETE | `/api/v1/admin/departments/:id` | `departments.delete` | Delete department |
| GET | `/api/v1/admin/departments/:id/positions` | `positions.view` | List positions in a department |
| GET | `/api/v1/admin/positions` | `positions.view` | List all positions |
| POST | `/api/v1/admin/positions` | `positions.create` | Create position |
| GET | `/api/v1/admin/positions/:id` | `positions.view` | Get position detail |
| PUT | `/api/v1/admin/positions/:id` | `positions.update` | Update position |
| DELETE | `/api/v1/admin/positions/:id` | `positions.delete` | Delete position |

---

## Query Parameters

### GET `/api/v1/admin/departments`

| Param | Type | Description |
|---|---|---|
| `search` | string | Search by name |
| `parent_id` | UUID | Filter by parent department (use `null` for root departments) |
| `include_children` | boolean | Include nested children in response (default: false) |
| `is_active` | boolean \| `"all"` | Filter by active/inactive status. Omitted = only active; `false` = only inactive; `"all"` = both |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 (response `meta` key is `limit`) |

### GET `/api/v1/admin/positions`

| Param | Type | Description |
|---|---|---|
| `search` | string | Search by name |
| `department_id` | UUID | Filter by department |
| `is_active` | boolean \| `"all"` | Filter by active/inactive status. Omitted = only active; `false` = only inactive; `"all"` = both |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 (response `meta` key is `limit`) |

---

## Resource Shape (JSON examples)

### DepartmentResource

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "Engineering",
  "description": "Software engineering team",
  "parent": null,
  "employees_count": 15,
  "positions_count": 5,
  "created_at": "2023-01-15T00:00:00.000Z",
  "updated_at": "2023-01-15T00:00:00.000Z"
}
```

### DepartmentResource (with parent)

```json
{
  "id": "uuid",
  "name": "Backend Team",
  "description": "Backend engineering sub-team",
  "parent": { "id": "uuid", "name": "Engineering" },
  "employees_count": 6,
  "positions_count": 3,
  "created_at": "2023-01-15T00:00:00.000Z",
  "updated_at": "2023-01-15T00:00:00.000Z"
}
```

### DepartmentResource (with children, when include_children=true)

```json
{
  "id": "uuid",
  "name": "Engineering",
  "description": "Software engineering team",
  "parent": null,
  "employees_count": 15,
  "positions_count": 5,
  "children": [
    { "id": "uuid", "name": "Backend Team", "employees_count": 6, "positions_count": 3 },
    { "id": "uuid", "name": "Frontend Team", "employees_count": 5, "positions_count": 2 }
  ],
  "created_at": "2023-01-15T00:00:00.000Z",
  "updated_at": "2023-01-15T00:00:00.000Z"
}
```

### PositionResource

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "name": "Backend Developer",
  "description": "Builds and maintains server-side applications",
  "department": { "id": "uuid", "name": "Engineering" },
  "employees_count": 4,
  "created_at": "2023-01-15T00:00:00.000Z",
  "updated_at": "2023-01-15T00:00:00.000Z"
}
```

### Standard List Response

```json
{
  "status": true,
  "message": "Departments retrieved successfully",
  "data": [ "...DepartmentResource[]" ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 8,
    "totalPages": 1
  }
}
```

### Delete Protection Error Response

```json
{
  "status": false,
  "message": "Cannot delete department with assigned employees",
  "errors": {
    "employees_count": 15
  }
}
```

---

## Validation Rules

### Create Department (CreateDepartmentDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, unique in departments table |
| `description` | optional, string, maxLength: 500 |
| `parent_id` | optional, isUUID, exists in departments |
| `is_active` | optional, boolean, default: true |

### Update Department (UpdateDepartmentDto)

| Field | Rules |
|---|---|
| `name` | optional, string, maxLength: 255, unique in departments (excluding self) |
| `description` | optional, string, maxLength: 500 |
| `parent_id` | optional, isUUID, exists in departments, cannot be self or descendant |

### Create Position (CreatePositionDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, unique within the same department |
| `department_id` | required, isUUID, exists in departments |
| `description` | optional, string, maxLength: 500 |
| `is_active` | optional, boolean, default: true |

### Update Position (UpdatePositionDto)

| Field | Rules |
|---|---|
| `name` | optional, string, maxLength: 255, unique within the same department (excluding self) |
| `department_id` | optional, isUUID, exists in departments |
| `description` | optional, string, maxLength: 500 |

---

## Business Rules

1. **Department Name Uniqueness:** Department names must be globally unique (case-insensitive).
2. **Position Name Uniqueness:** Position names must be unique within the same department. Different departments can have positions with the same name.
3. **Delete Protection:** Cannot delete a department that has employees assigned. Cannot delete a position that has employees assigned. Return 409 Conflict with the count of assigned employees.
   - **Soft delete:** When deletion is permitted, set `deleted_at` to the current timestamp instead of removing the row. All list and detail queries MUST exclude rows where `deleted_at IS NOT NULL` by default.
4. **Cascade Consideration:** Deleting a department is only allowed if it has no child departments, no active positions, AND no employees. If any of these exist, return 409 with the relevant count(s) (`children_count`, `positions_count`, `employees_count`) in the `errors` object. Admin must remove positions and reassign/remove employees before the department can be deleted.
5. **Circular Reference Prevention:** When setting `parent_id`, the target cannot be the department itself or any of its descendants (prevents infinite loops).
6. **Counts:** `employees_count` and `positions_count` are computed fields, not stored. Use Prisma `_count` or a subquery.
7. **Active / Inactive Semantics:** `is_active=false` excludes the department/position from default list responses (pass `is_active=false` or `is_active=all` explicitly to see them). Creating or updating an employee to assign them to an inactive department or inactive position MUST return 422 with a field-level error. Employees already assigned to a department or position at the time it is deactivated retain their assignment — deactivation never orphans existing data.

---

## NestJS Module Structure

See [plan.md — Project Structure](./plan.md#project-structure) and [plan.md — File Inventory](./plan.md#file-inventory) for the authoritative file layout. Short version: flat `apps/api/src/department/` and `apps/api/src/position/` folders; no `repository.ts` (Prisma is the data-access layer); service-level unit tests only in M05 (e2e deferred to M32).

### Prisma Schema Addition

```
model Department {
  id          String    @id @db.Uuid
  name        String    @unique @db.VarChar(255)
  description String?   @db.Text
  parentId    String?   @map("parent_id") @db.Uuid
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")
  deletedAt   DateTime? @map("deleted_at")

  parent    Department?  @relation("DepartmentHierarchy", fields: [parentId], references: [id])
  children  Department[] @relation("DepartmentHierarchy")
  positions Position[]
  employees Employee[]

  @@map("departments")
}

model Position {
  id           String    @id @db.Uuid
  name         String    @db.VarChar(255)
  description  String?   @db.Text
  departmentId String    @map("department_id") @db.Uuid
  isActive     Boolean   @default(true) @map("is_active")
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")
  deletedAt    DateTime? @map("deleted_at")

  department Department @relation(fields: [departmentId], references: [id])
  employees  Employee[]

  @@unique([name, departmentId])
  @@map("positions")
}
```

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/departments` returns all departments with `employees_count` and `positions_count`
- [ ] `GET /api/v1/admin/departments` supports `search` filter by name
- [ ] `GET /api/v1/admin/departments?parent_id=null` returns only root departments
- [ ] `GET /api/v1/admin/departments?include_children=true` includes nested children array
- [ ] `GET /api/v1/admin/departments/:id` returns department detail with counts
- [ ] `POST /api/v1/admin/departments` creates a department; returns 409 for duplicate name
- [ ] `POST /api/v1/admin/departments` with `parent_id` creates a child department
- [ ] `PUT /api/v1/admin/departments/:id` updates department name/description/parent_id
- [ ] `PUT /api/v1/admin/departments/:id` returns 409 if name conflicts with another department
- [ ] `PUT /api/v1/admin/departments/:id` prevents circular parent reference
- [ ] `DELETE /api/v1/admin/departments/:id` soft-deletes department if no employees, no active positions, and no child departments; returns 409 otherwise with the offending count(s) in `errors`
- [ ] `GET /api/v1/admin/departments/:id/positions` returns positions belonging to that department
- [ ] `GET /api/v1/admin/positions` returns all positions; supports `department_id` filter
- [ ] `GET /api/v1/admin/positions` supports `search` filter by name
- [ ] `GET /api/v1/admin/positions/:id` returns position detail with department and employees_count
- [ ] `POST /api/v1/admin/positions` creates a position linked to a department
- [ ] `POST /api/v1/admin/positions` returns 409 for duplicate name within same department
- [ ] `PUT /api/v1/admin/positions/:id` updates position fields
- [ ] `PUT /api/v1/admin/positions/:id` returns 409 if name conflicts within the same department
- [ ] `DELETE /api/v1/admin/positions/:id` deletes position if no employees assigned; returns 409 otherwise
- [ ] Delete protection returns 409 with `{ status: false, message, errors: { employees_count: N } }`
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] All list endpoints return paginated response with `meta` object
- [ ] `GET /api/v1/admin/departments/:id` returns 404 for non-existent department
- [ ] `GET /api/v1/admin/positions/:id` returns 404 for non-existent position
- [ ] Unit tests cover service layer (create, update, delete, circular reference check)
- [ ] E2E tests cover all department endpoints (success, 401, 403, 404, 409, 422)
- [ ] E2E tests cover all position endpoints (success, 401, 403, 404, 409, 422)

---

## Implementation Notes

- Use Prisma's `include: { _count: { select: { employees: true, positions: true } } }` for computed counts.
- For circular reference detection on department update, recursively check ancestors of the target parent_id to ensure the current department is not among them.
- Position name uniqueness is enforced at the database level via composite unique constraint `@@unique([name, departmentId])` and should also be validated in the service layer for better error messages.
- Department name uniqueness uses case-insensitive comparison. Consider using Prisma's `mode: 'insensitive'` in queries.

---

## Log

| Date | Event | Notes |
|---|---|---|
