# M08 Quickstart

**Feature:** M08 — Holiday API
**Date:** 2026-04-21

A runnable guide to verify M08 locally once the implementation lands. Meant for engineers picking up `/speckit-implement` and reviewers spot-checking behavior.

---

## 1. Prerequisites

- PostgreSQL 15 running on `localhost:5432` (DBngin / Postgres.app / `pg_ctl`).
- `apps/api/.env` present with `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `STORAGE_DRIVER=local`, `TZ` (e.g., `Africa/Cairo`).
- Prior modules applied (M01–M07). `pnpm --filter api prisma migrate deploy` up to and including `20260420144929_m07_leave_and_requests`.
- `pnpm install` at monorepo root.

---

## 2. Apply the M08 migration

```bash
pnpm --filter api prisma migrate dev --name m08_holiday_api
```

Verify the `holidays` table and the `holiday_type` enum exist, and the GIN index is present:

```bash
psql "$DATABASE_URL" -c "\d holidays"
psql "$DATABASE_URL" -c "\dT+ holiday_type"
psql "$DATABASE_URL" -c "\di idx_holidays_departments_gin"
```

---

## 3. Seed sample holidays

Use any existing admin-login flow (M02) to obtain an admin session cookie, then:

```bash
# Company-wide recurring holiday
curl -b cookies.txt -X POST http://localhost:3000/api/v1/admin/holidays \
  -H 'content-type: application/json' \
  -d '{
    "name": "New Year",
    "date": "2025-01-01",
    "type": "public",
    "is_recurring": true
  }'

# Multi-day religious holiday, company-wide
curl -b cookies.txt -X POST http://localhost:3000/api/v1/admin/holidays \
  -H 'content-type: application/json' \
  -d '{
    "name": "Eid al-Fitr",
    "date": "2025-03-30",
    "end_date": "2025-04-01",
    "type": "religious",
    "is_recurring": false
  }'

# Engineering-only off-site (one department)
curl -b cookies.txt -X POST http://localhost:3000/api/v1/admin/holidays \
  -H 'content-type: application/json' \
  -d '{
    "name": "Engineering Off-site",
    "date": "2025-06-12",
    "type": "company",
    "is_recurring": false,
    "departments": ["<engineering-dept-uuid>"]
  }'
```

---

## 4. Smoke flows

### 4.1 Admin list + year filtering

```bash
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays?year=2025'
```

Expected: all three seeded holidays returned, paginated with `meta.total = 3`.

```bash
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays?year=2026'
```

Expected: only the recurring "New Year" holiday returned (one-time holidays filtered out).

### 4.2 Admin department filter

```bash
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays?department_id=<engineering-dept-uuid>'
```

Expected: "New Year" (company-wide), "Eid al-Fitr" (company-wide), "Engineering Off-site" (matches department). Three rows.

```bash
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays?department_id=<design-dept-uuid>'
```

Expected: "New Year" and "Eid al-Fitr" only (not the engineering off-site). Two rows.

### 4.3 Admin `include_inactive`

Mark one holiday inactive:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/api/v1/admin/holidays/<holiday-id> \
  -H 'content-type: application/json' \
  -d '{ "is_active": false }'
```

Then:

```bash
# Default — inactive hidden
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays' | jq '.meta.total'

# With include_inactive=true — inactive returned
curl -b cookies.txt 'http://localhost:3000/api/v1/admin/holidays?include_inactive=true' | jq '.meta.total'
```

### 4.4 Employee list + `upcoming`

Obtain an employee session (M02 employee login) whose `department_id` is the engineering dept, then:

```bash
# Full year
curl -b emp_cookies.txt 'http://localhost:3000/api/v1/employee/holidays?year=2025'
```

Expected: three holidays (all three seeded, including the engineering-only one).

```bash
# Only upcoming
curl -b emp_cookies.txt 'http://localhost:3000/api/v1/employee/holidays?upcoming=true'
```

Expected: only holidays whose resolved `date` OR `end_date` is ≥ today (server local date per `TZ`).

### 4.5 Leap-day recurring

Create a recurring Feb 29 holiday:

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/v1/admin/holidays \
  -H 'content-type: application/json' \
  -d '{ "name": "Leap Day", "date": "2024-02-29", "type": "company", "is_recurring": true }'
```

Then as employee:

```bash
curl -b emp_cookies.txt 'http://localhost:3000/api/v1/employee/holidays?year=2025' | jq '.data[] | select(.name=="Leap Day").date'
```

Expected: `"2025-02-28"` (substituted, since 2025 is non-leap).

```bash
curl -b emp_cookies.txt 'http://localhost:3000/api/v1/employee/holidays?year=2028' | jq '.data[] | select(.name=="Leap Day").date'
```

Expected: `"2028-02-29"` (preserved, since 2028 is leap).

### 4.6 M07 integration smoke

With the M08 seeds in place, submit an employee vacation request that spans the multi-day Eid al-Fitr (2025-03-30 → 2025-04-01):

```bash
curl -b emp_cookies.txt -X POST http://localhost:3000/api/v1/employee/requests \
  -H 'content-type: application/json' \
  -d '{
    "vacation_type_id": "<annual-leave-uuid>",
    "start_date": "2025-03-28",
    "end_date": "2025-04-03"
  }'
```

Expected: `total_days` is 4 (not 7) — the three Eid days (Mar 30, Mar 31, Apr 1) are excluded by `PrismaHolidayLookupService`. Weekends may further reduce the count per the employee's work plan (M06).

---

## 5. Service-level unit test checklist (Principle V)

Every branching path in `holiday.service.ts`, `holiday.repository.ts`, and `prisma-holiday-lookup.service.ts` has a Jest test. Minimum coverage checklist:

- **Year filtering**
  - [x] One-time holiday in year → included
  - [x] One-time holiday outside year → excluded
  - [x] Recurring holiday → included regardless of year
  - [x] No `year` param → all returned
- **Feb 29 leap-day**
  - [x] Recurring 2024-02-29 → resolves to 2025-02-28 in a non-leap year
  - [x] Recurring 2024-02-29 → preserved as 2028-02-29 in a leap year
  - [x] Non-recurring 2024-02-29 with `year=2024` → returned as 2024-02-29
- **Multi-day expansion**
  - [x] `end_date` null → single date in `getHolidayDatesForRange()` output
  - [x] `end_date` set → every date from `date` to `end_date` inclusive
  - [x] Window truncation → dates outside `[startDate, endDate]` filtered out
  - [x] Recurring multi-day across years in window → one expansion per matching year
- **Department filtering**
  - [x] `department_id` matches a holiday's array → included
  - [x] `department_id` does not match but `departments` is null → included (company-wide)
  - [x] `department_id` does not match and `departments` is an array excluding it → excluded
- **`is_active`**
  - [x] Default admin list excludes inactive
  - [x] `include_inactive=true` returns both active and inactive
  - [x] Admin detail returns inactive
  - [x] Employee list excludes inactive
  - [x] `getHolidayDatesForRange()` excludes inactive
- **`upcoming`**
  - [x] Past holiday → excluded when `upcoming=true`
  - [x] Future holiday → included
  - [x] In-progress multi-day (today between `date` and `end_date`) → included via `end_date` rule
- **Duplicate warning**
  - [x] Second holiday with same date and same scope → returns with `meta.warning`
  - [x] Second holiday with same date but different scope → no warning
- **Validation failures**
  - [x] `end_date < date` → 422
  - [x] `departments` contains non-existent UUID → 422
  - [x] `is_recurring=true` + `end_date.year != date.year` → 422
  - [x] Invalid hex `color` → 422
- **M07 adapter (`PrismaHolidayLookupService`)**
  - [x] `getHolidayDates(year)` returns ISO-date strings matching the year's materialized dates
  - [x] Multi-day holidays expand correctly in the returned set
  - [x] Inactive holidays excluded
  - [x] Company-wide + all-department holidays included (no department filter applied; see research.md Decision 1 & Deferred item)

---

## 6. Common troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `departments` query returns 0 rows when it should match | GIN index missing or `jsonb_path_ops` operator class unused | Re-run the migration; verify `idx_holidays_departments_gin` exists with `\di+`. |
| Recurring Feb 29 returns nothing in 2025 | Feb 29 materialization skipped | Check `holiday.service.ts` `materializeRecurring` and its `dayjs(…).isLeapYear()` branch. |
| M07 leave calculation still counts holiday days | `LeaveModule` still binds `NoOpHolidayLookupService` | Verify `apps/api/src/leave/leave.module.ts` import + `useClass: PrismaHolidayLookupService`; restart the dev server. |
| Employee endpoint returns an employee's own-department holidays but also another department's | Employee's `departmentId` is null in DB → all department-scoped holidays filtered out correctly; but if the wrong UUID is being resolved, check `@CurrentUser()` → `Employee` lookup. |
| `upcoming=true` filters out a 3-day holiday on its last day | Only `date` was being compared; `end_date >= today` branch missing | See research.md Decision 7 and the implementation of the `upcoming` filter in `holiday.service.ts`. |
