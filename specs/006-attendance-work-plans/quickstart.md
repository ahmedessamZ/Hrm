# M06 Quickstart — Attendance & Work Plans

How to bring M06 up locally, smoke-test the happy paths, and verify the audit trail, overnight shift math, and timezone boundaries.

## 1. One-time setup

```bash
# From repo root
pnpm install                                    # installs new dayjs dependency

# Set deployment timezone
echo 'TZ=Africa/Cairo' >> apps/api/.env          # or Asia/Dubai, Asia/Riyadh, etc.

# Apply schema + seed
cd apps/api
pnpm db:migrate   # creates 4 new tables: work_plans, attendances, employee_work_plans, attendance_audits
pnpm db:seed      # seeds attendance.delete permission alongside existing ones
```

Verify the seed added the new permission:

```sql
SELECT key FROM permissions WHERE key LIKE 'attendance.%' ORDER BY key;
-- Expected: attendance.create, attendance.delete, attendance.update, attendance.view, attendance.view-reports
```

## 2. Start the stack

```bash
pnpm dev    # from repo root — Turborepo starts apps/api on :3001
```

## 3. Smoke flow — Admin side

```bash
# 1. Log in as the seeded HR admin
curl -i -X POST http://localhost:3001/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -c cookies.txt \
  -d '{"email":"admin@hrm.local","password":"ChangeMe123!"}'

# 2. Create the default work plan (9am–5pm, Sun–Thu)
curl -s -X POST http://localhost:3001/api/v1/admin/work-plans \
  -b cookies.txt \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Standard Shift",
    "start_time": "09:00",
    "end_time":   "17:00",
    "working_days": ["sunday","monday","tuesday","wednesday","thursday"],
    "grace_period_minutes": 15,
    "is_default": true
  }' | jq

# 3. Create an overnight work plan (22:00–06:00, Sat–Wed)
curl -s -X POST http://localhost:3001/api/v1/admin/work-plans \
  -b cookies.txt \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Night Shift",
    "start_time": "22:00",
    "end_time":   "06:00",
    "working_days": ["saturday","sunday","monday","tuesday","wednesday"],
    "grace_period_minutes": 10,
    "is_default": false
  }' | jq

# 4. Assign an employee to the night shift starting today
EMPLOYEE_ID=$(curl -s -b cookies.txt 'http://localhost:3001/api/v1/admin/employees?per_page=1' | jq -r .data[0].id)
WP_ID=$(curl -s -b cookies.txt 'http://localhost:3001/api/v1/admin/work-plans?per_page=1&search=Night' | jq -r .data[0].id)

curl -s -X POST "http://localhost:3001/api/v1/admin/work-plans/${WP_ID}/assign" \
  -b cookies.txt \
  -H 'Content-Type: application/json' \
  -d "{
    \"employee_ids\": [\"${EMPLOYEE_ID}\"],
    \"effective_from\": \"$(date +%Y-%m-%d)\"
  }" | jq
```

## 4. Smoke flow — Employee side

```bash
# 1. Log in as an employee (seeded one or via admin-created)
curl -i -X POST http://localhost:3001/api/v1/auth/employee/login \
  -H 'Content-Type: application/json' \
  -c emp-cookies.txt \
  -d '{"email":"employee@hrm.local","password":"employeepass"}'

# 2. Today's status (pre-check-in)
curl -s -b emp-cookies.txt http://localhost:3001/api/v1/employee/attendance/today | jq
# { "data": { "is_checked_in": false, ... } }

# 3. Check in
curl -s -X POST -b emp-cookies.txt http://localhost:3001/api/v1/employee/attendance/check-in | jq
# { "data": { "attendance_id": "...", "check_in_time": "09:12:00", "late_minutes": 12, "is_late": true } }

# 4. Poll duration (frontend does this every 60s)
curl -s -b emp-cookies.txt http://localhost:3001/api/v1/employee/attendance/duration | jq
# { "data": { "is_checked_in": true, "duration_minutes": 1, "formatted": "0h 1m" } }

# 5. Try a second check-in → 400
curl -s -X POST -b emp-cookies.txt http://localhost:3001/api/v1/employee/attendance/check-in | jq
# { "status": false, "message": "Already checked in today" }

# 6. Check out
curl -s -X POST -b emp-cookies.txt http://localhost:3001/api/v1/employee/attendance/check-out | jq
# { "data": { "working_hours": 0.03, "missing_hours": 7.97, ... } }
```

## 5. Verify the audit trail (compliance check)

```bash
# Create a manual attendance record for yesterday
ATT_ID=$(curl -s -X POST http://localhost:3001/api/v1/admin/attendance \
  -b cookies.txt \
  -H 'Content-Type: application/json' \
  -d "{
    \"employee_id\": \"${EMPLOYEE_ID}\",
    \"date\": \"$(date -d yesterday +%Y-%m-%d)\",
    \"check_in_time\": \"09:00\",
    \"check_out_time\": \"17:30\"
  }" | jq -r .data.id)

# Edit it
curl -s -X PUT "http://localhost:3001/api/v1/admin/attendance/${ATT_ID}" \
  -b cookies.txt \
  -H 'Content-Type: application/json' \
  -d '{"notes":"Corrected after door-system outage"}' | jq

# Delete it
curl -s -X DELETE "http://localhost:3001/api/v1/admin/attendance/${ATT_ID}" \
  -b cookies.txt | jq

# Verify 3 audit rows in DB
psql $DATABASE_URL -c "SELECT action, created_at FROM attendance_audits ORDER BY created_at DESC LIMIT 5;"
# Expected: delete, update, create (most recent first)
```

## 6. Verify timezone boundaries

With `TZ=Africa/Cairo` (UTC+2/+3 DST-aware):

```bash
# At 23:59 local, check in — the 'date' column should be "today" in Cairo, not UTC
# At 00:01 local, check in — 'date' should be the new calendar day, even though UTC is still the same
```

Integration test in `attendance.service.spec.ts` asserts this by freezing time at crossed-midnight moments with a mocked `time.util.ts`.

## 7. Verify overnight shift math

```bash
# Employee on Night Shift (22:00 in, 06:00 out next day)
# Check in at 22:05
# Check out at 06:10 next day
# working_hours should be 8.08  (485 minutes / 60)
# late_minutes should be 0 (within 10-min grace)
# missing_hours should be 0 (worked past expected 8h)

psql $DATABASE_URL -c "
  SELECT check_in_time, check_out_time, working_hours, late_minutes
  FROM attendances WHERE employee_id='${EMPLOYEE_ID}' ORDER BY date DESC LIMIT 1;
"
```

## 8. Run the unit tests

```bash
cd apps/api
pnpm test -- attendance
pnpm test -- work-plan
```

Expected: all `*.service.spec.ts` passing, covering:
- Check-in: already-checked-in guard, late calc, work-plan resolution (assigned > default), no-plan error
- Check-out: not-checked-in guard, overnight diff, missing_hours clamp ≥ 0
- Monthly stats: day-walk for expected days, plan-switch mid-month, off-day work doesn't reduce missing below 0
- Audit: each admin verb writes one audit row with correct before/after shape
- Work plan: default-swap invariant, delete-protection when assignments exist, overlap-end on assign
