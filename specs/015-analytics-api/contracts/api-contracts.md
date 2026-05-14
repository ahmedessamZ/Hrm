# M15 Analytics API — API Contracts

## Base URL

`/api/v1`

---

## Admin: GET /api/v1/admin/analytics/overview

### Guards

`JwtAuthGuard` (global APP_GUARD) + `AdminGuard`

### Request

No body. No query parameters.

### Response 200

```json
{
  "status": true,
  "message": "Analytics overview retrieved",
  "data": {
    "headcount": 87,
    "is_working_day": true,
    "active_today": 72,
    "absent_today": 15,
    "pending_requests": 8,
    "open_positions": 4,
    "upcoming_birthdays": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "Sara Ahmed",
        "employee_id": "EMP012",
        "date_of_birth": "1995-04-11",
        "days_until": 3
      }
    ],
    "attendance_rate_this_month": 94.2
  }
}
```

### Field Definitions

| Field | Type | Computation |
|-------|------|-------------|
| `headcount` | number | COUNT employees WHERE status = 'active' |
| `is_working_day` | boolean | today in default work plan's `working_days` AND not in holidays |
| `active_today` | number | COUNT DISTINCT employees with an attendance record for today |
| `absent_today` | number | `headcount - active_today` when `is_working_day = true`; `0` otherwise |
| `pending_requests` | number | COUNT requests WHERE status = 'pending' |
| `open_positions` | number | COUNT job_openings WHERE status = 'open' AND deleted_at IS NULL |
| `upcoming_birthdays` | array | Active employees with birthday in next 7 days, sorted by days_until ASC, max 10 |
| `attendance_rate_this_month` | number | `(check-ins_this_month / (working_days_elapsed * headcount)) * 100`, 1 decimal |

### upcoming_birthdays item shape

| Field | Type |
|-------|------|
| `id` | string (UUID) |
| `name` | string |
| `employee_id` | string (e.g. "EMP012") |
| `date_of_birth` | string (YYYY-MM-DD) |
| `days_until` | number (0–6) |

### Error Responses

| Status | Condition |
|--------|-----------|
| 401 | No valid JWT |
| 403 | Authenticated user is not an Admin |

---

## Employee: GET /api/v1/employee/dashboard

### Guards

`JwtAuthGuard` (global APP_GUARD) + `EmployeeGuard`

### Request

No body. No query parameters. Auth employee ID extracted from JWT via `@CurrentUser()`.

### Response 200

```json
{
  "status": true,
  "message": "Dashboard summary retrieved",
  "data": {
    "today_attendance": {
      "is_checked_in": true,
      "check_in_time": "09:05:00",
      "check_out_time": null,
      "duration_minutes": 240
    },
    "pending_requests_count": 2,
    "next_holiday": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "National Day",
      "date": "2026-04-22",
      "days_until": 17
    },
    "upcoming_birthday": {
      "date_of_birth": "1990-05-15",
      "days_until": 40
    },
    "unread_notifications": 3,
    "balance_summary": [
      {
        "leave_type": "Annual Leave",
        "total": 21,
        "used": 5,
        "pending": 3,
        "available": 13
      }
    ]
  }
}
```

### Field Definitions

| Field | Type | Computation |
|-------|------|-------------|
| `today_attendance` | object | Today's attendance for auth employee; null fields when not checked in |
| `pending_requests_count` | number | COUNT requests WHERE employee_id = auth AND status = 'pending' |
| `next_holiday` | object \| null | Next holiday with date >= today AND is_active = true, sorted by date ASC, LIMIT 1 |
| `upcoming_birthday` | object \| null | Own birthday if within next 30 days; null otherwise |
| `unread_notifications` | number | COUNT notification_reads WHERE employee_id = auth AND read_at IS NULL |
| `balance_summary` | array | Per-VacationType balance from BalanceService.calculateForYear(); empty array if no types |

### today_attendance shape (not checked in)

```json
{
  "is_checked_in": false,
  "check_in_time": null,
  "check_out_time": null,
  "duration_minutes": null
}
```

### today_attendance shape (checked in, not out)

```json
{
  "is_checked_in": true,
  "check_in_time": "09:05:00",
  "check_out_time": null,
  "duration_minutes": 183
}
```

`duration_minutes` is live: `Math.floor((now - checkInTime) / 60000)`.

### next_holiday shape (null when no holidays)

`"next_holiday": null`

### upcoming_birthday shape (null when > 30 days away)

`"upcoming_birthday": null`

### balance_summary item shape

| Field | Type |
|-------|------|
| `leave_type` | string (VacationType.name) |
| `total` | number |
| `used` | number |
| `pending` | number |
| `available` | number |

### Error Responses

| Status | Condition |
|--------|-----------|
| 401 | No valid JWT |
| 403 | Authenticated user is not an Employee |
