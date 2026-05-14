# UI Contracts: M029 — Portal Home & Check-in

## Component Props

### `CheckInOutCard` (enhancement — no new props)
Existing component. Enhancement adds:
- Internal `failCount` ref counting consecutive `usePortalDuration` failures
- `staleLabel` badge visible when `failCount >= 3`
- Tap anywhere on card → calls `resumePolling()` → resets `failCount` to 0

---

### `QuickStats`
```ts
// No props — fetches from usePortalDashboard() and usePortalUpcomingHolidays() internally
export function QuickStats(): JSX.Element
```

**Behaviour**:
- Renders 3 cards in a horizontal scroll container (mobile) / 3-column grid (lg+)
- Card 1 — Pending Requests: `dashboard.pending_requests_count`, `FileText` icon, links to `/portal/requests`
- Card 2 — Leave Balance: first entry of `dashboard.balance_summary` (annual leave), `Calendar` icon
- Card 3 — Next Holiday: nearest upcoming holiday name + days until, `PartyPopper` icon; hidden if none within 30 days
- Loading state: 3 skeleton cards

---

### `RecentActivity`
```ts
// No props — fetches internally
export function RecentActivity(): JSX.Element
```

**Behaviour**:
- Shows last 5 events, sorted by timestamp descending
- Sources: today attendance (check-in / check-out events) + first page of `useMyRequests` (submitted / approved / rejected)
- Each entry: icon (colour-coded), description text (translated), relative time string
- "View All" link → `/portal/attendance`
- Empty state: "No recent activity"

---

### `AttendanceStats`
```ts
interface AttendanceStatsProps {
  month: string;  // 'YYYY-MM'
}
export function AttendanceStats({ month }: AttendanceStatsProps): JSX.Element
```

**Behaviour**:
- 4-cell grid: Total Hours, Late Arrivals, Present Days, Absent Days
- Below grid: Avg. Check-in / Avg. Check-out (from `average_check_in_time` if backend provides it; else omit)
- Loading: skeleton grid
- Uses `usePortalStats(month)`

---

### `MonthSelector`
```ts
interface MonthSelectorProps {
  month: string;            // 'YYYY-MM' — controlled
  onChange: (m: string) => void;
  maxMonth?: string;        // default: current month (prevent future navigation)
}
export function MonthSelector({ month, onChange, maxMonth }: MonthSelectorProps): JSX.Element
```

**Behaviour**:
- Centered label: `formatDate(firstDayOfMonth, locale, { month: 'long', year: 'numeric' })`
- Prev chevron disabled when at earliest sensible month (12 months back)
- Next chevron disabled when `month >= maxMonth`
- Both chevrons: minimum 44×44 px touch target
- RTL: chevrons swap via `rtl:rotate-180`

---

### `AttendanceCalendar`
```ts
interface AttendanceCalendarProps {
  month: string;                        // 'YYYY-MM'
  records: AttendanceResource[];
  holidays: HolidayResource[];
  onDaySelect?: (date: string) => void; // 'YYYY-MM-DD'
  selectedDate?: string;
}
export function AttendanceCalendar(props: AttendanceCalendarProps): JSX.Element
```

**Behaviour**:
- 7-column grid; day-of-week headers from i18n (`portalHome.historyTabs.dayOfWeek.*`)
- Day status priority: holiday > absent (no record) > is_late > present > weekend > future
- Current day: `ring-2 ring-primary`
- Selected day: `ring-2 ring-accent-foreground`
- Clicking a day calls `onDaySelect` (parent controls which day's detail to show)

---

### `AttendanceList`
```ts
interface AttendanceListProps {
  records: AttendanceResource[];
  isLoading?: boolean;
  selectedDate?: string;        // highlights matching row
}
export function AttendanceList({ records, isLoading, selectedDate }: AttendanceListProps): JSX.Element
```

**Behaviour**:
- Columns: Date, Day-of-week, Check-in, Check-out, Hours, Status badge
- Late rows: `bg-yellow-50 dark:bg-yellow-900/10` + late-minutes badge
- Manual entries: `Manual` badge (`is_manual === true`)
- Missing check-out: dash + `AlertTriangle` icon in check-out cell
- Empty state: "No attendance records for this month"
- All times via `formatTime(iso, locale)` from `lib/date.ts`

---

## Page Contracts

### Portal Home Page (`/portal`)
**Render order** (top → bottom):
1. `CheckInOutCard` (full width)
2. `TodayStatsBand` (full width)
3. `QuickStats` (full width, horizontal scroll mobile / 3-col grid desktop)
4. `RecentActivity` (full width)
5. `NextHolidayCard` (full width, hidden when no upcoming holiday in 30 days)
6. `AttendanceHistoryTable` (tab strip — Today / This Week / This Month / Late)

### Attendance History Page (`/portal/attendance`)
**Render order**:
1. Page title + `MonthSelector` (sticky top, or inline)
2. `AttendanceStats` (month = selected month)
3. `AttendanceCalendar` (month = selected month, synced with `AttendanceList` selected day)
4. `AttendanceList` (month = selected month, scrollable)

Default month: current month. Navigating months re-fetches stats + records.
