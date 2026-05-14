# M15 Analytics API — Research

## Decision 1: balance_summary source — no leave_balances table exists

- **Decision:** Use dynamic computation via the existing `BalanceService.calculateForYear()` from M07.
- **Rationale:** The `leave_balances` table referenced in the spec clarification does NOT exist in `prisma/schema.prisma`. M07's `BalanceService` (`apps/api/src/leave/balance.service.ts`) already computes `total`, `used`, `pending`, `available` per employee per vacation type per year using `VacationType.balance` + `Request` rows. Creating a dedicated table would be out of scope for a pure-aggregation module.
- **Alternatives considered:**
  - Create `leave_balances` table with a backfill migration — rejected (unnecessary scope, the spec itself says "No dedicated database table").
  - Inline raw SQL balance query — rejected (duplicates M07 logic with risk of divergence).
- **Implementation:** `EmployeeDashboardService` provides its own `BalanceService` instance (with `HolidayLookupService` + `WorkPlanResolverService` injected via `AnalyticsModule` imports).

---

## Decision 2: Working day computation for is_working_day and attendance_rate_this_month

- **Decision:** Query `workPlan.findFirst({ where: { isDefault: true, isActive: true } })`, extract its `workingDays` JSON array, then subtract dates returned by `HolidayService.getHolidayDatesForRange()`.
- **Rationale:** The spec (Clarification Session 2026-04-27) specifies "default work plan (`is_default = true`) `working_days` JSON config" as the basis for all working-day checks. `WorkPlanResolverService.resolveForEmployee()` is employee-specific; analytics is company-wide and must use the default plan directly.
- **Alternatives considered:**
  - Per-employee work plan for `active_today` computation — rejected (spec says "default work plan" for all admin metrics).
  - `BalanceService.workingDatesInRange()` — would work but requires an employee ID; not suitable for company-wide metrics.

---

## Decision 3: Injecting HolidayService into AnalyticsModule

- **Decision:** Import `HolidayModule` (which exports `HolidayService`) into `AnalyticsModule`. Call `HolidayService.getHolidayDatesForRange(start, end)` without a `departmentId` for company-wide holiday lookup.
- **Rationale:** `HolidayService` already handles multi-day expansion, recurring holiday materialization (Feb 29 rule), and inactive filtering. No need to reimplement.

---

## Decision 4: BalanceService dependency injection in AnalyticsModule

- **Decision:** `AnalyticsModule` imports `AttendanceModule` (exports `WorkPlanResolverService`) and `HolidayModule` (exports `HolidayService`). Then it provides its own `{ provide: HolidayLookupService, useClass: PrismaHolidayLookupService }` binding and `BalanceService` directly — without modifying `LeaveModule`.
- **Rationale:** `LeaveModule` does not export `BalanceService`. Rather than patching it (side effect), `AnalyticsModule` self-provisions the same dependency graph. NestJS allows multiple module-scoped instances of the same injectable.

---

## Decision 5: Module path — src/analytics/

- **Decision:** Place new files at `src/analytics/` following M09/M10/M11/M12/M13 convention.
- **Rationale:** Older modules (M04–M08) live at the root `src/<name>/`. Starting from M09, all new modules are nested under `src/`. Analytics (M15) follows this convention.

---

## Decision 6: attendance_rate_this_month — "elapsed" means yesterday and before

- **Decision:** Working days elapsed = days from the 1st of the current month **up to and including yesterday** (not today), matching "days that have already fully passed".
- **Rationale:** Today is still in progress; counting today as elapsed would make the rate artificially low if employees haven't checked in yet. Returns 0 on the 1st of the month (no completed working days).

---

## Decision 7: duration_minutes live calculation

- **Decision:** `duration_minutes` = `Math.floor((ref - checkInTime) / 60000)` where `ref = checkOutTime ?? new Date()`.
- **Rationale:** The spec says "live calculation" when not yet checked out. Using wall clock `new Date()` in the service gives the live elapsed minutes. Since the value is computed at request time, it changes on every API call until check-out is recorded.

---

## Decision 8: upcoming_birthdays year-end rollover — raw SQL via $queryRaw

- **Decision:** Compute the 7 upcoming (month, day) pairs in TypeScript. Use Prisma `$queryRaw` with `EXTRACT(MONTH FROM date_of_birth) = $month AND EXTRACT(DAY FROM date_of_birth) = $day` OR-conditions, then sort and truncate to 10 in application code.
- **Rationale:** Prisma's type-safe query API cannot express month/day cross-year birthday comparison without raw SQL. The 7 (month, day) pairs are small and safe to parameterize.

---

## Decision 9: balance_summary returns only unlocked types with any balance

- **Decision:** Return ALL active VacationTypes from `calculateForYear()`, including those with `total = 0` (e.g., locked types return 0/0/0/0 per BalanceService). Filter out entries where `unlocked = false` since they are invisible to the employee.
- **Rationale:** The spec says "Returns empty array if no leave types configured or no balance records exist." Types that haven't unlocked yet are effectively invisible. The `unlocked` flag from `BalanceService.calculateForYear()` tells us which to hide.
