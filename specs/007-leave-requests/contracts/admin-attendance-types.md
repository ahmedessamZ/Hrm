# Admin Attendance Types — Contract

**Auth:** `JwtAuthGuard` + `AdminGuard`.
**Base path:** `/api/v1/admin/attendance-types`

---

## GET `/api/v1/admin/attendance-types`

Paginated list. Query params: `is_active`, `page`, `per_page`.

### 200 Response

```json
{
  "status": true,
  "message": "Attendance types retrieved",
  "data": [ <AttendanceTypeResource>, ... ],
  "meta": { "page": 1, "per_page": 15, "total": 4, "total_pages": 1 }
}
```

---

## POST `/api/v1/admin/attendance-types`

### Request body

```json
{
  "name": "Permission",
  "description": "Short personal errands during work hours",
  "has_limit": true,
  "max_hours_per_month": 8,
  "max_requests_per_month": 4,
  "max_hours_per_request": "3.00",
  "requires_approval": false,
  "is_active": true
}
```

### Validation

- `name`: required, string, max 255, unique.
- `description`: optional, string, max 1000.
- `has_limit`: optional, boolean (default false). If true, at least one of the limit fields must be set.
- `max_hours_per_month`: optional, integer, min 1.
- `max_requests_per_month`: optional, integer, min 1.
- `max_hours_per_request`: optional, decimal (2 places), min 0.25.
- `requires_approval`: optional, boolean (default false).
- `is_active`: optional, boolean (default true).

### 201 Response

```json
{
  "status": true,
  "message": "Attendance type created",
  "data": <AttendanceTypeResource>
}
```

### Errors

- 409 on duplicate `name`.

---

## GET `/api/v1/admin/attendance-types/:id`

200 returns the resource; 404 if not found.

---

## PUT `/api/v1/admin/attendance-types/:id`

All fields optional. Same validation as POST.

---

## DELETE `/api/v1/admin/attendance-types/:id`

204 on success. 409 if there are pending or escalated requests referencing this type.

---

## AttendanceTypeResource shape

```json
{
  "id": "uuid",
  "name": "Permission",
  "description": "Short personal errands during work hours",
  "has_limit": true,
  "max_hours_per_month": 8,
  "max_requests_per_month": 4,
  "max_hours_per_request": "3.00",
  "requires_approval": false,
  "is_active": true,
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-01-01T00:00:00.000Z"
}
```
