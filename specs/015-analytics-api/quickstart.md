# M15 Analytics API — Quickstart

## Prerequisites

- M04 (Employee API) ✅ complete
- M06 (Attendance & Work Plans) ✅ complete
- M07 (Leave & Request API) ✅ complete
- M08 (Holiday API) ✅ complete
- M13 (Notification API) ✅ complete

No new database migrations required. M15 only reads from existing tables.

## Test the endpoints

```bash
# Admin overview (requires admin JWT cookie)
curl -b 'hrm_access_token=<admin_token>' \
  http://localhost:3000/api/v1/admin/analytics/overview

# Employee dashboard (requires employee JWT cookie)
curl -b 'hrm_access_token=<employee_token>' \
  http://localhost:3000/api/v1/employee/dashboard
```

## What to check manually

1. **is_working_day = true** on a weekday with no holidays configured
2. **is_working_day = false** on a weekend or when a holiday exists for today
3. **absent_today = 0** when today is not a working day
4. **attendance_rate_this_month = 0** on the 1st day of a month
5. **upcoming_birthdays** — verify year-end rollover (test near Dec 31)
6. **balance_summary** — compare with M07's `/api/v1/employee/leave/balance` response
7. **next_holiday = null** when no future holidays exist
8. **upcoming_birthday = null** when employee birthday > 30 days away
