# M15 — Analytics API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04, M06, M07
**Required by:** M27
**Plan gate:** all

---

## Clarifications

### Session 2026-04-27

- Q: How should `balance_summary` `total` per leave type per employee be sourced? → A: A dedicated per-employee `leave_balances` table is the source of truth. **Note for planner:** this table does not currently exist in the schema — M07 computes balances dynamically from `VacationType.balance` + `Request` rows. The planner must resolve whether to create this table in M15, back-fill it from M07, or fall back to dynamic computation if the table is absent.
- Q: How should "working days elapsed this month" be counted for `attendance_rate_this_month`? → A: Option B Extended — use the default work plan (`is_default = true`) `working_days` JSON config as the base, then subtract any dates present in the `holidays` table (M08) where `is_active = true`. A day is a working day if it falls on a weekday defined in the default work plan AND is not a recorded holiday. The existing M08 `holidays` table (types: public, religious, national, company) covers all holiday types — no new tables required.
- Q: Should `absent_today` return 0 on weekends/holidays, or always equal `headcount - active_today`? → A: Option B — return 0 when today is not a working day (same B+ logic: default work plan + holidays table). Also add `is_working_day: boolean` to the admin overview response so the frontend can suppress the absent count when it is false.
- Q: Should `upcoming_birthdays` include only active employees or all non-deleted employees? → A: Active employees only (`status = active`).
- Q: For `next_holiday`, how should multi-day holidays be handled? → A: Always query `WHERE date >= today ORDER BY date ASC LIMIT 1` — use the start date as the reference. Holidays already in progress are included if their start date is today.

### Session 2026-04-27 (Planning Follow-up)

- Q: Q1 above specified a dedicated `leave_balances` table as the source for `balance_summary`. That table does not exist in the schema — should M15 create it or fall back to dynamic computation? → A: Fall back to dynamic computation using M07's `BalanceService.calculateForYear(employeeId, vacationTypeId, year)`. Creating a new table is out of scope for a read-only analytics module. The spec note "No dedicated database table" takes precedence. This deviation from Q1 is recorded here per Principle II.

---

## Spec

Aggregation-based analytics API serving both the HR Admin Dashboard overview and the Employee Portal home screen. No dedicated database table — all data is computed via queries across existing tables (employees, attendances, requests, vacation_types, holidays, work_plans, job_openings, notification_reads). The admin overview provides company-wide metrics. The employee dashboard provides personalized data. All edge cases (no data, no holidays, no recruitment records) are handled gracefully with zero/null fallbacks. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Scope

### In scope
- Admin: company-wide overview stats (headcount, active_today, absent_today, pending_requests, open_positions, upcoming_birthdays, attendance_rate_this_month)
- Employee: personal dashboard summary (today_attendance, pending_requests_count, next_holiday, upcoming_birthday, unread_notifications, balance_summary)
- Efficient aggregation queries (COUNT, SUM, date-based filtering)
- Edge case handling: no data, no holidays, no recruitment records

### Out of scope
- Exportable reports (Excel/CSV) — future module
- Attendance reports per employee/department with date ranges
- Leave usage reports per type
- Recruitment funnel analytics
- Historical trend charts data (time-series)
- Caching layer (can be added later for performance)
- Department-level breakdowns

---

## Database Tables

| Table | Action | Key Columns |
|---|---|---|
| — | — | No own tables. Reads from: `employees`, `attendances`, `requests`, `vacation_types`, `holidays`, `job_openings`, `notification_reads`, `work_plans` |

---

## API Endpoints

### Admin Endpoint (guards: `JwtAuthGuard`, `AdminGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/analytics/overview` | Company-wide dashboard stats |

### Employee Endpoint (guards: `JwtAuthGuard`, `EmployeeGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/dashboard` | Personal dashboard summary |

---

## Resource Shapes

### Admin Analytics Overview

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

#### Admin Field Definitions

| Field | Computation |
|---|---|
| `headcount` | Count of employees where `status = active` |
| `is_working_day` | `true` if today is a working day per the default work plan AND not a recorded holiday (`holidays` table, `is_active = true`). `false` on weekends and holidays. |
| `active_today` | Count of employees with an attendance check-in record for today |
| `absent_today` | `headcount - active_today` when `is_working_day = true`; returns `0` when `is_working_day = false` |
| `pending_requests` | Count of leave_requests where `status = pending` |
| `open_positions` | Count of job_openings where `status = open`. Returns 0 if recruitment table has no records. |
| `upcoming_birthdays` | Active employees (`status = active`) with birthdays in the next 7 days, ordered by soonest. Uses month/day comparison ignoring year. Max 10 results. |
| `attendance_rate_this_month` | `(total unique employee check-ins this month / (working days elapsed this month * headcount)) * 100`, rounded to 1 decimal. Returns 0 if no working days have elapsed. Working days elapsed = days this month that (a) fall on a weekday in the default work plan's `working_days` config AND (b) are not in the `holidays` table where `is_active = true`. |

### Employee Dashboard Summary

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
      },
      {
        "leave_type": "Sick Leave",
        "total": 12,
        "used": 3,
        "pending": 0,
        "available": 9
      }
    ]
  }
}
```

#### Employee Field Definitions

| Field | Computation |
|---|---|
| `today_attendance` | Today's attendance record for authenticated employee. If checked in: includes `check_in_time`, `check_out_time` (null if not checked out), `duration_minutes` (live calculation). If not checked in: `is_checked_in = false`, all other fields null. |
| `pending_requests_count` | Count of leave_requests where `employee_id = auth user` AND `status = pending` |
| `next_holiday` | Next holiday from `holidays` table where `date >= today` AND `is_active = true`, ordered by date ASC, LIMIT 1. Always uses start date as reference — multi-day holidays in progress are included. Returns null if no upcoming holidays. |
| `upcoming_birthday` | Employee's own birthday if within the next 30 days (month/day comparison). Returns null if not within 30 days. |
| `unread_notifications` | Count of notification_reads where `employee_id = auth user` AND `read_at IS NULL` |
| `balance_summary` | For each leave type: read from a dedicated per-employee `leave_balances` table (`total`, `used`, `pending`); `available = total - used - pending`. Returns empty array if no leave types configured or no balance records exist for the employee. |

---

## Validation Rules

No request body for either endpoint. Both are GET-only aggregation endpoints with no query parameters.

---

## Edge Case Handling

| Scenario | Behavior |
|---|---|
| No employees exist | `headcount = 0`, `active_today = 0`, `absent_today = 0`, `upcoming_birthdays = []` |
| No attendance records today (working day) | `active_today = 0`, `absent_today = headcount`, `is_working_day = true` |
| Today is a weekend or holiday | `is_working_day = false`, `absent_today = 0` (`active_today` still reflects actual check-ins if any exist) |
| No pending requests | `pending_requests = 0` |
| No job openings table/records | `open_positions = 0` |
| No holidays configured | `next_holiday = null` |
| Employee birthday not in next 30 days | `upcoming_birthday = null` |
| Employee birthday is today | `days_until = 0`, `upcoming_birthday` is returned (0 is within the 30-day window) |
| No leave types configured | `balance_summary = []` |
| No notification_reads records | `unread_notifications = 0` |
| First day of month (no working days elapsed) | `attendance_rate_this_month = 0` |
| Employee not checked in today | `today_attendance.is_checked_in = false`, all fields null |

---

## Frontend Pages

> Frontend is covered in M27 (Settings & Analytics Pages) and the portal home module. This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/analytics/analytics.module.ts
src/analytics/analytics.service.ts
src/analytics/employee-dashboard.service.ts
src/analytics/analytics.controller.ts            — Admin route
src/analytics/employee-dashboard.controller.ts   — Employee route
src/analytics/entities/admin-overview.entity.ts
src/analytics/entities/employee-dashboard.entity.ts
src/analytics/analytics.service.spec.ts
src/analytics/employee-dashboard.service.spec.ts
src/analytics/analytics.controller.spec.ts
src/analytics/employee-dashboard.controller.spec.ts
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for all endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard |
| `src/common/guards/employee.guard.ts` | Employee guard |
| `src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` |
| `prisma/schema.prisma` | Read from existing models (no new tables) |

---

## Implementation Steps

1. Create `AnalyticsService` with methods for each admin metric
2. Implement `getHeadcount()`: count active employees
3. Implement `getActiveToday()`: count employees with attendance for today
4. Implement `getPendingRequests()`: count pending leave requests
5. Implement `getOpenPositions()`: count open job openings (graceful if table empty)
6. Implement `getUpcomingBirthdays()`: query by month/day in next 7 days, handle year-end rollover
7. Implement `getAttendanceRateThisMonth()`: calculate based on working days and unique check-ins
8. Create `EmployeeDashboardService` with methods for each employee metric
9. Implement `getTodayAttendance(employeeId)`: find today's record, calculate live duration
10. Implement `getPendingRequestsCount(employeeId)`: count pending leave requests
11. Implement `getNextHoliday()`: find nearest future holiday
12. Implement `getUpcomingBirthday(employee)`: check if birthday is within 30 days
13. Implement `getUnreadNotifications(employeeId)`: count unread notification_reads
14. Implement `getBalanceSummary(employeeId)`: aggregate leave balances per type
15. Create `AnalyticsController` (admin) — single GET endpoint returning all metrics
16. Create `EmployeeDashboardController` (employee) — single GET endpoint returning all metrics
17. Create `AnalyticsModule` with controllers and services
18. Register module in `AppModule`
19. Write unit tests with seeded data verifying correct aggregations for each metric
20. Write e2e tests for both endpoints: correct data, edge cases, 401, 403

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/analytics/overview` returns all admin metrics in correct format
- [ ] `headcount` matches count of employees with `status = active`
- [ ] `active_today` matches employees with attendance check-in for today
- [ ] `absent_today` equals `headcount - active_today`
- [ ] `pending_requests` counts all pending leave requests
- [ ] `open_positions` returns count of open job openings, or 0 if none exist
- [ ] `upcoming_birthdays` returns employees with birthdays in next 7 days, sorted by soonest
- [ ] `upcoming_birthdays` handles year-end rollover (December birthdays when current month is late December)
- [ ] `upcoming_birthdays` returns max 10 results
- [ ] `attendance_rate_this_month` calculates correctly, rounded to 1 decimal
- [ ] `attendance_rate_this_month` returns 0 when no working days have elapsed
- [ ] `GET /api/v1/employee/dashboard` returns all employee metrics for authenticated user
- [ ] `today_attendance` shows `is_checked_in = true` with live `duration_minutes` when checked in
- [ ] `today_attendance` shows `is_checked_in = false` when not checked in today
- [ ] `pending_requests_count` counts only the authenticated employee's pending requests
- [ ] `next_holiday` returns the soonest upcoming holiday, or null if none
- [ ] `upcoming_birthday` returns birthday info if within 30 days, or null
- [ ] `unread_notifications` returns correct count of unread notification_reads
- [ ] `balance_summary` returns correct available balance: `total - used - pending`
- [ ] `balance_summary` returns empty array when no leave types configured
- [ ] All edge cases return graceful defaults (0, null, empty array) instead of errors
- [ ] Queries use efficient aggregations (no N+1 queries)
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoint return 403
- [ ] Non-employee requests to employee endpoint return 403
- [ ] Both endpoints return `{ status: true, message, data }` format
- [ ] All endpoints have unit and e2e tests covering: success with data, success with no data (edge cases), 401, 403

---

## Planned Enhancements

The endpoints below are **not in scope for the initial M15 implementation**. They are documented here so the architecture (no dedicated analytics tables, query-only aggregation) is designed to accommodate them without a breaking refactor.

### Attendance Time-Series

```
GET /api/v1/admin/analytics/attendance/series
    ?period=daily|weekly|monthly
    &start=YYYY-MM-DD
    &end=YYYY-MM-DD
```

**Guards:** `JwtAuthGuard`, `AdminGuard`

**Response shape:**

```json
{
  "status": true,
  "message": "Attendance series retrieved",
  "data": [
    { "date": "2026-05-01", "present": 72, "absent": 15, "late": 8 },
    { "date": "2026-05-02", "present": 68, "absent": 19, "late": 5 }
  ]
}
```

**Field definitions:**

| Response field | Computation |
|---|---|
| `date` | The bucket label. Format: `YYYY-MM-DD` for `daily`; ISO week start (`YYYY-Www`) for `weekly`; `YYYY-MM` for `monthly`. |
| `present` | Distinct employees with at least one check-in record whose `check_in` falls inside the bucket. |
| `absent` | Active headcount at query time minus `present`, but only for buckets that are working days (per default work plan + holidays table). Non-working-day buckets: `absent = 0`. |
| `late` | Employees whose `check_in` time exceeds the work plan's `start_time` threshold on that day. Requires the default work plan to have a `start_time` defined. Returns 0 if undefined. |

**Validation:**
- `period` is required; must be one of `daily`, `weekly`, `monthly`.
- `start` and `end` are required ISO date strings.
- `end` must be >= `start`.
- Maximum range: 365 days for `daily`; 104 weeks for `weekly`; 24 months for `monthly`. Returns 400 if exceeded.

**Edge cases:**
- Dates in the range with no attendance records return `{ date, present: 0, absent: <headcount>, late: 0 }` if it was a working day, or `{ date, present: 0, absent: 0, late: 0 }` if it was not.
- Future dates are included in the range but return zeros.

---

### Leave Requests Time-Series

```
GET /api/v1/admin/analytics/requests/series
    ?period=monthly
    &start=YYYY-MM-DD
    &end=YYYY-MM-DD
```

**Guards:** `JwtAuthGuard`, `AdminGuard`

**Response shape:**

```json
{
  "status": true,
  "message": "Requests series retrieved",
  "data": [
    {
      "month": "2026-03",
      "vacation": 18,
      "attendance": 7,
      "approved_rate": 88.9
    },
    {
      "month": "2026-04",
      "vacation": 22,
      "attendance": 5,
      "approved_rate": 92.6
    }
  ]
}
```

**Field definitions:**

| Response field | Computation |
|---|---|
| `month` | Bucket label in `YYYY-MM` format. Bucketed by the request's `created_at`. |
| `vacation` | Count of requests with `type = 'vacation'` (or the equivalent leave-type category) created in the bucket, regardless of status. |
| `attendance` | Count of requests with `type = 'attendance_correction'` (or equivalent) created in the bucket, regardless of status. |
| `approved_rate` | `(approved requests / total requests) * 100`, rounded to 1 decimal. `0` if no requests in the bucket. |

**Validation:**
- `period` is accepted but only `monthly` is implemented in v1; pass `400` with a clear message if `daily` or `weekly` is requested.
- `start` and `end` are required.
- Maximum range: 24 months.

**Edge cases:**
- Months with no requests return `{ month, vacation: 0, attendance: 0, approved_rate: 0 }`.
- Cancelled requests are excluded from `approved_rate` denominator (only `approved` + `rejected` count).

---

### Implementation Notes for Future Developer

- Both endpoints read from existing `attendances` and `requests` tables — no new tables.
- Use Prisma `groupBy` or raw `DATE_TRUNC` queries for bucketing. Prisma's `groupBy` supports `_count` but not arbitrary date truncation; a `$queryRaw` with parameterised inputs is acceptable for the date-bucketing step only.
- Add `GET /api/v1/admin/analytics/attendance/series` and `GET /api/v1/admin/analytics/requests/series` to `AnalyticsController` — no new controller needed.
- Add corresponding i18n keys `analytics.attendance_series_retrieved` and `analytics.requests_series_retrieved` to both `en` and `ar` namespaces.
- Add E2E tests covering: correct bucketing for each `period`, empty-range edge case, validation errors (out-of-range dates, unsupported period), 401, 403.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Spec enhanced | Added "Planned Enhancement" section documenting two future time-series endpoints: `GET /admin/analytics/attendance/series` and `GET /admin/analytics/requests/series` — with field definitions, validation rules, edge cases, and implementation notes. No code written yet; deferred until frontend charts are built. |
