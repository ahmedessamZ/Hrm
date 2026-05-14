# M15 Analytics API — Data Model

## No New Tables

M15 creates zero new Prisma models and zero new migrations. All data is computed via queries across existing tables.

---

## Tables Read

### `employees` (M04)

| Column | Use |
|--------|-----|
| `status` | Filter `= 'active'` for headcount, upcoming_birthdays |
| `date_of_birth` | Month/day extraction for birthday queries |
| `employee_id` | Returned in upcoming_birthdays response |
| `name` | Returned in upcoming_birthdays response |
| `id` | Primary key for all employee joins |

### `attendances` (M06)

| Column | Use |
|--------|-----|
| `employee_id` | Filter by auth employee (dashboard) |
| `date` | Filter by today / this month |
| `check_in_time` | Returned in today_attendance; used for duration_minutes calculation |
| `check_out_time` | Returned in today_attendance (nullable); duration reference |

Unique constraint `(employee_id, date)` ensures at most one attendance record per employee per day — used in `findUnique({ where: { employeeId_date: { ... } } })`.

### `work_plans` (M06)

| Column | Use |
|--------|-----|
| `is_default` | Filter `= true` to find the company default work plan |
| `is_active` | Filter `= true` |
| `working_days` | JSON array of weekday names (e.g., `["monday","tuesday",...]`) — basis for working-day computation |

### `holidays` (M08)

Accessed indirectly via `HolidayService.getHolidayDatesForRange(start, end)`.

| Column | Use |
|--------|-----|
| `date` | Start of holiday (and recurring year anchor) |
| `end_date` | Multi-day holiday expansion |
| `is_active` | Only active holidays exclude working days |
| `is_recurring` | Determines year materialization |
| `departments` | Not used by analytics (company-wide, no dept filter) |

### `leave_requests` / `requests` (M07)

| Column | Use |
|--------|-----|
| `status` | Filter `= 'pending'` for pending_requests (admin); and `pending \| escalated \| approved` for balance_summary |
| `employee_id` | Filter by auth employee |
| `type` | Filter `= 'vacation'` for balance_summary computation |
| `vacation_type_id` | Group balances by vacation type |
| `start_date`, `end_date` | Date range for balance_summary working-day counts |

Accessed indirectly via `BalanceService.calculateForYear()`.

### `vacation_types` (M07)

| Column | Use |
|--------|-----|
| `id` | Iterate all active types for balance_summary |
| `name` | Returned as `leave_type` in balance_summary |
| `balance` | Base total days (with proration by join date) |
| `is_active` | Filter `= true` |
| `unlock_after_months` | BalanceService determines if type is unlocked |

Accessed indirectly via `BalanceService.calculateForYear()`.

### `job_openings` (M09)

| Column | Use |
|--------|-----|
| `status` | Filter `= 'open'` for open_positions count |
| `deleted_at` | Filter `= null` to exclude soft-deleted |

### `notification_reads` (M13)

| Column | Use |
|--------|-----|
| `employee_id` | Filter by auth employee |
| `read_at` | Filter `= null` for unread count |

---

## Computed Fields (no DB column)

| Field | Source |
|-------|--------|
| `is_working_day` | `work_plans.working_days` + `holidays` table |
| `absent_today` | `headcount - active_today` when `is_working_day = true` |
| `attendance_rate_this_month` | `(check-ins this month / (working_days_elapsed * headcount)) * 100` |
| `days_until` | Current date diff against birthday/holiday date (JS computation) |
| `duration_minutes` | `(checkOutTime ?? now) - checkInTime` in minutes |
| `available` | `total - used - pending` from BalanceService |
