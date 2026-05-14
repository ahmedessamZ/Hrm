# M08 Research & Decisions

**Feature:** M08 — Holiday API
**Date:** 2026-04-21
**Status:** All 10 decisions resolved; zero open NEEDS CLARIFICATION items.

---

## Decision 1 — HolidayLookupService reconciliation (M07 integration)

**Problem:** M07 already ships `HolidayLookupService` at `apps/api/src/leave/holiday-lookup.service.ts` with signature:

```typescript
abstract class HolidayLookupService {
  abstract getHolidayDates(year: number): Promise<Set<string>>;
}
```

M07's `LeaveModule` binds this abstract to `NoOpHolidayLookupService` (returns empty set). But the M08 spec (Business Rule 5) requires a richer method:

```typescript
getHolidayDatesForRange(startDate: Date, endDate: Date, departmentId?: string): Promise<Date[]>
```

These signatures are not drop-in compatible. The options considered were:

1. **Keep M07 interface as-is; M08 provides a new adapter that implements the existing interface, plus a richer M08-native method.** (Chosen.)
2. Extend the M07 interface to add `getHolidayDatesForRange` (breaks the M07 contract; cross-module refactor; requires M07 code changes).
3. Break the M07 interface entirely and rewrite M07's balance consumer to use the new method (heavier cross-module edit).

**Decision:** Option 1.

- `HolidayLookupService` (abstract, existing, UNCHANGED) stays in `apps/api/src/leave/holiday-lookup.service.ts`.
- A new concrete service `PrismaHolidayLookupService` in `apps/api/src/holiday/prisma-holiday-lookup.service.ts` extends `HolidayLookupService` and implements `getHolidayDates(year)` by delegating to `HolidayService.getHolidayDatesForRange(Jan 1 of year, Dec 31 of year, undefined)` and mapping the resulting `Date[]` to `Set<string>` of ISO YYYY-MM-DD strings.
- `HolidayService` (new, concrete, owned by M08) exposes the spec's richer `getHolidayDatesForRange(startDate, endDate, departmentId?)` for future consumers (e.g., M07 if/when it adopts it, M26 calendar UI, etc.).
- `LeaveModule` binding is swapped: `{ provide: HolidayLookupService, useClass: PrismaHolidayLookupService }` replaces the `NoOpHolidayLookupService` binding. This is the single cross-module edit and is a direct consequence of the M08 integration contract per Principle III.

**Rationale:** Minimizes blast radius, honors the M07 interface verbatim (no breakage in M07 tests or balance calc logic), and leaves room for M07 to adopt the richer method in a later opt-in change.

**Alternatives rejected:**
- Option 2: would require touching every M07 consumer and updating its balance tests — out of M08's scope.
- Option 3: same as option 2, plus risks breaking balance calculations already shipped.

---

## Decision 2 — Department scope hydration

**Problem:** The spec stores `departments` as JSONB (array of department UUIDs). The response Resource Shape requires hydrated `{ id, name }` objects, not raw UUIDs. Prisma has no `@relation` on a JSONB column.

**Decision:** The serializer hydrates departments via a secondary query per request boundary:

- **Detail endpoint (single row):** `prisma.department.findMany({ where: { id: { in: holiday.departments ?? [] } } })` → map back into the response.
- **List endpoint (N rows):** collect the union of all `departments` UUIDs across the page, run ONE `findMany`, build a `Map<uuid, Department>`, then hydrate each row from that map. This keeps list-endpoint queries at O(2) (holidays + one department lookup).

When `departments` is `null`, the response field is `null` (company-wide).

**Rationale:** JSONB-with-UUID-array was chosen in the spec's Clarification 1. Prisma cannot auto-hydrate from JSONB, so application-level hydration with a batched second query is the cleanest path. Cost is negligible at expected scale (≤50 active holidays × ≤20 departments).

**Alternatives rejected:**
- Storing `departments` as a `Department[]` Prisma `@relation` (would require a join table `holiday_departments` — heavier schema, contradicts the clarification's JSONB decision).
- Returning raw UUID arrays (breaks the API contract in the spec's Resource Shape examples).

---

## Decision 3 — Year filtering SQL strategy (recurring vs one-time)

**Problem:** When `year` param is provided, one-time holidays filter by exact year but recurring holidays match any year (with Feb 29 → Feb 28 substitution in non-leap years). The Feb 29 substitution can only be materialized in application code (PostgreSQL `make_date()` would fail on 2025-02-29).

**Decision:** Hybrid:

- In the SQL `WHERE` clause, filter by: `(is_recurring = true) OR (EXTRACT(YEAR FROM date) = :year)`.
- Post-fetch, in application code, for each recurring row, compute the materialized date: `month = EXTRACT(MONTH FROM date)`, `day = EXTRACT(DAY FROM date)`; apply the Feb 29 rule; emit as a new `Date` object for serialization.
- If the list endpoint returns both the stored `date` (in Admin Resource) AND a materialized date, admin serializer returns the stored `date` (source of truth); only `getHolidayDatesForRange()` and the employee endpoint emit materialized dates.

**Rationale:** Simpler than doing the substitution entirely in SQL (which would require a `CASE` expression on `make_date`). Keeps the Feb 29 logic in one unit-testable JS function.

**Alternatives rejected:**
- Pure SQL with `CASE WHEN`: cryptic, harder to test, fails loudly on Feb 29 without explicit handling.
- Pure application-side filtering: would over-fetch one-time holidays from other years unnecessarily.

---

## Decision 4 — Feb 29 materialization for recurring holidays

**Problem:** A recurring holiday stored as `2024-02-29` must resolve to some concrete date when the target year is non-leap (e.g., 2025, 2026, 2027).

**Decision:** Resolve to **Feb 28** in non-leap years (per spec Clarification 3). Implementation:

```typescript
function materializeRecurring(storedDate: Date, targetYear: number): Date {
  const m = storedDate.getUTCMonth(); // 0-indexed
  const d = storedDate.getUTCDate();
  if (m === 1 /* Feb */ && d === 29 && !dayjs(`${targetYear}-01-01`).isLeapYear()) {
    return new Date(Date.UTC(targetYear, 1, 28));
  }
  return new Date(Date.UTC(targetYear, m, d));
}
```

This helper is called everywhere a recurring holiday is materialized: year-filter list, employee list, `getHolidayDatesForRange()`, and by the `PrismaHolidayLookupService` adapter.

**Rationale:** Matches spec's explicit decision. Uses `dayjs.isLeapYear` (already in the workspace from M06).

---

## Decision 5 — Multi-day holiday expansion algorithm

**Problem:** Holidays with a non-null `end_date` span multiple days. `getHolidayDatesForRange()` must emit every date in the span that falls within the requested query window.

**Decision:** Algorithm (pseudocode):

```typescript
function expand(holiday, targetYear, windowStart, windowEnd): Date[] {
  const startMatdate = holiday.isRecurring
    ? materializeRecurring(holiday.date, targetYear)
    : holiday.date;
  const endMatdate = holiday.endDate
    ? (holiday.isRecurring ? materializeRecurring(holiday.endDate, targetYear) : holiday.endDate)
    : startMatdate;
  const dates: Date[] = [];
  for (let d = new Date(startMatdate); d <= endMatdate; d = addDays(d, 1)) {
    if (d >= windowStart && d <= windowEnd) dates.push(new Date(d));
  }
  return dates;
}
```

For ranges that span multiple years (e.g., Dec 28 2025 → Jan 5 2026), `getHolidayDatesForRange()` iterates over each year touched by the window and calls `expand` per year per holiday.

**Rationale:** Matches spec Clarification 2 (inclusive expansion; truncate to window).

**Edge cases covered:**
- `end_date < date` is prevented at the DTO layer (Zod refinement: `end_date >= date`).
- Recurring multi-day spanning a year boundary (e.g., Dec 31 → Jan 2 stored once) is out of scope — spec's Business Rule 1 matches by month-day, not year, and year-spanning stored dates cannot cleanly recur. Documented as an edge case in `holiday.service.spec.ts` (creation rejected if `is_recurring=true` and `end_date.year != date.year`).

---

## Decision 6 — `is_active` filter semantics

**Problem:** Where is `is_active = false` applied?

**Decision:** Per spec Clarification 4:

- Admin list (`GET /admin/holidays`): excludes inactive by default; pass `include_inactive=true` to return all.
- Admin detail (`GET /admin/holidays/:id`): always returns the holiday regardless of `is_active`.
- Admin update / delete: always permitted on inactive holidays.
- Employee list (`GET /employee/holidays`): inactive always excluded.
- `getHolidayDatesForRange()` (M07 integration): inactive always excluded.

Implementation: `HolidayRepository.findMany` accepts an `includeInactive` boolean param. Default behavior per call site: admin list `false` (unless explicitly `true`), everywhere else `false`.

**Rationale:** Matches spec; minimizes surprise in leave calculations.

---

## Decision 7 — `upcoming=true` semantics (employee endpoint)

**Problem:** The `upcoming=true` filter must handle multi-day holidays gracefully — an in-progress multi-day holiday should remain visible.

**Decision:** Filter rule: holiday qualifies if `materializedDate >= today` OR (`materializedEndDate != null` AND `materializedEndDate >= today`). `today` is the server's local date (TZ from env var, same as M06/M07).

Implementation lives in `holiday.service.ts`. The `today` source is a `TimeProvider` injectable (if one exists; else `new Date()` through a small wrapper for testability).

**Rationale:** Matches spec Clarification 5 including the "in-progress multi-day holidays remain visible" rule.

---

## Decision 8 — Duplicate warning mechanism

**Problem:** Spec Business Rule 4 says the service should warn (not block) on same-date + same-scope duplicates. How is "warn" surfaced?

**Decision:** Non-blocking; the service:

1. Logs a `Logger.warn` with the existing holiday's id and scope.
2. Returns the newly-created holiday as the response `data`, and attaches a top-level `warning: string` field on the response envelope describing the duplicate.

Concretely the response shape becomes:

```json
{
  "status": true,
  "message": "Holiday created successfully",
  "data": { /* HolidayResource */ },
  "warning": "A holiday already exists for 2025-09-23 with the same scope (company-wide)"
}
```

`warning?: string` is declared on `ApiResponse<T>` in `@hrm/types`, so it is a first-class, typed slot — not a repurposed `meta` entry.

**Rationale:** Non-blocking matches spec's "warn (not block)". A top-level `warning` field is typed, discoverable by the frontend, and semantically distinct from `meta` (which is reserved for pagination). Logger entry gives ops visibility.

**Alternatives rejected:**
- HTTP 409 — would block the create, contradicting spec.
- `meta.warning` — type lie (`PaginationMeta` has no such field); forces consumers to read a non-pagination value out of the pagination slot.
- Response header — harder for frontend to discover.

---

## Decision 9 — Admin list: `department_id` filter with JSONB containment

**Problem:** PostgreSQL JSONB containment (`@>` operator) is the idiomatic way to filter "holiday's `departments` array contains X," but Prisma's typed query builder does not expose `@>` directly for `Json?` fields.

**Decision:** Use `prisma.$queryRaw` (parameterized) for the list query when `department_id` filter is present, composing the where clause as:

```sql
WHERE (departments IS NULL OR departments @> to_jsonb(ARRAY[$1::uuid]::uuid[]))
```

For the default list (no `department_id` filter), use the normal Prisma query builder.

**Rationale:** Typed Prisma cannot express JSONB containment for array elements of UUIDs cleanly. `$queryRaw` with parameterized inputs is safe (no SQL injection) and gives us the correct PostgreSQL index usage (if a GIN index is added on `departments` in the migration).

**Side decision:** Migration adds `CREATE INDEX idx_holidays_departments ON holidays USING GIN (departments);` for fast containment lookups.

**Alternatives rejected:**
- Load all holidays into memory and filter in JS: fine at 50–500 holidays but scales poorly if the table grows.
- Store `departments` as a PostgreSQL `UUID[]` column: requires custom Prisma type mapping and loses the flexibility of JSON evolution.

---

## Decision 10 — CLAUDE.md Integrity (Principle I)

**Problem:** The `speckit-plan` workflow's default Phase 1 step 3 runs `.specify/scripts/bash/update-agent-context.sh claude`, which mutates `CLAUDE.md`. Constitution Principle I forbids this during feature work.

**Decision:** SKIP Phase 1 step 3 entirely for this plan (same approach as M07's research.md Decision 9). M08 context lives in `specs/008-holidays/` (spec + plan + research + data-model + contracts + quickstart) — the spec-driven artifacts already satisfy Principle II, and skipping the script avoids the Principle I violation.

**Rationale:** Principle I is NON-NEGOTIABLE. The spec-kit default violates it and is tracked as a deferred TODO in the constitution's Sync Impact Report. M08 follows the same mitigation as M07.

---

## Open NEEDS CLARIFICATION

None. All 10 decisions are resolved and traceable to either the spec's Clarifications section or the constitution.

---

## References

- [spec.md](./spec.md) — feature specification with 5 ratified clarifications (2026-04-21)
- [.specify/memory/constitution.md](../../.specify/memory/constitution.md) — v1.0.0, Principles I–V
- [specs/007-leave-requests/plan.md](../007-leave-requests/plan.md) — precedent for Principle I mitigation, cross-module scoping pattern
- [apps/api/src/leave/holiday-lookup.service.ts](../../apps/api/src/leave/holiday-lookup.service.ts) — M07's existing abstract interface
- [apps/api/src/rbac/constants/permissions.ts](../../apps/api/src/rbac/constants/permissions.ts) — `HOLIDAYS_*` keys already defined
