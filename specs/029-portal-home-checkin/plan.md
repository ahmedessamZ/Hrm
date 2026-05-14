# Implementation Plan: M029 — Portal Home & Check-in

**Branch**: `029-portal-home-checkin` | **Date**: 2026-05-12 | **Spec**: `specs/029-portal-home-checkin/spec.md`

---

## Summary

Frontend-only module. Completes the employee portal home page (check-in/out card with live duration timer, quick stats, recent activity, attendance tab strip) and adds a full attendance history sub-page (calendar heat map, month selector, record list, monthly stats). All backend API endpoints exist from M006 and M015. A meaningful portion of the work has already landed on the branch from prior session work; this plan accounts for what is done and what remains.

---

## Technical Context

**Language/Version**: TypeScript 5 strict, Next.js 15 App Router  
**Primary Dependencies**: TanStack Query v5, next-intl, shadcn/ui, Tailwind CSS, lucide-react  
**Storage**: N/A — frontend-only module; reads from existing employee API  
**Testing**: Vitest deferred to M032 (no test infrastructure in `apps/web` yet)  
**Target Platform**: Web browser, desktop-first (portal is a full desktop dashboard — see M028 log)  
**Project Type**: web-service — employee portal pages  
**Performance Goals**: < 200ms navigation; duration timer accurate to ±1 s locally, syncs to server every 60 s  
**Constraints**: RTL support (Arabic); logical CSS only (`ms-`/`me-`/`ps-`/`pe-`); minimum 44 px touch targets; polling must degrade gracefully after 3 consecutive failures  
**Scale/Scope**: Single-employee session; maximum ~31 attendance records per calendar month view

---

## Constitution Check

| Principle | Status | Notes |
|-----------|--------|-------|
| I. CLAUDE.md Integrity | ✅ PASS | `update-agent-context.sh` ran and modified CLAUDE.md; change immediately reverted via `git checkout origin/main -- CLAUDE.md`. No CLAUDE.md changes in this PR. |
| II. Spec-Driven Development | ✅ PASS | Spec exists at `specs/029-portal-home-checkin/spec.md`; plan.md, research.md, data-model.md, contracts/ produced here. |
| III. Module Scope Discipline | ✅ PASS | No new backend code. Cross-module touches: (a) `portalNavItems.ts` (M028 file) — add `/portal/attendance` entry so the history page is reachable; (b) `messages/en.json` + `messages/ar.json` — add missing i18n keys. Both are direct consequences of adding a new portal page and are listed in File Inventory. |
| IV. Architectural Conventions | ✅ PASS | Next.js 15 RSC pages + client components. TanStack Query v5 hooks. shadcn/ui primitives. Logical CSS. `@hrm/types` for API shapes. |
| V. Service-Layer Test Coverage | ✅ PASS | No NestJS services added. Frontend-only. Vitest tests deferred to M032 (recorded in spec). |
| VI. Bilingual Platform | ✅ PASS | All new UI strings added to both `en.json` and `ar.json` with identical key sets. `Accept-Language` forwarded by `apiFetch` automatically. |

---

## Project Structure

### Documentation (this feature)

```
specs/029-portal-home-checkin/
├── plan.md        ← this file
├── research.md    ← Phase 0
├── data-model.md  ← Phase 1
├── contracts/     ← Phase 1 (UI contracts)
└── tasks.md       ← Phase 2 (/speckit-tasks)
```

### Source Code

```
apps/web/
├── app/[locale]/portal/(portal)/
│   ├── page.tsx                          ← home page (EXISTS — may need QuickStats + RecentActivity wired in)
│   └── attendance/
│       └── page.tsx                      ← attendance history page (MISSING)
│
├── components/portal/
│   ├── home/
│   │   ├── CheckInOutCard.tsx            ← EXISTS — needs polling-resilience enhancement
│   │   ├── TodayStatsBand.tsx            ← EXISTS — complete
│   │   ├── AttendanceHistoryTable.tsx    ← EXISTS — complete (tab strip)
│   │   ├── NextHolidayCard.tsx           ← EXISTS — complete
│   │   ├── QuickStats.tsx                ← MISSING
│   │   └── RecentActivity.tsx            ← MISSING
│   └── attendance/
│       ├── AttendanceCalendar.tsx        ← MISSING
│       ├── MonthSelector.tsx             ← MISSING
│       ├── AttendanceList.tsx            ← MISSING
│       └── AttendanceStats.tsx           ← MISSING
│
├── lib/
│   ├── api/portal/attendance.ts          ← EXISTS — complete (all API functions present)
│   └── hooks/portal/usePortalAttendance.ts ← EXISTS — needs polling-resilience added to usePortalDuration
│
└── messages/
    ├── en.json                           ← MODIFY — add missing keys (quickStats, recentActivity, portalAttendance.*, durationTimer.staleLabel, historyTabs.dayOfWeek.*, historyTabs.missingHoursOnly)
    └── ar.json                           ← MODIFY — same key set as en.json
```

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `portalGetToday` | `lib/api/portal/attendance.ts` | Today's check-in status | `CheckInOutCard`, `AttendanceHistoryTable` (Today tab) |
| `portalGetDuration` | `lib/api/portal/attendance.ts` | Live duration minutes | `usePortalDuration` hook → `CheckInOutCard` timer |
| `portalGetStats` | `lib/api/portal/attendance.ts` | Monthly attendance stats | `AttendanceStats` |
| `portalListAttendance` | `lib/api/portal/attendance.ts` | Paginated attendance records | `AttendanceList`, `AttendanceCalendar`, tab strip |
| `usePortalToday` | `lib/hooks/portal/usePortalAttendance.ts` | Today query | `CheckInOutCard` |
| `usePortalDuration` | `lib/hooks/portal/usePortalAttendance.ts` | Duration polling query | Needs resilience enhancement |
| `usePortalStats` | `lib/hooks/portal/usePortalAttendance.ts` | Stats query | `AttendanceStats` |
| `usePortalAttendanceList` | `lib/hooks/portal/usePortalAttendance.ts` | History list query | `AttendanceList`, calendar |
| `usePortalHolidays` | `lib/hooks/portal/usePortalHolidays.ts` | Holiday list | `QuickStats` (next holiday), `NextHolidayCard` |
| `portalGetUnreadCount` | `lib/api/portal/notifications.ts` | Unread count | `QuickStats` (pending-adjacent badge if needed) |
| `usePortalLeaves` | `lib/hooks/portal/usePortalLeaves.ts` | Leave balance | `QuickStats` (leave balance card) |
| `CheckInOutCard` | `components/portal/home/CheckInOutCard.tsx` | Check-in/out UI + timer | Home page — enhance with polling resilience |
| `TodayStatsBand` | `components/portal/home/TodayStatsBand.tsx` | Today's stats band | Home page |
| `AttendanceHistoryTable` | `components/portal/home/AttendanceHistoryTable.tsx` | Tab strip (Today/Week/Month/Late) | Home page |
| `NextHolidayCard` | `components/portal/home/NextHolidayCard.tsx` | Next holiday card | Home page |
| `EmployeeDashboardData` | `packages/types/src/analytics.ts` | Dashboard summary type | `QuickStats` (pending requests, balance summary) |
| `AttendanceResource` | `packages/types/src/attendance.ts` | Attendance record shape | `AttendanceList`, `AttendanceCalendar` |
| `EmployeeMonthlyStatsResponse` | `packages/types/src/attendance.ts` | Monthly stats shape | `AttendanceStats` |
| `DataTable` | `components/shared/DataTable.tsx` | Generic data table | `AttendanceList` |
| `StatusBadge` | `components/shared/StatusBadge.tsx` | Status badge | `AttendanceList`, calendar legend |
| `formatDate`, `formatTime` | `lib/date.ts` | Locale-aware date/time formatting | All date/time display (Timezone note from spec) |

---

## File Inventory

### Files to Create

- `apps/web/app/[locale]/portal/(portal)/attendance/page.tsx` — Attendance history RSC page
- `apps/web/components/portal/home/QuickStats.tsx` — 3 stat cards (pending requests, leave balance, next holiday)
- `apps/web/components/portal/home/RecentActivity.tsx` — Recent event timeline
- `apps/web/components/portal/attendance/AttendanceCalendar.tsx` — Monthly heat-map calendar
- `apps/web/components/portal/attendance/MonthSelector.tsx` — Month navigation with prev/next chevrons
- `apps/web/components/portal/attendance/AttendanceList.tsx` — Daily record list for selected month
- `apps/web/components/portal/attendance/AttendanceStats.tsx` — Monthly summary stats (4 mini-stat grid)
- `apps/web/specs/029-portal-home-checkin/research.md` — Phase 0 output
- `apps/web/specs/029-portal-home-checkin/data-model.md` — Phase 1 output
- `apps/web/specs/029-portal-home-checkin/contracts/ui-contracts.md` — Phase 1 output

### Files to Modify

- `apps/web/app/[locale]/portal/(portal)/page.tsx` — Wire `QuickStats` and `RecentActivity` into home page
- `apps/web/components/portal/home/CheckInOutCard.tsx` — Add polling-resilience: stale badge, tap-to-resume
- `apps/web/lib/hooks/portal/usePortalAttendance.ts` — Add resilience state to `usePortalDuration` (spec §Polling Resilience)
- `apps/web/components/portal/layout/portalNavItems.ts` — Add `/portal/attendance` nav item so history page is reachable from sidebar
- `apps/web/messages/en.json` — Add `portalHome.quickStats.*`, `portalHome.recentActivity.*`, `portalHome.durationTimer.staleLabel`, `portalHome.historyTabs.missingHoursOnly`, `portalHome.historyTabs.dayOfWeek.*`, `portalAttendance.*` (full namespace)
- `apps/web/messages/ar.json` — Matching Arabic translations for every key added to en.json

### Files to Delete

(none)

---

## Complexity Tracking

> No constitution violations requiring justification.
