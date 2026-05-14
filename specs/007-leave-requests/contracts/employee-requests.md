# Employee Self-Service — Contract

**Auth:** `JwtAuthGuard` + `EmployeeGuard`.
**Base path:** `/api/v1/employee`

---

## GET `/api/v1/employee/requests`

List my own requests.

### Query parameters

| Name | Type | Default |
|---|---|---|
| `status` | `pending` \| `approved` \| `rejected` \| `cancelled` \| `escalated` | — |
| `type` | `vacation` \| `attendance` | — |
| `page` | integer >= 1 | `1` |
| `per_page` | 1..100 | `15` |

### 200 Response

```json
{
  "status": true,
  "message": "Requests retrieved",
  "data": [ <RequestListItem>, ... ],
  "meta": { "page": 1, "per_page": 15, "total": 12, "total_pages": 1 }
}
```

---

## POST `/api/v1/employee/requests`

**Content-Type:** `multipart/form-data`

Accepts JSON fields plus optional `attachments[]` file array.

### Body fields (vacation)

| Field | Type | Required | Rules |
|---|---|---|---|
| `type` | `"vacation"` | ✓ | |
| `vacation_type_id` | UUID | ✓ | Must exist, `is_active=true` |
| `reason` | string | ✓ | max 1000 |
| `start_date` | `YYYY-MM-DD` | ✓ | today or after (deployment TZ) |
| `end_date` | `YYYY-MM-DD` | ✓ | >= start_date |
| `attachments[]` | file | ✗ | Max 5 files; each ≤5MB; MIME in { image/jpeg, image/png, application/pdf } |

### Body fields (attendance)

| Field | Type | Required | Rules |
|---|---|---|---|
| `type` | `"attendance"` | ✓ | |
| `attendance_type_id` | UUID | ✓ | Must exist, `is_active=true` |
| `reason` | string | ✓ | max 1000 |
| `request_date` | `YYYY-MM-DD` | ✓ | today or after |
| `start_time` | `HH:mm` | ✓ | |
| `end_time` | `HH:mm` | ✓ | > start_time |
| `attachments[]` | file | ✗ | Same rules as vacation |

### Business validations (service layer)

Executed inside a serializable Prisma transaction. Returns 422 with a specific `message` on any failure.

**Vacation:**
1. Balance check — sufficient `available` in each intersected calendar year (see `days_in_year(Y)` in [spec.md](../spec.md)).
2. Unlock check — `months_since_joining >= vacation_type.unlock_after_months`.
3. Notice check — `start_date - today >= vacation_type.notice_days`.
4. Overlap check — no overlapping approved/pending vacation request for this employee.
5. Non-working-day exclusion — `total_days` after excluding holidays + non-working-days > 0.
6. Per-month cap check — for each intersected month M, existing + requested days ≤ `max_days_per_month`.
7. Per-week cap check — for each intersected ISO week W, existing + requested days ≤ `max_days_per_week`.

**Attendance:**
1. Overlap check — no overlapping approved/pending attendance request for same `request_date` and time window.
2. If `attendance_type.has_limit=true`: monthly count/hours/per-request hour checks.

### 201 Response

```json
{
  "status": true,
  "message": "Request submitted",
  "data": <RequestResource>
}
```

`data.status` and `data.current_stage` reflect the workflow-snapshot outcome (see [spec.md § Approval Flow](../spec.md#approval-flow)).

### Error codes

| Code | Trigger |
|---|---|
| 401 | Unauthenticated |
| 403 | Caller is not an employee |
| 422 | Any validation failure (balance, unlock, notice, overlap, caps, file type/size, count>5) |
| 409 | Transaction serialization failure ("Please retry") |

---

## GET `/api/v1/employee/requests/:id`

Returns full `RequestResource` (incl. `approvals[]`, `attachments[]`).

### Error codes

| Code | Trigger |
|---|---|
| 403 | Request belongs to another employee |
| 404 | Not found |

---

## PUT `/api/v1/employee/requests/:id/cancel`

Cancel own request.

### Allowed source states

- `status='pending'` (any stage)
- `status='escalated'`

### 200 Response

```json
{
  "status": true,
  "message": "Request cancelled",
  "data": <RequestResource>
}
```

### Error codes

| Code | Trigger |
|---|---|
| 403 | Request belongs to another employee |
| 404 | Not found |
| 422 | Status is `approved` / `rejected` / `cancelled` |

---

## GET `/api/v1/employee/balance`

My leave balance per active vacation type, for the current calendar year.

### 200 Response

```json
{
  "status": true,
  "message": "Leave balance retrieved",
  "data": [
    {
      "vacation_type": { "id": "uuid", "name": "Annual Leave" },
      "total": 21,
      "used": 5.0,
      "pending": 3.0,
      "available": 13.0,
      "unlocked": true
    },
    ...
  ]
}
```

- `total` = prorated annual balance for current year (`floor(vacation_type.balance * months_remaining / 12)` for mid-year joiners).
- `used` = sum of `days_in_year(currentYear, req)` across approved requests of this type.
- `pending` = sum of `days_in_year(currentYear, req)` across pending requests.
- `available` = `total - used - pending`, or `0` if not unlocked.
- `unlocked` = `months_since_joining >= vacation_type.unlock_after_months`.
