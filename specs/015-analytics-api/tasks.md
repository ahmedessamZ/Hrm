# Tasks: M15 Analytics API

**Input**: `specs/015-analytics-api/`
**Branch**: `feat/m15-analytics-api`
**Prerequisites**: M04 ✅ M06 ✅ M07 ✅ M08 ✅ M09 ✅ M13 ✅

**No new migrations** — pure read-only aggregation across existing tables.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (independent files, no shared dependencies in-flight)
- **[US1]**: Admin analytics overview story
- **[US2]**: Employee dashboard story

---

## Phase 1: Setup — Entities & Shared Types

**Purpose**: Define TypeScript shape contracts consumed by both services and `@hrm/types`. All tasks are independent.

- [x] T001 [P] Create `AdminOverviewData` and `UpcomingBirthdayItem` interfaces in `apps/api/src/analytics/entities/admin-overview.entity.ts`
- [x] T002 [P] Create `TodayAttendance`, `NextHoliday`, `UpcomingBirthday`, `BalanceSummaryItem`, and `EmployeeDashboardData` interfaces in `apps/api/src/analytics/entities/employee-dashboard.entity.ts`
- [x] T003 [P] Mirror all entity interfaces as exported types in `packages/types/src/analytics.ts`
- [x] T004 Add `export * from './analytics'; // M15` to `packages/types/src/index.ts`

---

## Phase 2: User Story 1 — Admin Analytics Overview

**Goal**: `GET /api/v1/admin/analytics/overview` returns all company-wide metrics in the correct format.

**Independent test criteria**:
- `headcount` = count of employees with `status = 'active'`
- `is_working_day = true` on a weekday with no holiday; `false` on weekends and holidays
- `absent_today = 0` when `is_working_day = false`; equals `headcount - active_today` otherwise
- `attendance_rate_this_month = 0` on the 1st of the month
- `upcoming_birthdays` sorted by `days_until` ASC, max 10, handles year-end rollover (e.g. Dec 30 → Jan 2)
- `open_positions = 0` when no open job openings exist
- Unauthenticated → 401; authenticated non-admin → 403

**Implementation reference**: see `specs/015-analytics-api/plan.md` Task 4 for full method signatures and pseudocode.

- [x] T005 [US1] Create `AnalyticsService` class with `PrismaService` + `HolidayService` injected and implement simple count methods: `getHeadcount()`, `getActiveToday()`, `getPendingRequests()`, `getOpenPositions()` in `apps/api/src/analytics/analytics.service.ts`
- [x] T006 [US1] Add private working-day helpers to `AnalyticsService`: `isoDate()`, `isWeekdayMatch()`, `getDefaultWorkPlan()`, `workingDaysElapsedThisMonth()` and public `getIsWorkingDay()` — uses default work plan `workingDays` JSON minus active holidays via `HolidayService.getHolidayDatesForRange()` in `apps/api/src/analytics/analytics.service.ts`
- [x] T007 [US1] Add `daysUntilBirthday()` helper and `getUpcomingBirthdays()` to `AnalyticsService` — uses `$queryRaw` with `EXTRACT(MONTH/DAY FROM date_of_birth)` OR-conditions for next 7 days, handles Dec→Jan year-end rollover, sorts by `days_until` ASC, limits to 10 in `apps/api/src/analytics/analytics.service.ts`
- [x] T008 [US1] Add `getAttendanceRateThisMonth()` and `getOverview()` to `AnalyticsService` — rate = `(check-ins this month / (workingDaysElapsed * headcount)) * 100` rounded to 1 decimal; `getOverview()` runs all metrics via `Promise.all` and sets `absent_today = isWorkingDay ? headcount - activeToday : 0` in `apps/api/src/analytics/analytics.service.ts`
- [x] T009 [US1] Implement `AnalyticsController` with `@Controller('admin/analytics')`, `@UseGuards(AdminGuard)`, and `GET overview` returning `{ message: 'Analytics overview retrieved', data }` in `apps/api/src/analytics/analytics.controller.ts`

---

## Phase 3: User Story 2 — Employee Personal Dashboard

**Goal**: `GET /api/v1/employee/dashboard` returns all personal metrics for the authenticated employee.

**Independent test criteria**:
- `today_attendance.is_checked_in = false` with all null fields when employee has no attendance record today
- `today_attendance.duration_minutes` is live: increases on each call until check-out is recorded
- `next_holiday = null` when no future active holidays exist in the holidays table
- `upcoming_birthday = null` when employee birthday is more than 30 days away
- `balance_summary = []` when no active VacationTypes configured or all are still locked
- `unread_notifications` counts only `notification_reads` rows where `read_at IS NULL`
- Unauthenticated → 401; authenticated non-employee → 403

**Implementation reference**: see `specs/015-analytics-api/plan.md` Task 5 for full method signatures and pseudocode.

- [x] T010 [US2] Create `EmployeeDashboardService` class with `PrismaService` + `BalanceService` injected and implement: `formatTime()`, `isoDate()`, `startOfTodayUtc()` helpers + `getTodayAttendance()` (live `duration_minutes` via `checkOutTime ?? new Date()`) + `getPendingRequestsCount()` + `getUnreadNotifications()` in `apps/api/src/analytics/employee-dashboard.service.ts`
- [x] T011 [US2] Add `getNextHoliday()` and `getUpcomingBirthday()` to `EmployeeDashboardService` — next holiday uses `findFirst({ where: { date: { gte: today }, isActive: true }, orderBy: { date: 'asc' } })`; birthday returns null if > 30 days away, handles this-year vs next-year UTC comparison in `apps/api/src/analytics/employee-dashboard.service.ts`
- [x] T012 [US2] Add `getBalanceSummary()` and `getDashboard()` to `EmployeeDashboardService` — balance fetches all active `VacationType` rows then calls `BalanceService.calculateForYear()` per type via `Promise.all`, filters out locked types (`unlocked = false`); `getDashboard()` runs all methods in parallel in `apps/api/src/analytics/employee-dashboard.service.ts`
- [x] T013 [US2] Implement `EmployeeDashboardController` with `@Controller('employee/dashboard')`, `@UseGuards(EmployeeGuard)`, and `GET /` using `@CurrentUser()` returning `{ message: 'Dashboard summary retrieved', data }` in `apps/api/src/analytics/employee-dashboard.controller.ts`

---

## Phase 4: Module Wiring & Registration

**Purpose**: Wire all providers together and register in `AppModule`. Depends on all service and controller files existing.

- [x] T014 Create `AnalyticsModule` importing `PrismaModule`, `HolidayModule`, `AttendanceModule`; providing `{ provide: HolidayLookupService, useClass: PrismaHolidayLookupService }`, `BalanceService`, `AnalyticsService`, `EmployeeDashboardService`; declaring both controllers in `apps/api/src/analytics/analytics.module.ts`
- [x] T015 Register `AnalyticsModule` in `apps/api/src/app.module.ts` by importing it after `NotificationModule`

---

## Phase 5: Unit Tests (Constitution Principle V)

**Purpose**: Every service method with branching logic must ship with at least one Jest unit test using a mocked `PrismaService`. Required by Constitution Principle V.

- [x] T016 [US1] Write Jest unit tests for `AnalyticsService` in `apps/api/src/analytics/analytics.service.spec.ts` — must cover: `getIsWorkingDay()` (weekday + no holiday → true; weekend → false; holiday today → false), `workingDaysElapsedThisMonth()` (0 on 1st of month, correct count otherwise), `getAttendanceRateThisMonth()` (0 when no working days, correct rate otherwise), `getUpcomingBirthdays()` (year-end rollover Dec→Jan), `getOpenPositions()` (returns 0 on error)
- [x] T017 [US2] Write Jest unit tests for `EmployeeDashboardService` in `apps/api/src/analytics/employee-dashboard.service.spec.ts` — must cover: `getTodayAttendance()` (not checked-in returns all nulls; checked-in without checkout returns live duration; checked-in with checkout returns fixed duration), `getUpcomingBirthday()` (null when > 30 days; returns when ≤ 30 days; days_until = 0 when birthday is today), `getBalanceSummary()` (locked types filtered out; empty when no VacationTypes), `getNextHoliday()` (null when no future holidays)

---

## Phase 6: Polish & Validation

**Purpose**: Type-check and verify both endpoints return the correct shape.

- [x] T018 [P] Run `pnpm --filter api tsc --noEmit` and fix any TypeScript strict-mode errors across all analytics module files
- [x] T019 [P] Manually test `GET /api/v1/admin/analytics/overview` — verify all 8 fields present, `absent_today = 0` on a weekend or holiday, `attendance_rate_this_month = 0` on the 1st of the month
- [x] T020 [P] Manually test `GET /api/v1/employee/dashboard` — verify `is_checked_in = false` before check-in, `balance_summary = []` with no VacationTypes, `next_holiday = null` with no future holidays

---

## Dependency Graph

```
T001, T002, T003 (parallel)
  └─► T004

T001, T002 → T005 → T006 → T007 → T008 → T009   [Track A: US1]
T001, T002 → T010 → T011 → T012 → T013           [Track B: US2]

Track A + Track B complete
  └─► T014 → T015
                └─► T016 [US1 tests], T017 [US2 tests] (parallel)
                      └─► T018, T019, T020 (parallel)
```

## Parallel Execution

After T001–T004:
- **Track A** (US1 Admin): T005 → T006 → T007 → T008 → T009
- **Track B** (US2 Employee): T010 → T011 → T012 → T013

Tracks A and B are fully independent and can run concurrently. T014 blocks on both. T016 and T017 can run in parallel once their respective service files exist.

## Task Summary

| Phase | Tasks | Count |
|-------|-------|-------|
| Phase 1: Setup | T001–T004 | 4 |
| Phase 2: US1 Admin Overview | T005–T009 | 5 |
| Phase 3: US2 Employee Dashboard | T010–T013 | 4 |
| Phase 4: Module Wiring | T014–T015 | 2 |
| Phase 5: Unit Tests | T016–T017 | 2 |
| Phase 6: Polish | T018–T020 | 3 |
| **Total** | | **20** |

**MVP scope**: Phase 1 + Phase 2 (T001–T009) — delivers the working admin overview endpoint.
