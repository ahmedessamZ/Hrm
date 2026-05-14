# M29 — Portal Home & Check-in

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M28, M06
**Required by:** _(none)_

---

## Spec

The employee portal home page and attendance history. The home screen is the employee's primary daily interaction point featuring a prominent check-in/check-out button, live working duration timer, quick stats (pending requests, leave balance, next holiday), and recent activity. The attendance history page provides a calendar-based heat map visualization and a detailed record list. All data comes from the V1 employee API endpoints built in M06 (Attendance & Work Plans) and M15 (Analytics). This is a PaaS module -- no plan gating, no feature flags.

---

## Scope

### In scope
- Portal home page with check-in/out card, quick stats, and recent activity
- CheckInOutCard: large circular button (green for check-in, red for check-out)
- DurationTimer: live working duration display that polls every 60 seconds
- Quick stat cards: pending requests count, leave balance, next holiday
- Recent activity section showing latest attendance and request events
- Attendance history page with calendar heat map and record list
- Calendar heat map: monthly grid colored by attendance status
- Month selector for navigating attendance history
- Attendance record list with date, check-in time, check-out time, working hours, late minutes
- Monthly attendance stats: total hours, missing hours, late count, present/absent days
- API client functions for employee attendance endpoints
- TanStack Query hooks with polling for live data
- Translation keys for all portal home and attendance UI text

### Out of scope
- Backend API endpoints (built in M06 and M15)
- QR code check-in (M16 -- separate flow)
- GPS/geolocation check-in
- Overtime calculations
- Attendance corrections by employee (admin only)
- Push notifications for check-in reminders

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes employee API from M06 and M15._

---

## API Endpoints (Consumed)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/dashboard` | Personal dashboard summary |
| GET | `/api/v1/employee/attendance/today` | Today's check-in status |
| POST | `/api/v1/employee/attendance/check-in` | Clock in |
| POST | `/api/v1/employee/attendance/check-out` | Clock out |
| GET | `/api/v1/employee/attendance/duration` | Live working duration |
| GET | `/api/v1/employee/attendance` | Attendance history (paginated) |
| GET | `/api/v1/employee/attendance/stats` | Monthly attendance stats |
| GET | `/api/v1/employee/balance` | Leave balance per vacation type |
| GET | `/api/v1/employee/holidays` | Upcoming holidays |

---

## Resource Shapes (Expected from API)

### Employee Dashboard Summary

```json
{
  "today_attendance": {
    "is_checked_in": true,
    "check_in_time": "09:05:00",
    "check_out_time": null,
    "duration_minutes": 240
  },
  "pending_requests_count": 2,
  "next_holiday": {
    "name": "National Day",
    "date": "2025-09-23",
    "days_until": 15
  },
  "unread_notifications": 3,
  "balance_summary": {
    "annual_leave": { "total": 21, "used": 5, "remaining": 16 },
    "sick_leave": { "total": 14, "used": 2, "remaining": 12 }
  }
}
```

### Live Duration

```json
{
  "status": true,
  "data": {
    "duration_minutes": 245,
    "check_in_time": "09:05:00"
  }
}
```

### Attendance Record

```json
{
  "id": "uuid",
  "date": "2025-04-07",
  "check_in_time": "09:05:00",
  "check_out_time": "18:10:00",
  "working_hours": 9.08,
  "missing_hours": 0,
  "late_minutes": 5,
  "is_manual": false,
  "notes": null
}
```

### Monthly Stats

```json
{
  "total_working_hours": 176.5,
  "total_missing_hours": 3.5,
  "late_count": 3,
  "present_days": 22,
  "absent_days": 1,
  "average_check_in": "09:03:00",
  "average_check_out": "18:05:00"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Portal Home | `app/[locale]/portal/(portal)/page.tsx` | `CheckInOutCard`, `QuickStats`, `RecentActivity` |
| Attendance History | `app/[locale]/portal/(portal)/attendance/page.tsx` | `AttendanceCalendar`, `MonthSelector`, `AttendanceList`, `AttendanceStats` |

---

## Component Specifications

### CheckInOutCard.tsx (`components/portal/home/CheckInOutCard.tsx`)
- Prominent card at the top of the home page
- Large circular button (96px diameter, minimum 44px touch target exceeded):
  - Not checked in: green background, "Check In" label with clock-in icon
  - Checked in: red background, "Check Out" label with clock-out icon
- Below button: current status text ("Checked in at 09:05" or "Not checked in yet")
- DurationTimer displayed below status when checked in
- Loading state: button disabled with spinner during API call
- Success: immediate UI update via optimistic mutation + refetch
- Error: toast notification with error message

### DurationTimer.tsx (`components/portal/home/DurationTimer.tsx`)
- Displays working duration as HH:MM format (e.g., "04:15")
- Large font size for readability (text-3xl)
- Polls `GET /api/v1/employee/attendance/duration` every 60 seconds via TanStack Query `refetchInterval`
- Between polls, increments locally every second using `setInterval` for smooth display
- Resets on check-out
- Label: "Working Duration" above the timer

### QuickStats.tsx (`components/portal/home/QuickStats.tsx`)
- Horizontal scroll on mobile, grid on desktop (3 cards)
- Card 1: Pending Requests -- count with FileText icon, tappable (navigates to `/portal/requests`)
- Card 2: Leave Balance -- remaining annual leave days with Calendar icon
- Card 3: Next Holiday -- holiday name and "in X days" with PartyPopper icon
- Each card: minimum 44px tap target, subtle border, icon + label + value
- Loading state: skeleton animation

### RecentActivity.tsx (`components/portal/home/RecentActivity.tsx`)
- Timeline-style list of recent events (last 5)
- Event types: check-in, check-out, request submitted, request approved, request rejected
- Each entry: icon, description text, relative timestamp ("2 hours ago")
- Data composed from today's attendance and recent requests
- "View All" link at bottom navigates to attendance history

### AttendanceCalendar.tsx (`components/portal/attendance/AttendanceCalendar.tsx`)
- Monthly calendar grid (7 columns for days of week)
- Day of week headers respect `first_day_of_week` setting
- Each day cell colored by status:
  - Present (on time): green
  - Present (late): yellow
  - Absent: red
  - Holiday: blue
  - Weekend: gray (muted)
  - Future: no color
- Tapping a day shows that day's attendance detail in a bottom sheet or expandable section
- Current day highlighted with border ring
- MonthSelector above calendar for navigation

### MonthSelector.tsx (`components/portal/attendance/MonthSelector.tsx`)
- Left/right chevron buttons with month/year label centered
- Prevents navigating to future months
- Tapping chevrons loads the selected month's attendance data
- Touch targets: minimum 44px for chevron buttons

### AttendanceList.tsx (`components/portal/attendance/AttendanceList.tsx`)
- List below the calendar showing daily attendance records for selected month
- Each row: date, check-in time, check-out time, working hours, late indicator
- Late entries highlighted with yellow accent and late minutes badge
- Manual entries indicated with small "Manual" badge
- Missing check-out shown as dash with warning icon
- Scrollable list, no pagination (max ~31 records per month)

### AttendanceStats.tsx (`components/portal/attendance/AttendanceStats.tsx`)
- Summary card at top of attendance page (above calendar)
- Grid of 4 mini-stat items:
  - Total Hours: working hours this month
  - Late Count: number of late arrivals
  - Present Days: days present
  - Absent Days: days absent
- Average check-in and check-out times displayed below grid

---

## API Client (`lib/api/portal/attendance.ts`)

```ts
import { apiFetch } from '../client'

export const portalAttendanceApi = {
  dashboard: () =>
    apiFetch<DataResponse<EmployeeDashboard>>('/employee/dashboard'),

  today: () =>
    apiFetch<DataResponse<TodayAttendance>>('/employee/attendance/today'),

  checkIn: () =>
    apiFetch<DataResponse<AttendanceRecord>>('/employee/attendance/check-in', {
      method: 'POST',
    }),

  checkOut: () =>
    apiFetch<DataResponse<AttendanceRecord>>('/employee/attendance/check-out', {
      method: 'POST',
    }),

  duration: () =>
    apiFetch<DataResponse<{ duration_minutes: number; check_in_time: string }>>('/employee/attendance/duration'),

  history: (params?: { month?: string; page?: number; per_page?: number }) =>
    apiFetch<PaginatedResponse<AttendanceRecord>>(`/employee/attendance?${qs(params)}`),

  stats: (params?: { month?: string }) =>
    apiFetch<DataResponse<MonthlyAttendanceStats>>(`/employee/attendance/stats?${qs(params)}`),
}
```

---

## Hooks (`lib/hooks/portal/usePortalAttendance.ts`)

```ts
export function useEmployeeDashboard() {
  return useQuery({
    queryKey: ['portal', 'dashboard'],
    queryFn: portalAttendanceApi.dashboard,
  })
}

export function useTodayAttendance() {
  return useQuery({
    queryKey: ['portal', 'attendance', 'today'],
    queryFn: portalAttendanceApi.today,
  })
}

export function useWorkingDuration() {
  return useQuery({
    queryKey: ['portal', 'attendance', 'duration'],
    queryFn: portalAttendanceApi.duration,
    refetchInterval: 60 * 1000, // poll every 60 seconds
  })
}

export function useCheckIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalAttendanceApi.checkIn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal', 'attendance'] })
      queryClient.invalidateQueries({ queryKey: ['portal', 'dashboard'] })
    },
  })
}

export function useCheckOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalAttendanceApi.checkOut,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal', 'attendance'] })
      queryClient.invalidateQueries({ queryKey: ['portal', 'dashboard'] })
    },
  })
}

export function useAttendanceHistory(month?: string) {
  return useQuery({
    queryKey: ['portal', 'attendance', 'history', month],
    queryFn: () => portalAttendanceApi.history({ month }),
  })
}

export function useAttendanceStats(month?: string) {
  return useQuery({
    queryKey: ['portal', 'attendance', 'stats', month],
    queryFn: () => portalAttendanceApi.stats({ month }),
  })
}
```

---

## Translation Keys

```json
{
  "portalHome": {
    "greeting": "Good {timeOfDay}, {name}",
    "morning": "morning",
    "afternoon": "afternoon",
    "evening": "evening",
    "checkIn": {
      "title": "Attendance",
      "checkInButton": "Check In",
      "checkOutButton": "Check Out",
      "checkedInAt": "Checked in at {time}",
      "notCheckedIn": "Not checked in yet",
      "workingDuration": "Working Duration",
      "checkedOut": "Checked out at {time}",
      "checking": "Processing..."
    },
    "quickStats": {
      "pendingRequests": "Pending Requests",
      "leaveBalance": "Leave Balance",
      "daysRemaining": "{count} days remaining",
      "nextHoliday": "Next Holiday",
      "inDays": "in {count} days",
      "today": "Today",
      "noHolidays": "No upcoming holidays"
    },
    "recentActivity": {
      "title": "Recent Activity",
      "viewAll": "View All",
      "checkedIn": "Checked in",
      "checkedOut": "Checked out",
      "requestSubmitted": "Request submitted",
      "requestApproved": "Request approved",
      "requestRejected": "Request rejected",
      "noActivity": "No recent activity"
    }
  },
  "portalAttendance": {
    "title": "Attendance History",
    "stats": {
      "totalHours": "Total Hours",
      "lateCount": "Late Arrivals",
      "presentDays": "Present Days",
      "absentDays": "Absent Days",
      "avgCheckIn": "Avg. Check-in",
      "avgCheckOut": "Avg. Check-out"
    },
    "calendar": {
      "present": "Present",
      "late": "Late",
      "absent": "Absent",
      "holiday": "Holiday",
      "weekend": "Weekend"
    },
    "list": {
      "date": "Date",
      "checkIn": "Check In",
      "checkOut": "Check Out",
      "workingHours": "Hours",
      "lateMinutes": "Late",
      "manual": "Manual",
      "noCheckOut": "No check-out",
      "noRecords": "No attendance records for this month"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/portal/(portal)/
├── page.tsx                                    # Portal home page
└── attendance/
    └── page.tsx                                # Attendance history page

components/portal/home/
├── CheckInOutCard.tsx                          # Check-in/out button with timer
├── DurationTimer.tsx                           # Live working duration display
├── QuickStats.tsx                              # 3 quick stat cards
└── RecentActivity.tsx                          # Recent event timeline

components/portal/attendance/
├── AttendanceCalendar.tsx                      # Monthly heat map calendar
├── MonthSelector.tsx                           # Month navigation with arrows
├── AttendanceList.tsx                          # Daily record list
└── AttendanceStats.tsx                         # Monthly summary stats

lib/api/portal/attendance.ts                    # Portal attendance API client
lib/hooks/portal/usePortalAttendance.ts         # TanStack Query hooks
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/ui/Card.tsx` | Stat cards, check-in card wrapper |
| `components/ui/Button.tsx` | Check-in/out button, month selector arrows |
| `components/shared/StatusBadge.tsx` | Late indicator badges |
| `components/shared/LoadingSpinner.tsx` | Loading states |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | Attendance types |

---

## Implementation Steps

1. Create `lib/api/portal/attendance.ts` with all employee attendance API functions
2. Create `lib/hooks/portal/usePortalAttendance.ts` with query and mutation hooks
3. Build `CheckInOutCard.tsx` with large button, status text, and loading state
4. Build `DurationTimer.tsx` with polling and local increment between polls
5. Build `QuickStats.tsx` with 3 stat cards and navigation on tap
6. Build `RecentActivity.tsx` with timeline layout
7. Build `AttendanceStats.tsx` with 4 mini-stat grid
8. Build `MonthSelector.tsx` with chevron navigation
9. Build `AttendanceCalendar.tsx` with colored day cells and tap interaction
10. Build `AttendanceList.tsx` with daily records and late indicators
11. Create portal home page composing all home components
12. Create attendance history page composing calendar + list + stats
13. Add all translation keys to `messages/en.json` and `messages/ar.json`
14. Verify 60-second polling for duration timer
15. Verify touch targets are minimum 44px
16. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Portal home page loads with employee dashboard data
- [ ] Check-in button is green and visible when not checked in
- [ ] Tapping check-in calls the API and transitions to checked-in state
- [ ] Check-out button is red and visible when checked in
- [ ] Tapping check-out calls the API and transitions to checked-out state
- [ ] Duration timer displays HH:MM format and increments every second
- [ ] Duration timer polls the API every 60 seconds for accuracy correction
- [ ] Duration timer resets after check-out
- [ ] Quick stats show pending requests count, leave balance, and next holiday
- [ ] Quick stat cards are tappable and navigate to respective pages
- [ ] Recent activity shows last 5 events with relative timestamps
- [ ] Attendance history page shows monthly stats at top
- [ ] Calendar heat map colors days by attendance status (green/yellow/red/blue/gray)
- [ ] Current day has a highlight ring in the calendar
- [ ] Tapping a calendar day shows that day's attendance detail
- [ ] Month selector navigates between months and prevents future months
- [ ] Attendance list shows all records for selected month
- [ ] Late entries have yellow accent and display late minutes
- [ ] Manual entries show "Manual" badge
- [ ] Missing check-out displays warning indicator
- [ ] All touch targets are minimum 44px
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works: calendar day order mirrors, chevrons swap direction
- [ ] Mobile responsive: full-width cards, horizontal scroll for quick stats

---

## Polling Resilience

The `useWorkingDuration` hook tracks consecutive failures. After **3 consecutive polling failures** the hook disables `refetchInterval` and records a `lastSuccessfulAt` timestamp.

Behavior when polling is stopped:
- The `DurationTimer` component renders a **stale-data badge** next to the duration: `"Last updated X min ago"` (uses `formatDateTime(iso, locale)` — see Timezone note below).
- The badge is visually distinct (amber, small text, clock icon).
- The local `setInterval` counter continues to increment the displayed value so the UI does not freeze; it is clearly marked stale.

Resuming polling:
- Clicking/tapping anywhere on the `CheckInOutCard` resets the consecutive-failure counter to 0 and re-enables `refetchInterval: 60 * 1000`.
- On re-enable, an immediate fetch is triggered so the timer syncs from the server before the next 60-second interval.

Implementation note — the failure counter lives in component state (or a ref) co-located with `useWorkingDuration`; it does NOT persist across page reloads.

```ts
// Sketch — useWorkingDuration with resilience
export function useWorkingDuration() {
  const [failCount, setFailCount] = useState(0)
  const [lastSuccessAt, setLastSuccessAt] = useState<Date | null>(null)
  const pollingActive = failCount < 3

  const query = useQuery({
    queryKey: ['portal', 'attendance', 'duration'],
    queryFn: portalAttendanceApi.duration,
    refetchInterval: pollingActive ? 60 * 1000 : false,
    onSuccess: () => { setFailCount(0); setLastSuccessAt(new Date()) },
    onError: () => setFailCount(c => c + 1),
  })

  return { ...query, pollingActive, lastSuccessAt, resumePolling: () => setFailCount(0) }
}
```

---

## Timezone

All displayed times in this module MUST go through `formatDateTime(iso, locale)` (or `formatDate` / `formatTime` where a date-only or time-only display is needed), imported from `lib/date.ts`. This utility reads the M014 company timezone setting so that, for example, an employee in a different system locale sees times in the company's configured timezone.

- **Do not** use `new Date().toLocaleString()` or raw `dayjs()` without the timezone plugin — always use `lib/date.ts` helpers.
- The check-in time shown in `CheckInOutCard` (`"Checked in at 09:05"`) uses `formatTime(iso, locale)`.
- All dates and times in the `AttendanceList` rows use `formatTime` for the time columns and `formatDate` for the date column.
- The stale-data badge in `DurationTimer` uses `formatDateTime(lastSuccessAt.toISOString(), locale)`.

---

## Attendance History Tab Strip

The portal home page gains a **tab strip below the `CheckInOutCard`** providing quick access to attendance history without navigating away. This supplements (and links to) the full Attendance History page.

### Tab Layout

```
[ Today ] [ This Week ] [ This Month ] [ Late ]
```

- Tabs are horizontally scrollable on mobile.
- Active tab: accent underline + bold label.
- Tab touch targets: minimum 44px height.

### Shared Columns (Today / This Week / This Month)

Each tab renders a `DataTable` with the following columns:

| Column | Value | Notes |
|---|---|---|
| Date | `formatDate(record.date, locale)` | e.g., "Mon, 7 Apr" |
| Day | Day-of-week label | Derived from date, translated via i18n |
| Check-in | `formatTime(record.check_in_time, locale)` | Dash if missing |
| Check-out | `formatTime(record.check_out_time, locale)` | Dash + warning icon if missing |
| Hours Worked | `record.working_hours` formatted to 1 decimal | e.g., "8.5h" |
| Status | `StatusBadge` | Present (green), Late (yellow), Absent (red) |

### "Late" Tab

Same columns as above, filtered to records where `record.late_minutes > 0` OR `record.missing_hours > 0`.

Additional filter toggle in the tab header: **"Missing hours only"** (boolean toggle, default off). When on, only records with `record.missing_hours > 0` are shown.

### Data Sources

| Tab | API call | Query key |
|---|---|---|
| Today | `/employee/attendance/today` (already fetched) | `['portal', 'attendance', 'today']` |
| This Week | `/employee/attendance?period=week` | `['portal', 'attendance', 'history', 'week']` |
| This Month | `/employee/attendance?period=month` | `['portal', 'attendance', 'history', 'month']` |
| Late | `/employee/attendance?period=month&filter=late` | `['portal', 'attendance', 'history', 'late']` |

The "Today" tab row count is 1 (or 0). The other tabs display up to 31 rows — no pagination needed at this level.

### New Translation Keys (Tab Strip)

```json
{
  "portalHome": {
    "historyTabs": {
      "today": "Today",
      "thisWeek": "This Week",
      "thisMonth": "This Month",
      "late": "Late",
      "missingHoursOnly": "Missing hours only",
      "dayOfWeek": {
        "mon": "Mon",
        "tue": "Tue",
        "wed": "Wed",
        "thu": "Thu",
        "fri": "Fri",
        "sat": "Sat",
        "sun": "Sun"
      }
    },
    "durationTimer": {
      "staleLabel": "Last updated {time}"
    }
  }
}
```

### New Files (Tab Strip)

```
components/portal/home/
└── AttendanceTabStrip.tsx   # Tab strip + DataTable per tab
```

### New Acceptance Criteria (Tab Strip + Resilience)

- [ ] Tab strip renders below the CheckInOutCard on the home page
- [ ] "Today" tab shows today's single attendance record (or empty state)
- [ ] "This Week" and "This Month" tabs load history for the respective period
- [ ] "Late" tab shows only late/missing records for the current month
- [ ] "Missing hours only" toggle on Late tab further filters to missing-hour records
- [ ] All columns use `lib/date.ts` formatters; times respect the M014 timezone setting
- [ ] Duration timer stops polling after 3 consecutive failures
- [ ] Stale-data badge appears after polling is stopped, showing last-updated time
- [ ] Clicking the CheckInOutCard resumes polling and immediately re-fetches
- [ ] Stale-data badge disappears once polling resumes successfully

---

## Log

| Date | Event | Notes |
|---|---|---|
