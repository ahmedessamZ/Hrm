# Tasks: M029 — Portal Home & Check-in

**Input**: `specs/029-portal-home-checkin/` — plan.md, spec.md, research.md, data-model.md, contracts/ui-contracts.md  
**Branch**: `029-portal-home-checkin`

> **⚠️ ALREADY BUILT** — significant work landed in a prior session. Tasks below skip recreating files that exist. See plan.md "Existing Code to Reuse" for the full inventory of done work.

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Parallelizable — different files, no dependency on other in-progress tasks
- **[Story]**: Maps to user story (US1–US4)

---

## Phase 1: Foundational (Blocking Prerequisites)

**Purpose**: API and i18n additions that every user story depends on.  
**⚠️ CRITICAL**: All stories depend on T001–T004 being complete.

- [X] T001 Add `date_from?: string` and `date_to?: string` params to `portalListAttendance()` in `apps/web/lib/api/portal/attendance.ts` — needed by tab strip week/month queries and history page
- [X] T002 [P] Add `portalGetDashboard()` function to `apps/web/lib/api/portal/attendance.ts` calling `GET /employee/dashboard` returning `ApiResponse<EmployeeDashboardData>` — needed by QuickStats
- [X] T003 [P] Add `usePortalDashboard()` hook to `apps/web/lib/hooks/portal/usePortalAttendance.ts` using `portalGetDashboard`, queryKey `['portal', 'dashboard']`, staleTime 60 s
- [X] T004 [P] Add all missing i18n keys to `apps/web/messages/en.json` and `apps/web/messages/ar.json` with identical key sets:
  - `portalHome.quickStats.pendingRequests`, `.leaveBalance`, `.daysRemaining`, `.nextHoliday`, `.inDays`, `.today`, `.noHolidays`
  - `portalHome.recentActivity.title`, `.viewAll`, `.checkedIn`, `.checkedOut`, `.requestSubmitted`, `.requestApproved`, `.requestRejected`, `.noActivity`
  - `portalHome.durationTimer.staleLabel` ("Last updated {time}")
  - `portalHome.historyTabs.missingHoursOnly`, `.dayOfWeek.mon/tue/wed/thu/fri/sat/sun`
  - Full `portalAttendance` namespace: `.title`, `.stats.totalHours/.lateCount/.presentDays/.absentDays/.avgCheckIn/.avgCheckOut`, `.calendar.present/.late/.absent/.holiday/.weekend`, `.list.date/.checkIn/.checkOut/.workingHours/.lateMinutes/.manual/.noCheckOut/.noRecords`

**Checkpoint**: Foundation complete — all 4 user stories can now proceed in parallel.

---

## Phase 2: US1 — Check-in / Check-out with Polling Resilience (P1)

**Goal**: Employee can check in and out; timer runs live and degrades gracefully after 3 failed server polls.

**Independent Test**: Navigate to `/portal`; timer shows HH:MM:SS and increments; check out resets timer; disconnect network for 3 minutes and verify stale badge appears; tap card and verify badge disappears.

- [X] T005 [US1] Enhance `usePortalDuration` in `apps/web/lib/hooks/portal/usePortalAttendance.ts`: add `failCount` state (useState), `lastSuccessAt` state (useState<Date|null>), set `refetchInterval: pollingActive ? 60_000 : false`, increment `failCount` on `onError`, reset on `onSuccess` + set `lastSuccessAt`, expose `{ pollingActive, lastSuccessAt, resumePolling: () => setFailCount(0) }` in return
- [X] T006 [US1] Update `CheckInOutCard` in `apps/web/components/portal/home/CheckInOutCard.tsx`: consume `usePortalDuration` resilience fields; render amber stale badge (`"Last updated {time}"` via `formatTime`) when `!pollingActive`; call `resumePolling()` on card click/tap; badge disappears once `pollingActive` is true again

**Checkpoint**: US1 complete — check-in/out works, timer ticks, stale badge appears after 3 failures, tap resumes.

---

## Phase 3: US2 — Quick Stats + Recent Activity (P2)

**Goal**: Home page shows 3 summary stat cards and a timeline of the last 5 events.

**Independent Test**: Navigate to `/portal`; see 3 stat cards with real data (pending requests count, leave balance days, next holiday name); see recent check-in and request events with relative timestamps.

- [X] T007 [P] [US2] Create `apps/web/components/portal/home/QuickStats.tsx`: 3-card layout (horizontal scroll on mobile, 3-col grid on lg+); Card 1 — pending requests from `usePortalDashboard().data?.data.pending_requests_count` with `FileText` icon, `Link` to `/portal/requests`; Card 2 — first `balance_summary` entry remaining days with `Calendar` icon; Card 3 — next holiday from `usePortalUpcomingHolidays` with `PartyPopper` icon (hidden if none in 30 days); loading skeleton; all strings via `t('portalHome.quickStats.*')`; logical CSS only
- [X] T008 [P] [US2] Create `apps/web/components/portal/home/RecentActivity.tsx`: fetch `usePortalToday` + first page of `useMyRequests`; compose last 5 events sorted by timestamp descending; render timeline list with icon, translated description, relative time (`formatDateTime` from `lib/date.ts`); "View All" link to `/portal/attendance`; empty state; all strings via `t('portalHome.recentActivity.*')`; logical CSS only
- [X] T009 [US2] Wire `QuickStats` and `RecentActivity` into `apps/web/app/[locale]/portal/(portal)/page.tsx` — insert between `TodayStatsBand` and `NextHolidayCard` per contracts/ui-contracts.md render order

**Checkpoint**: US2 complete — home page shows stat cards and activity timeline with real data.

---

## Phase 4: US3 — Attendance Tab Strip Completeness (P2)

**Goal**: Tab strip on home page correctly loads week/month history using date ranges; Late tab has working "Missing hours only" toggle.

**Independent Test**: Navigate to `/portal`; switch to "This Week" tab — see records for current week only; switch to "Late" tab and toggle "Missing hours only" — list filters to records with `missing_hours > 0`.

- [X] T010 [US3] Update `AttendanceHistoryTable` in `apps/web/components/portal/home/AttendanceHistoryTable.tsx`: pass `date_from` / `date_to` (computed from current date client-side) to `usePortalAttendanceList` for "This Week" and "This Month" tabs; add `missingHoursOnly` boolean state; when on Late tab + toggle on, filter client-side to `record.missing_hours > 0`; render toggle button using `t('portalHome.historyTabs.missingHoursOnly')`; use `t('portalHome.historyTabs.dayOfWeek.*')` for day column

**Checkpoint**: US3 complete — all 4 tabs load correct data; Late tab toggle works.

---

## Phase 5: US4 — Full Attendance History Page (P3)

**Goal**: Employee can navigate to `/portal/attendance`, select any past month, and see a calendar heat map, stats summary, and full record list.

**Independent Test**: Navigate to `/portal/attendance`; current month shows; calendar has coloured day cells; click a day — list scrolls to or highlights that row; navigate to previous month — calendar and list update; stats update to reflect selected month.

- [X] T011 [P] [US4] Create `apps/web/components/portal/attendance/MonthSelector.tsx`: controlled component with `month: string`, `onChange`, `maxMonth` props (see contracts); prev/next chevron buttons min 44×44 px; centered label via `formatDate(firstOfMonth, locale, { month: 'long', year: 'numeric' })`; next disabled when `month >= maxMonth`; prev disabled at 12 months back; `ChevronLeft`/`ChevronRight` with `rtl:rotate-180`
- [X] T012 [P] [US4] Create `apps/web/components/portal/attendance/AttendanceStats.tsx`: accepts `month: string` prop; calls `usePortalStats(month)`; 4-cell grid — Total Hours, Late Arrivals, Present Days, Absent Days; all labels via `t('portalAttendance.stats.*')`; loading skeleton; logical CSS only
- [X] T013 [P] [US4] Create `apps/web/components/portal/attendance/AttendanceCalendar.tsx`: accepts `month`, `records`, `holidays`, `onDaySelect`, `selectedDate` props (see contracts); 7-column grid with day-of-week headers from `t('portalHome.historyTabs.dayOfWeek.*')`; colour cells by status priority (holiday > absent > late > present > weekend > future); today cell gets `ring-2 ring-primary`; selected day gets `ring-2 ring-accent-foreground`; clicking calls `onDaySelect`; status colours per research.md §5; logical CSS only
- [X] T014 [P] [US4] Create `apps/web/components/portal/attendance/AttendanceList.tsx`: accepts `records`, `isLoading`, `selectedDate` props (see contracts); columns: Date (`formatDate`), Day-of-week, Check-in (`formatTime`), Check-out (`formatTime` or dash+`AlertTriangle`), Hours, `StatusBadge`; late rows `bg-yellow-50`; `is_manual` shows "Manual" badge; empty state via `t('portalAttendance.list.noRecords')`; all times use `lib/date.ts` helpers; logical CSS only
- [X] T015 [US4] Create `apps/web/app/[locale]/portal/(portal)/attendance/page.tsx`: RSC with `generateMetadata`; client sub-component manages `month` state (default: current month `YYYY-MM`) and `selectedDate` state; layout top-to-bottom: `MonthSelector` → `AttendanceStats` → `AttendanceCalendar` → `AttendanceList`; calendar `onDaySelect` sets `selectedDate`; changing month fetches new records via `usePortalAttendanceList({ date_from, date_to })`
- [X] T016 [US4] Add `/portal/attendance` entry to `apps/web/components/portal/layout/portalNavItems.ts`: `{ href: '/portal/attendance', labelKey: 'attendance', icon: Clock }` — i18n key `portal.nav.attendance` already exists in both message files

**Checkpoint**: US4 complete — full attendance history page works, calendar colours are correct, month navigation re-fetches data.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T017 [P] Verify `formatTime` exists in `apps/web/lib/date.ts`; add if missing — thin wrapper around `Intl.DateTimeFormat` with `hour: '2-digit', minute: '2-digit'` in the deployment timezone
- [X] T018 [P] RTL audit: open portal in `ar` locale; verify all new components (QuickStats, RecentActivity, MonthSelector, AttendanceCalendar, AttendanceList) have correct RTL layout — no `ml-`/`mr-`/`pl-`/`pr-` classes
- [X] T019 [P] Touch target audit: all interactive elements in MonthSelector, AttendanceCalendar day cells, QuickStats cards meet `min-h-11` (44 px)
- [X] T020 Update `docs/STATUS.md` — mark M029 as `complete` and add completion date + notes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Foundational)**: No dependencies — start immediately. T001–T004 can run in parallel.
- **Phase 2 (US1)**: Depends on T001 (date_from param used in tab strip underlying T010, but US1 itself only needs T005/T006)
- **Phase 3 (US2)**: Depends on T002, T003, T004
- **Phase 4 (US3)**: Depends on T001, T004
- **Phase 5 (US4)**: Depends on T001, T004
- **Phase 6 (Polish)**: Depends on all phases complete

### User Story Dependencies

- **US1 (Phase 2)**: Independent after T001
- **US2 (Phase 3)**: Independent after T002, T003, T004
- **US3 (Phase 4)**: Independent after T001, T004
- **US4 (Phase 5)**: Independent after T001, T004 — US4 components T011–T014 are all parallel

### Parallel Opportunities

- T001–T004 (foundational): all parallel (different files)
- T007, T008 (US2): parallel (different component files)
- T011, T012, T013, T014 (US4): all parallel (different component files)
- T017, T018, T019 (polish): all parallel

---

## Parallel Example: US4 Components

```
# All 4 US4 components can be built simultaneously:
T011 → MonthSelector.tsx
T012 → AttendanceStats.tsx
T013 → AttendanceCalendar.tsx
T014 → AttendanceList.tsx

# Then wire together:
T015 → attendance/page.tsx  (depends on T011–T014)
T016 → portalNavItems.ts    (independent)
```

---

## Implementation Strategy

### MVP First (US1 only — resilience polish)

1. Complete T001–T004 (foundational)
2. Complete T005–T006 (US1 resilience)
3. **Validate**: Check-in works, timer ticks, stale badge appears after 3 network failures

### Full Delivery Order

1. T001–T004 (parallel foundation)
2. T005–T006 (US1)
3. T007–T009 (US2) + T010 (US3) — can run in parallel with US2
4. T011–T016 (US4, components parallel, then page)
5. T017–T020 (polish + STATUS.md)

---

## Notes

- **Do NOT recreate**: `CheckInOutCard`, `TodayStatsBand`, `AttendanceHistoryTable`, `NextHolidayCard`, `page.tsx` (home), all API client functions, all hooks — these exist and are complete (see plan.md Existing Code to Reuse)
- Tests: deferred to M032 per spec and Constitution Principle V
- All strings: `useTranslations` / `getTranslations` only — no hardcoded English
- All CSS: logical properties (`ms-`, `me-`, `ps-`, `pe-`) — never `ml-`/`mr-`/`pl-`/`pr-`
