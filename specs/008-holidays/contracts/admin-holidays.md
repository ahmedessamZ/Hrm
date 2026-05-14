# Admin Holidays Contract

**Base path:** `/api/v1/admin/holidays`
**Guards:** `JwtAuthGuard` + `AdminGuard` + `PermissionsGuard`
**Controller:** `apps/api/src/holiday/holiday.controller.ts`

---

## GET `/api/v1/admin/holidays` — List holidays

**Permission:** `HOLIDAYS_VIEW`

### Query

| Param | Type | Required | Default | Notes |
|---|---|---|---|---|
| `year` | integer (1900–2100) | no | — | Recurring match any year; one-time match exact year. |
| `department_id` | UUID | no | — | JSONB containment; also returns company-wide (`departments` is null). |
| `is_recurring` | boolean | no | — | Exact match on `is_recurring`. |
| `search` | string ≤100 | no | — | Case-insensitive substring match on `name`. |
| `include_inactive` | boolean | no | `false` | If true, returns active + inactive together. |
| `page` | integer ≥1 | no | `1` | |
| `per_page` | integer 1–100 | no | `20` | |

### Response — `200 OK`

```json
{
  "status": true,
  "message": "Holidays retrieved successfully",
  "data": [
    {
      "id": "uuid",
      "name": "National Day",
      "date": "2025-09-23",
      "end_date": null,
      "description": "National Day celebration",
      "type": "national",
      "is_recurring": true,
      "is_paid": true,
      "departments": null,
      "color": "#3B82F6",
      "is_active": true,
      "created_at": "2024-01-01T00:00:00.000Z",
      "updated_at": "2024-01-01T00:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 12, "totalPages": 1 }
}
```

### Errors

- `401` — missing/invalid token
- `403` — not admin, or admin without `HOLIDAYS_VIEW`
- `422` — invalid query (e.g., `year` out of range, non-UUID `department_id`)

### Service behavior

- No `department_id` → Prisma `findMany` (see data-model.md § Query Patterns).
- With `department_id` → `$queryRaw` JSONB containment.
- Recurring rows are returned with their stored `date` field; materialization is done only for the employee endpoint and `getHolidayDatesForRange()`.
- `order by date ASC, id ASC` (stable pagination).

---

## POST `/api/v1/admin/holidays` — Create holiday

**Permission:** `HOLIDAYS_CREATE`

### Body (CreateHolidayDto)

```json
{
  "name": "Eid al-Fitr",
  "date": "2025-03-30",
  "end_date": "2025-04-01",
  "description": "Eid al-Fitr — 3 days",
  "type": "religious",
  "is_recurring": false,
  "is_paid": true,
  "departments": null,
  "color": "#3B82F6",
  "is_active": true
}
```

### DTO rules (Zod)

| Field | Rule |
|---|---|
| `name` | required string, `1..255` |
| `date` | required ISO date `YYYY-MM-DD` |
| `end_date` | optional ISO date; if present `>= date` |
| `description` | optional string `≤500` |
| `type` | required enum `public | religious | national | company` |
| `is_recurring` | required boolean |
| `is_paid` | optional boolean, default `true` |
| `departments` | optional `null | UUID[]`; each UUID must exist in `departments` table (service-level check) |
| `color` | optional string, pattern `^#[0-9A-Fa-f]{6}$`, default `#3B82F6` |
| `is_active` | optional boolean, default `true` |

**Additional cross-field refinement:** if `is_recurring = true` AND `end_date` is present, `year(date) === year(end_date)` (see data-model.md Invariants).

### Response — `201 Created`

```json
{
  "status": true,
  "message": "Holiday created successfully",
  "data": { /* HolidayResource */ }
}
```

If a holiday already exists on the same scope (same date + same `departments`-or-null), the response also includes a top-level `warning` field:

```json
{
  "status": true,
  "message": "Holiday created successfully",
  "data": { /* HolidayResource */ },
  "warning": "A holiday already exists for 2025-09-23 with the same scope (company-wide)"
}
```

(Non-blocking — see research.md Decision 8. The field is typed as `warning?: string` on `ApiResponse<T>` in `@hrm/types`.)

### Errors

- `401` / `403` — as above
- `422` — validation errors:
  ```json
  {
    "status": false,
    "message": "Validation failed",
    "errors": {
      "date": ["Required field"],
      "departments.0": ["Department not found"]
    }
  }
  ```

### Service behavior

1. Validate DTO via Zod pipe.
2. If `departments` is a non-null array, verify every UUID exists in the `departments` table — else throw `UnprocessableEntityException` with per-index errors.
3. Transactionally: `INSERT` the holiday row.
4. Scope-duplicate check (non-blocking): after insert, scan for another holiday with the same `date` and same scope (company-wide or same `departments` array); if found, set `meta.warning`.
5. Hydrate departments and return via `HolidayResponseSerializer`.

---

## GET `/api/v1/admin/holidays/:id` — Holiday detail

**Permission:** `HOLIDAYS_VIEW`

### Params

- `id` — UUID

### Response — `200 OK`

```json
{ "status": true, "message": "Holiday retrieved successfully", "data": { /* HolidayResource with hydrated departments */ } }
```

Returns the holiday even if `is_active = false` (per Decision 6).

### Errors

- `401` / `403` — as above
- `404` — holiday not found

---

## PUT `/api/v1/admin/holidays/:id` — Update holiday

**Permission:** `HOLIDAYS_UPDATE`

### Body (UpdateHolidayDto) — all fields optional

Same DTO rules as Create (all optional). `departments` can be `null` (to clear back to company-wide), an array of UUIDs, or omitted (no change). The cross-field refinement on `is_recurring + end_date` still applies to the resulting post-merge state.

### Response — `200 OK`

```json
{ "status": true, "message": "Holiday updated successfully", "data": { /* HolidayResource */ } }
```

### Errors

- `401` / `403` — as above
- `404` — holiday not found
- `422` — validation errors

### Service behavior

1. Load the row by id → throw `NotFoundException` if missing.
2. Merge DTO fields.
3. Re-run cross-field refinement (including `end_date >= date` and recurring-year-spanning).
4. Re-run department existence check if `departments` was supplied.
5. `UPDATE` via Prisma.
6. Hydrate and return.

---

## DELETE `/api/v1/admin/holidays/:id` — Delete holiday

**Permission:** `HOLIDAYS_DELETE`

### Response — `200 OK`

```json
{ "status": true, "message": "Holiday deleted successfully", "data": { "id": "uuid" } }
```

### Errors

- `401` / `403` — as above
- `404` — holiday not found

### Service behavior

Hard delete (no soft-delete column; `is_active` is the soft-deactivate mechanism). Idempotent from the client's perspective only after confirming 404 on repeat.
