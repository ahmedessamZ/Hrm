# Data Model: M029 — Portal Home & Check-in

## No new database tables

This is a frontend-only module. All data comes from existing API endpoints built in M006 (Attendance & Work Plans) and M015 (Analytics).

---

## API shapes consumed (from `@hrm/types`)

### `AttendanceTodayResponse` — `packages/types/src/attendance.ts`
```ts
{
  is_checked_in: boolean;
  check_in_time: string | null;   // 'HH:mm:ss'
  check_out_time: string | null;
  late_minutes: number;
  is_late: boolean;
  working_hours: number | null;
  missing_hours: number | null;
}
```

### `AttendanceDurationResponse`
```ts
{
  is_checked_in: boolean;
  check_in_time: string | null;   // 'HH:mm:ss'
  duration_minutes: number;
  formatted: string;              // 'Xh Ym'
}
```

### `AttendanceResource`
```ts
{
  id: string;
  date: string;                   // 'YYYY-MM-DD'
  check_in_time: string | null;   // ISO timestamp
  check_out_time: string | null;
  working_hours: number | null;
  missing_hours: number | null;
  late_minutes: number;
  is_late: boolean;
  is_manual: boolean;
  notes: string | null;
  created_at: string;
}
```

### `EmployeeMonthlyStatsResponse`
```ts
{
  month: string;                  // 'YYYY-MM'
  total_working_hours: number;
  expected_working_hours: number;
  missing_hours: number;
  total_late_minutes: number;
  late_days_count: number;
  present_days_count: number;
  absent_days_count: number;
}
```

### `EmployeeDashboardData` — `packages/types/src/analytics.ts`
```ts
{
  today_attendance: TodayAttendance;
  pending_requests_count: number;
  next_holiday: NextHoliday | null;
  upcoming_birthday: UpcomingBirthday | null;
  unread_notifications: number;
  balance_summary: BalanceSummaryItem[];
}
```

### `HolidayResource` — `lib/api/portal/holidays.ts` (local type)
```ts
{
  id: string;
  name: string;
  date: string;         // 'YYYY-MM-DD'
  is_recurring: boolean;
  created_at: string;
}
```

---

## New API client addition required

`lib/api/portal/attendance.ts` needs `date_from` / `date_to` params on `portalListAttendance`:

```ts
// Add to existing params object:
date_from?: string;   // 'YYYY-MM-DD'
date_to?: string;     // 'YYYY-MM-DD'
```

`lib/api/portal/profile.ts` (or a new function in attendance.ts) needs:
```ts
export function portalGetDashboard() {
  return apiFetch<ApiResponse<EmployeeDashboardData>>('/employee/dashboard');
}
```

Hook: `usePortalDashboard()` in `usePortalAttendance.ts` (or a new `usePortalDashboard.ts`).
