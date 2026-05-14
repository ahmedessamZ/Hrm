# Example request/response payloads

Canonical examples used by tests and frontend mocks.

---

## `POST /api/v1/admin/departments` — success

Request:
```json
{ "name": "Engineering", "description": "Software engineering team" }
```

Response `201`:
```json
{
  "status": true,
  "message": "Department created successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Engineering",
    "description": "Software engineering team",
    "parent": null,
    "employees_count": 0,
    "positions_count": 0,
    "is_active": true,
    "created_at": "2026-04-19T10:00:00.000Z",
    "updated_at": "2026-04-19T10:00:00.000Z"
  }
}
```

---

## `POST /api/v1/admin/departments` — duplicate name (case-insensitive)

Request:
```json
{ "name": "engineering" }
```

Response `409`:
```json
{
  "status": false,
  "message": "Department name already exists",
  "errors": { "name": ["A department with this name already exists"] }
}
```

---

## `GET /api/v1/admin/departments?include_children=true` — tree view

Response `200`:
```json
{
  "status": true,
  "message": "Departments retrieved successfully",
  "data": [
    {
      "id": "uuid-eng",
      "name": "Engineering",
      "description": "Software engineering team",
      "parent": null,
      "employees_count": 15,
      "positions_count": 5,
      "is_active": true,
      "created_at": "2026-04-19T10:00:00.000Z",
      "updated_at": "2026-04-19T10:00:00.000Z",
      "children": [
        { "id": "uuid-be", "name": "Backend Team", "employees_count": 6, "positions_count": 3 },
        { "id": "uuid-fe", "name": "Frontend Team", "employees_count": 5, "positions_count": 2 }
      ]
    }
  ],
  "meta": { "page": 1, "limit": 15, "total": 1, "totalPages": 1 }
}
```

---

## `PUT /api/v1/admin/departments/:id` — circular parent rejected

Setup: department `A` has child `B`. Request sets `B.parent_id = A.id` (allowed) then tries `A.parent_id = B.id`.

Response `409`:
```json
{
  "status": false,
  "message": "Cannot set parent to self or descendant",
  "errors": { "parent_id": ["Cannot set parent to self or descendant"] }
}
```

---

## `DELETE /api/v1/admin/departments/:id` — blocked by references

Response `409`:
```json
{
  "status": false,
  "message": "Cannot delete department with assigned references",
  "errors": {
    "employees_count": 15,
    "positions_count": 2
  }
}
```
Only keys with non-zero counts are present. `children_count` would appear alongside if the department has non-deleted child departments.

---

## `DELETE /api/v1/admin/departments/:id` — success

Response `200`:
```json
{
  "status": true,
  "message": "Department deleted successfully",
  "data": null
}
```

Subsequent `GET /admin/departments` will not list the soft-deleted row.

---

## `POST /api/v1/admin/positions` — success

Request:
```json
{
  "name": "Backend Developer",
  "department_id": "uuid-eng",
  "description": "Builds and maintains server-side applications"
}
```

Response `201`:
```json
{
  "status": true,
  "message": "Position created successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "name": "Backend Developer",
    "description": "Builds and maintains server-side applications",
    "department": { "id": "uuid-eng", "name": "Engineering" },
    "employees_count": 0,
    "is_active": true,
    "created_at": "2026-04-19T10:05:00.000Z",
    "updated_at": "2026-04-19T10:05:00.000Z"
  }
}
```

---

## `POST /api/v1/admin/positions` — inactive department

Response `409`:
```json
{
  "status": false,
  "message": "Department is inactive",
  "errors": { "department_id": ["Department is inactive and cannot accept new positions"] }
}
```

---

## `DELETE /api/v1/admin/positions/:id` — blocked

Response `409`:
```json
{
  "status": false,
  "message": "Cannot delete position with assigned employees",
  "errors": { "employees_count": 4 }
}
```

---

## Any endpoint — missing permission

Response `403`:
```json
{
  "status": false,
  "message": "Insufficient permissions"
}
```

---

## Any endpoint — unauthenticated

Response `401`:
```json
{
  "status": false,
  "message": "Unauthorized"
}
```
