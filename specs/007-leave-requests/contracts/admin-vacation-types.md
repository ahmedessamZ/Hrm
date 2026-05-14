# Admin Vacation Types — Contract

**Auth:** `JwtAuthGuard` + `AdminGuard`.
**Base path:** `/api/v1/admin/vacation-types`

---

## GET `/api/v1/admin/vacation-types`

List vacation types (paginated).

### Query parameters

| Name | Type | Default | Notes |
|---|---|---|---|
| `is_active` | boolean | — | Optional filter |
| `page` | integer >= 1 | `1` | |
| `per_page` | 1..100 | `15` | |

### 200 Response

```json
{
  "status": true,
  "message": "Vacation types retrieved",
  "data": [ <VacationTypeResource>, ... ],
  "meta": { "page": 1, "per_page": 15, "total": 5, "total_pages": 1 }
}
```

---

## POST `/api/v1/admin/vacation-types`

### Request body

```json
{
  "name": "Annual Leave",
  "balance": 21,
  "max_days_per_month": 3,
  "max_days_per_week": 1,
  "unlock_after_months": 3,
  "notice_days": 3,
  "is_paid": true,
  "requires_manager_approval": true,
  "requires_hr_approval": true,
  "is_active": true
}
```

### Validation (422 on failure)

- `name`: required, string, max 255, unique across `vacation_types`.
- `balance`: required, integer, min 0.
- `max_days_per_month`: optional, integer, min 1, ≤ `balance`.
- `max_days_per_week`: optional, integer, min 1, ≤ 7, ≤ `max_days_per_month` (if set).
- `unlock_after_months`: optional, integer, min 0 (default 0).
- `notice_days`: optional, integer, min 0 (default 0).
- `is_paid`: required, boolean.
- `requires_manager_approval`: optional, boolean (default false).
- `requires_hr_approval`: optional, boolean (default true).
- `is_active`: optional, boolean (default true).

### 201 Response

```json
{
  "status": true,
  "message": "Vacation type created",
  "data": <VacationTypeResource>
}
```

### Error codes

- 409 on duplicate `name`.

---

## GET `/api/v1/admin/vacation-types/:id`

200 returns the resource; 404 if not found.

---

## PUT `/api/v1/admin/vacation-types/:id`

All fields optional (partial update). Same validation as POST.

409 on duplicate `name` (excluding self).

---

## DELETE `/api/v1/admin/vacation-types/:id`

### Allowed

Only if no pending-or-escalated `requests` reference this vacation type.

### 204 Response

Empty body.

### Error codes

- 404 if not found.
- 409 if there are pending or escalated requests referencing this type.

---

## VacationTypeResource shape

```json
{
  "id": "uuid",
  "name": "Annual Leave",
  "balance": 21,
  "max_days_per_month": 3,
  "max_days_per_week": 1,
  "unlock_after_months": 3,
  "notice_days": 3,
  "is_paid": true,
  "requires_manager_approval": true,
  "requires_hr_approval": true,
  "is_active": true,
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-01-01T00:00:00.000Z"
}
```
