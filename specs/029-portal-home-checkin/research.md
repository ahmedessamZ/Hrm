# Research: M029 — Portal Home & Check-in

## Summary

No external research required. All technology choices are established by the platform constitution and prior modules. The decisions below document resolved questions specific to this module's implementation.

---

## Decision Log

### 1. Duration timer — separate component vs embedded

**Decision**: Embed duration counter in `CheckInOutCard` (already done this way).  
**Rationale**: The timer is only shown inside the card. A separate `DurationTimer.tsx` component would be a pure presentational wrapper with no reuse outside this card. The spec lists it as a separate component, but the existing code correctly inlines it; no refactor warranted.  
**Alternatives considered**: Extracting to `DurationTimer.tsx` — rejected; adds a file for no reuse benefit.

---

### 2. Polling resilience — where does failure state live?

**Decision**: Failure counter and `lastSuccessAt` live in the `usePortalDuration` hook via `useState` + `useRef`. The hook returns `{ pollingActive, lastSuccessAt, resumePolling }` alongside the standard query result.  
**Rationale**: The spec's pseudocode (`§Polling Resilience`) prescribes this approach. TanStack Query v5 provides `meta` callbacks but not built-in consecutive-failure counting; component-local state in the hook is the cleanest option.  
**Alternatives considered**: Zustand store — overkill; this state does not need to persist across page reloads.

---

### 3. `RecentActivity` — data source

**Decision**: Compose from two existing queries: `usePortalToday` (today's check-in/out events) + the first page of `useMyRequests` (from `usePortalLeaves`). The last 5 events are sorted by timestamp descending.  
**Rationale**: No dedicated "activity feed" endpoint exists. The spec says "composed from today's attendance and recent requests" — these two queries are already pre-fetched on the home page.  
**Alternatives considered**: New `/employee/activity` backend endpoint — out of scope (M029 is frontend-only).

---

### 4. `QuickStats` — data sources

| Card | Source | Field |
|---|---|---|
| Pending Requests | `GET /employee/dashboard` → `EmployeeDashboardData.pending_requests_count` | integer |
| Leave Balance | `GET /employee/dashboard` → `EmployeeDashboardData.balance_summary[0]` (first vacation type annual leave) | days remaining |
| Next Holiday | `usePortalUpcomingHolidays` (already fetched by `NextHolidayCard`) | `holiday.name`, days_until computed client-side |

**Decision**: Add `portalGetDashboard()` → `usePortalDashboard()` using `GET /employee/dashboard` (endpoint confirmed in `apps/api/src/analytics/employee-dashboard.controller.ts`).  
**Rationale**: Single API call covers pending requests count and balance summary. Avoids two extra round-trips.

---

### 5. Calendar heat-map — color coding

**Decision**:
- Present on time: `bg-green-100 text-green-800` (dark mode: `dark:bg-green-900/30 dark:text-green-300`)
- Late: `bg-yellow-100 text-yellow-800`
- Absent: `bg-red-100 text-red-800`
- Holiday: `bg-blue-100 text-blue-800`
- Weekend: `bg-muted text-muted-foreground`
- Future: no background, `text-muted-foreground/40`
- Today: add `ring-2 ring-primary` regardless of attendance status

**Rationale**: Matches the spec colour semantics. Tailwind semantic tokens ensure dark-mode compatibility.

---

### 6. Attendance history page — nav access

**Decision**: Add `/portal/attendance` to `portalNavItems.ts` with `Clock` icon and `labelKey: 'attendance'`. The i18n key `portal.nav.attendance` already exists in `messages/en.json` and `messages/ar.json`.  
**Rationale**: The history page needs to be reachable from the sidebar, not just via the "View All" link in the tab strip. The key already exists (set during M028).

---

### 7. `AttendanceList` — period parameter mapping

The `portalListAttendance` API function accepts `is_late` but not a `period` param. The tab strip needs `This Week` and `This Month` views.

**Decision**: Pass date-range params (`date_from`, `date_to`) computed client-side. Add optional `date_from` / `date_to` params to `portalListAttendance`.  
**Rationale**: The backend `GET /employee/attendance` accepts date filters per the M006 spec. The frontend client just needs the params wired.  
**Implementation**: Update `portalListAttendance` signature to accept `date_from?: string; date_to?: string` and pass them through.

---

### 8. `formatTime` — availability in `lib/date.ts`

**Decision**: Confirm `formatTime(isoOrHHMMSS, locale)` exists in `lib/date.ts` before using it in components.  
**Action**: Check at implementation time; add if missing (it's a thin wrapper around `Intl.DateTimeFormat`).
