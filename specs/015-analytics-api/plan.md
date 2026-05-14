# M15 Analytics API — Implementation Plan

## Technical Context

- **Framework:** NestJS 10, Prisma 5, TypeScript strict mode
- **Module path:** `src/analytics/` (follows M09+ convention)
- **No new migrations:** Pure read-only aggregation across existing tables
- **External services reused:** `HolidayService` (M08), `BalanceService` (M07), `WorkPlanResolverService` (M06)
- **Auth pattern:** Global `JwtAuthGuard` APP_GUARD (no controller declaration needed); add `AdminGuard` / `EmployeeGuard` per controller

## Constitution Check

| Principle | Status | Notes |
|-----------|--------|-------|
| I — Don't touch CLAUDE.md | ✅ | Not modified |
| II — No multi-tenancy | ✅ | No tenant_id anywhere |
| III — Migration scope rule | ✅ | Zero new migrations |
| IV — Spec-driven | ✅ | All fields from spec.md |
| V — Monorepo conventions | ✅ | pnpm, @hrm/types, @hrm/dto |

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `PrismaService` | `src/prisma/prisma.service.ts` | DB client | AnalyticsService, EmployeeDashboardService |
| `HolidayService` | `src/holiday/holiday.service.ts` | `getHolidayDatesForRange(start, end)` | AnalyticsService (working day logic) |
| `HolidayModule` | `src/holiday/holiday.module.ts` | Exports HolidayService | AnalyticsModule imports |
| `BalanceService` | `src/leave/balance.service.ts` | `calculateForYear(employeeId, vacationTypeId, year)` | EmployeeDashboardService |
| `WorkPlanResolverService` | `src/attendance/services/work-plan-resolver.service.ts` | Work plan lookup | BalanceService (transitive) |
| `AttendanceModule` | `src/attendance/attendance.module.ts` | Exports WorkPlanResolverService | AnalyticsModule imports |
| `HolidayLookupService` | `src/leave/holiday-lookup.service.ts` | Abstract interface for BalanceService | Provided as PrismaHolidayLookupService |
| `PrismaHolidayLookupService` | `src/holiday/prisma-holiday-lookup.service.ts` | Concrete HolidayLookupService | AnalyticsModule providers |
| `JwtAuthGuard` | `src/common/guards/jwt-auth.guard.ts` | Global APP_GUARD (already active) | Auto-applied |
| `AdminGuard` | `src/common/guards/admin.guard.ts` | Admin-only | AnalyticsController |
| `EmployeeGuard` | `src/common/guards/employee.guard.ts` | Employee-only | EmployeeDashboardController |
| `CurrentUser` decorator | `src/common/decorators/current-user.decorator.ts` | Extract auth user from JWT | EmployeeDashboardController |
| `ResponseInterceptor` | `src/common/interceptors/response.interceptor.ts` | Wraps `{ status, message, data }` | Auto-applied globally |

## File Inventory

### Files to Create

```
src/analytics/analytics.module.ts
src/analytics/analytics.service.ts
src/analytics/employee-dashboard.service.ts
src/analytics/analytics.controller.ts
src/analytics/employee-dashboard.controller.ts
src/analytics/entities/admin-overview.entity.ts
src/analytics/entities/employee-dashboard.entity.ts
src/analytics/analytics.service.spec.ts
src/analytics/employee-dashboard.service.spec.ts
packages/types/src/analytics.ts
```

### Files to Modify

```
apps/api/src/app.module.ts          — import AnalyticsModule
packages/types/src/index.ts         — export analytics types
```

### Files to Delete

None.

---

## Implementation Tasks

### Task 1 — AdminOverviewEntity (`entities/admin-overview.entity.ts`)

Define TypeScript interfaces for the admin overview response shape:

```typescript
export interface UpcomingBirthdayItem {
  id: string;
  name: string;
  employee_id: string;
  date_of_birth: string;    // YYYY-MM-DD
  days_until: number;
}

export interface AdminOverviewData {
  headcount: number;
  is_working_day: boolean;
  active_today: number;
  absent_today: number;
  pending_requests: number;
  open_positions: number;
  upcoming_birthdays: UpcomingBirthdayItem[];
  attendance_rate_this_month: number;
}
```

### Task 2 — EmployeeDashboardEntity (`entities/employee-dashboard.entity.ts`)

```typescript
export interface TodayAttendance {
  is_checked_in: boolean;
  check_in_time: string | null;    // HH:mm:ss
  check_out_time: string | null;
  duration_minutes: number | null;
}

export interface NextHoliday {
  id: string;
  name: string;
  date: string;        // YYYY-MM-DD
  days_until: number;
}

export interface UpcomingBirthday {
  date_of_birth: string;   // YYYY-MM-DD
  days_until: number;
}

export interface BalanceSummaryItem {
  leave_type: string;
  total: number;
  used: number;
  pending: number;
  available: number;
}

export interface EmployeeDashboardData {
  today_attendance: TodayAttendance;
  pending_requests_count: number;
  next_holiday: NextHoliday | null;
  upcoming_birthday: UpcomingBirthday | null;
  unread_notifications: number;
  balance_summary: BalanceSummaryItem[];
}
```

### Task 3 — Shared types (`packages/types/src/analytics.ts`)

Mirror `AdminOverviewData` and `EmployeeDashboardData` plus sub-types as exported TypeScript interfaces for `@hrm/types`. Export via `packages/types/src/index.ts` with comment `// M15`.

### Task 4 — AnalyticsService (`analytics.service.ts`)

Injectable with `PrismaService` + `HolidayService` injected.

**Private helpers:**

```typescript
private isoDate(d: Date): string  // YYYY-MM-DD

private async getDefaultWorkPlan(): Promise<{ workingDays: string[] } | null>
// workPlan.findFirst({ where: { isDefault: true, isActive: true } })
// Returns null if none configured

private isWeekdayMatch(date: Date, workingDays: string[]): boolean
// Check date.getUTCDay() against workingDays array (case-insensitive)
```

**Public methods:**

```typescript
async getHeadcount(): Promise<number>
// prisma.employee.count({ where: { status: 'active' } })

async getIsWorkingDay(): Promise<boolean>
// 1. Get default work plan; if none → false
// 2. Check today's UTC weekday is in workingDays
// 3. Check today is NOT in HolidayService.getHolidayDatesForRange(today, today)

async getActiveToday(): Promise<number>
// today = startOfTodayUtc()
// prisma.attendance.count({ where: { date: today } })
// (counts distinct employees because attendance has unique(employeeId, date))

async getPendingRequests(): Promise<number>
// prisma.request.count({ where: { status: 'pending' } })

async getOpenPositions(): Promise<number>
// prisma.jobOpening.count({ where: { status: 'open', deletedAt: null } })
// Wrap in try/catch — returns 0 if table query fails

async getUpcomingBirthdays(): Promise<UpcomingBirthdayItem[]>
// 1. Compute next 7 days as (month, day) pairs (handles year-end rollover)
// 2. $queryRaw: SELECT id, name, employee_id, date_of_birth FROM employees
//    WHERE status = 'active' AND date_of_birth IS NOT NULL
//    AND (<OR conditions for each (month,day) pair>)
// 3. In-memory: compute days_until for each, sort ascending, limit 10
// Helper: daysUntilBirthday(dob: Date): number

async getAttendanceRateThisMonth(): Promise<number>
// 1. Compute working_days_elapsed (days from monthStart to yesterday, per default plan − holidays)
// 2. If 0 → return 0
// 3. headcount = getHeadcount()
// 4. unique_checkins = prisma.attendance.count({
//      where: { date: { gte: monthStart, lte: today } }
//    })
// 5. rate = (unique_checkins / (working_days_elapsed * headcount)) * 100
// 6. Round to 1 decimal: Math.round(rate * 10) / 10

async getOverview(): Promise<AdminOverviewData>
// Run all metrics in parallel via Promise.all, compose AdminOverviewData
// absent_today = isWorkingDay ? headcount - activeToday : 0
```

**Working days elapsed computation detail:**

```typescript
private async workingDaysElapsedThisMonth(): Promise<number> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  if (yesterday < monthStart) return 0; // 1st of month

  const plan = await this.getDefaultWorkPlan();
  if (!plan) return 0;

  const holidays = await this.holidayService.getHolidayDatesForRange(monthStart, yesterday);
  const holidaySet = new Set(holidays.map(d => this.isoDate(d)));

  let count = 0;
  let cur = new Date(monthStart.getTime());
  while (cur <= yesterday) {
    if (this.isWeekdayMatch(cur, plan.workingDays) && !holidaySet.has(this.isoDate(cur))) {
      count++;
    }
    cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1));
  }
  return count;
}
```

**Birthday days_until computation:**

```typescript
private daysUntilBirthday(dob: Date): number {
  const now = new Date();
  const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let bday = Date.UTC(now.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate());
  if (bday < todayUTC) bday = Date.UTC(now.getUTCFullYear() + 1, dob.getUTCMonth(), dob.getUTCDate());
  return Math.round((bday - todayUTC) / 86400000);
}
```

### Task 5 — EmployeeDashboardService (`employee-dashboard.service.ts`)

Injectable with `PrismaService` + `BalanceService` injected.

**Private helpers:**

```typescript
private formatTime(d: Date): string  // "HH:mm:ss" (UTC hours, minutes, seconds)
private isoDate(d: Date): string     // YYYY-MM-DD
```

**Public methods:**

```typescript
async getTodayAttendance(employeeId: string): Promise<TodayAttendance>
// Find attendance record for today (UTC date)
// If none or checkInTime null: return { is_checked_in: false, all null }
// Else: compute duration_minutes = Math.floor((checkOutTime ?? now - checkInTime) / 60000)
// Format check_in_time / check_out_time as HH:mm:ss

async getPendingRequestsCount(employeeId: string): Promise<number>
// prisma.request.count({ where: { employeeId, status: 'pending' } })

async getNextHoliday(): Promise<NextHoliday | null>
// prisma.holiday.findFirst({
//   where: { date: { gte: todayStart }, isActive: true },
//   orderBy: { date: 'asc' },
// })
// Compute days_until = Math.round((holiday.date - todayStart) / 86400000)
// Return null if none

async getUpcomingBirthday(employeeId: string): Promise<UpcomingBirthday | null>
// Fetch employee.dateOfBirth
// If null → return null
// Compute days_until via same daysUntilBirthday() logic
// Return null if days_until > 30

async getUnreadNotifications(employeeId: string): Promise<number>
// prisma.notificationRead.count({ where: { employeeId, readAt: null } })

async getBalanceSummary(employeeId: string): Promise<BalanceSummaryItem[]>
// 1. vacationTypes = prisma.vacationType.findMany({ where: { isActive: true } })
// 2. currentYear = new Date().getFullYear()
// 3. Promise.all: for each vt → balanceService.calculateForYear(employeeId, vt.id, currentYear)
// 4. Filter out entries where unlocked = false (not yet unlocked)
// 5. Map to { leave_type, total, used, pending, available }

async getDashboard(employeeId: string): Promise<EmployeeDashboardData>
// Run all metrics in parallel, compose EmployeeDashboardData
```

### Task 6 — AnalyticsController (`analytics.controller.ts`)

```typescript
@Controller('admin/analytics')
@UseGuards(AdminGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  async getOverview() {
    return { message: 'Analytics overview retrieved', data: await this.analyticsService.getOverview() };
  }
}
```

### Task 7 — EmployeeDashboardController (`employee-dashboard.controller.ts`)

```typescript
@Controller('employee/dashboard')
@UseGuards(EmployeeGuard)
export class EmployeeDashboardController {
  constructor(private readonly dashboardService: EmployeeDashboardService) {}

  @Get()
  async getDashboard(@CurrentUser() user: { id: string }) {
    return { message: 'Dashboard summary retrieved', data: await this.dashboardService.getDashboard(user.id) };
  }
}
```

### Task 8 — AnalyticsModule (`analytics.module.ts`)

```typescript
@Module({
  imports: [
    PrismaModule,
    HolidayModule,       // exports HolidayService
    AttendanceModule,    // exports WorkPlanResolverService
  ],
  controllers: [AnalyticsController, EmployeeDashboardController],
  providers: [
    { provide: HolidayLookupService, useClass: PrismaHolidayLookupService },
    BalanceService,
    AnalyticsService,
    EmployeeDashboardService,
  ],
})
export class AnalyticsModule {}
```

**Imports needed:** `PrismaHolidayLookupService` from `../../holiday/prisma-holiday-lookup.service`, `HolidayLookupService` from `../../leave/holiday-lookup.service`, `BalanceService` from `../../leave/balance.service`.

### Task 9 — Register in AppModule (`app.module.ts`)

Add `AnalyticsModule` import:
```typescript
import { AnalyticsModule } from './modules/analytics/analytics.module';
// ...
imports: [
  // ... existing ...
  NotificationModule,
  AnalyticsModule,  // ← add here
],
```

### Task 10 — Unit tests (optional, scope-limited)

If time permits, write `analytics.service.spec.ts` and `employee-dashboard.service.spec.ts` using `@nestjs/testing` + jest mocks for:
- `getIsWorkingDay()`: weekday + no holiday → true; weekend → false; holiday today → false
- `getAttendanceRateThisMonth()`: 0 on 1st of month; correct calculation otherwise
- `getUpcomingBirthdays()`: year-end rollover case
- `getTodayAttendance()`: checked in with live duration; not checked in returns nulls
- `getBalanceSummary()`: locked vacation types filtered out

---

## Implementation Order

1. Entities (Task 1, 2) — no dependencies
2. `packages/types/src/analytics.ts` (Task 3) — after entities
3. `AnalyticsService` (Task 4) — core logic
4. `EmployeeDashboardService` (Task 5) — core logic
5. Controllers (Task 6, 7) — thin wrappers
6. `AnalyticsModule` (Task 8) — wires everything
7. `AppModule` registration (Task 9) — final registration
8. Tests (Task 10) — after all code works

---

## Edge Cases to Verify

| Scenario | Expected |
|----------|----------|
| No default work plan configured | `is_working_day = false`, `attendance_rate_this_month = 0` |
| Today is 1st of month | `attendance_rate_this_month = 0` |
| Today is weekend | `is_working_day = false`, `absent_today = 0` |
| Holiday today | `is_working_day = false`, `absent_today = 0` |
| No active holidays | `next_holiday = null` |
| Employee birthday tomorrow | `days_until = 1`, within 30-day window |
| Employee birthday Dec 30, today Dec 28 | `days_until = 2` |
| Employee birthday Jan 1, today Dec 28 | `days_until = 4` (year rollover) |
| No VacationTypes | `balance_summary = []` |
| VacationType locked (unlockAfterMonths not met) | Filtered from balance_summary |
| No job_openings rows | `open_positions = 0` |
| Employee not checked in | `is_checked_in = false`, all null |
