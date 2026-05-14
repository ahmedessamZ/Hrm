# Phase 0 Research — M06 Attendance & Work Plans

Resolves all `NEEDS CLARIFICATION` items and records non-obvious design decisions that shape the data model, services, and task breakdown. Cross-referenced by `plan.md` and `data-model.md`.

All five ambiguities raised in `/speckit-clarify` (Session 2026-04-20) are already resolved inside `spec.md` > `## Clarifications`. The items below are the remaining design decisions that the spec does **not** prescribe but the implementation must fix.

---

## 1. Timezone library and date math

**Decision:** Add `dayjs` (+ `utc` + `timezone` plugins) to `apps/api/package.json`. Create a thin wrapper at `apps/api/src/common/time/time.service.ts` (or `apps/api/src/attendance/utils/time.util.ts` if feature-scoped only) that reads the deployment `TZ` once from `ConfigService` and exposes: `now(): Dayjs`, `today(): Dayjs` (date-only), `parseHm(hm: string, onDate: Dayjs): Dayjs`, `diffMinutes(a, b)`, `formatIso(d)`, and `monthRange(yyyymm)`. **All attendance service code must use this wrapper — never `new Date()` directly.**

**Rationale:** The clarification fixed the `TZ` env var as the single source of truth for "today" / "current time". Native `Date` plus `Intl.DateTimeFormat` would work but requires stitching together raw UTC offsets for DST-aware math. `dayjs` + `timezone` gives a 3-line `dayjs.tz('2026-04-20', 'Africa/Cairo')` with correct DST handling and is ~7 KB gzipped — cheaper than `luxon` (~25 KB) and simpler than `date-fns-tz`'s fp API. The codebase has no existing date library, so there is no inconsistency cost.

**Alternatives considered:**
- **`luxon`** — more full-featured but larger; overkill for the ~4 operations we need.
- **`date-fns` + `date-fns-tz`** — equivalent capability; more imports per call site.
- **Pure Node + `Intl.DateTimeFormat`** — doable but every late-minute calculation becomes error-prone string parsing.
- **Push math into PostgreSQL with `AT TIME ZONE`** — scatters domain logic into raw SQL; harder to unit test.

**Config change:** Add `TZ: z.string().default('UTC')` to `apps/api/src/config/env.validation.ts`. `ConfigService.get('TZ')` will return the deployment zone.

---

## 2. Attendance delete semantics and audit FK integrity

**Decision:** Attendance is **hard-deleted** by `DELETE /api/v1/admin/attendance/:id`. The companion `attendance_audits` row captures the full `before_json` snapshot before the delete, inside the same Prisma transaction. The FK `attendance_audits.attendance_id` is **nullable** with `ON DELETE SET NULL` so the audit row survives the target's removal. `before_json` preserves the original id for forensic lookup.

**Rationale:** The spec does not introduce a `deleted_at` on `attendances`, and clarification Q5 fixed the audit trail as the single source of history. Adding soft delete would add a `deleted_at IS NULL` filter to every admin/employee query for negligible extra safety (the audit already has the before-state). Keeping the delete action real matches the spec's verb ("Delete") and the existing pattern (employees use soft delete but attendances are a high-churn operational table).

**Alternatives considered:**
- **Soft delete on `attendances`** — extra filter on every query (admin list, employee list, check-in duplicate check, stats aggregation, etc.). No benefit given the audit trail covers history.
- **`ON DELETE CASCADE` on audits** — destroys the trail whenever a record is deleted; unacceptable for compliance.
- **`ON DELETE RESTRICT`** — blocks the admin delete path and forces a soft-delete workaround. Worse DX, same outcome.

---

## 3. Attendance permission key for DELETE

**Decision:** Add a new permission constant `ATTENDANCE_DELETE = 'attendance.delete'` to `apps/api/src/rbac/constants/permissions.ts`, append it to `DEFAULT_PERMISSIONS` in `seed-data.ts`, and grant it to the default HR Manager role alongside the other `attendance.*` keys. Gate `DELETE /api/v1/admin/attendance/:id` on this key.

**Rationale:** The currently seeded attendance permissions (`view`, `create`, `update`, `view-reports`) have no `delete`. Reusing `attendance.update` for deletion blurs the audit story (a role with "edit" rights unintentionally gains "destroy" rights). The rest of the codebase seeds `*.delete` per resource (see `departments.delete`, `positions.delete`, `work-plans.delete`). Adding the missing peer is a one-line change, seed-idempotent, and aligns the RBAC surface.

**Endpoint → permission map:**

| Method + Path | Permission |
|---|---|
| `GET /admin/attendance` | `attendance.view` |
| `POST /admin/attendance` | `attendance.create` |
| `PUT /admin/attendance/:id` | `attendance.update` |
| `DELETE /admin/attendance/:id` | `attendance.delete` *(new)* |
| `GET /admin/attendance/stats` | `attendance.view-reports` |
| `GET /admin/work-plans` | `work-plans.view` |
| `POST /admin/work-plans` | `work-plans.create` |
| `GET /admin/work-plans/:id` | `work-plans.view` |
| `PUT /admin/work-plans/:id` | `work-plans.update` |
| `DELETE /admin/work-plans/:id` | `work-plans.delete` |
| `POST /admin/work-plans/:id/assign` | `work-plans.assign` |

Employee endpoints use only `EmployeeGuard` (JwtAuthGuard runs globally) — no per-endpoint permission.

---

## 4. Concurrency: preventing double check-in / double check-out

**Decision:** Wrap check-in and check-out service methods in a Prisma interactive transaction (`prisma.$transaction(async tx => ...)`). Inside the transaction, the first step is a conditional write guarded by the unique `(employee_id, date)` constraint on `attendances`:

- **Check-in:** `tx.attendance.create({...})` — if a row already exists for `(employee_id, today)`, Prisma throws `P2002` which the service maps to `BadRequestException("Already checked in today")`.
- **Check-out:** `tx.attendance.updateMany({ where: { employee_id, date: today, checkOutTime: null }, data: {...} })`. If `count === 0`, throw `BadRequestException("Not checked in today")`. The `updateMany` + `where checkOutTime: null` guarantees only the open row is closed, even under concurrent requests.

**Rationale:** Traditional SELECT-then-INSERT has a TOCTOU race when a mobile client and a desktop client hit the endpoint simultaneously. The unique constraint turns the race into a deterministic failure. `updateMany` with a `checkOutTime: null` predicate is atomic at the row level — two concurrent check-outs race for the update, and the one that lands second sees `count === 0`.

**Alternatives considered:**
- **Advisory lock** (`pg_advisory_xact_lock`) — heavier, DB-specific, adds latency.
- **Application-level mutex (Redis)** — introduces a new dependency for two endpoints.
- **Read-then-write in a `REPEATABLE READ` transaction** — Prisma supports isolation levels but the retry logic is awkward; unique constraint is simpler.

---

## 5. Duration polling endpoint throttling

**Decision:** Apply `@Throttle({ default: { limit: 120, ttl: 60_000 } })` to `GET /api/v1/employee/attendance/duration`. This allows up to 120 requests per 60-second window per IP — twice the spec's documented 60s poll interval, leaving headroom for retries and tab reloads, while blocking abusive clients.

**Rationale:** The spec says the frontend polls every 60 seconds, so ~1 req/min is the baseline. The global ThrottlerModule default is 100 req/min; explicit per-route override signals intent and is more permissive than relying on the global limit (the employee may legitimately open multiple tabs). 120 is a conservative 2× headroom.

**Alternatives considered:**
- **Rely on the global 100 req/min** — leaves employees with multiple tabs throttled incorrectly after ~5 min.
- **Cache the response in Redis for 30s** — adds infra and hides the live nature of the value (the whole point of polling is to see the current duration).
- **Push via WebSocket** — bigger feature; out of scope for M06.

---

## 6. Work plan `working_days` storage format

**Decision:** Store `working_days` as a JSONB array of lowercase English weekday strings: `["sunday", "monday", "tuesday", "wednesday", "thursday"]`. Validate membership against a Zod `z.enum([...])`. Service-layer helper `isWorkingDay(dayjs.Dayjs, string[])` maps `dayjs.format('dddd').toLowerCase()` against the array.

**Rationale:** The spec's JSON examples already show this format. Lowercase English is locale-neutral (frontend/i18n translates for display). JSONB over a separate `work_plan_days` join table is justified because the list is tiny (≤7), never queried as a filter, and never joined to other tables.

**Alternatives considered:**
- **Bitmask `INTEGER`** (Sun=1, Mon=2, … Sat=64) — compact but opaque; harder to read in SQL dumps.
- **Array of integers (0–6)** — matches `Date.getDay()` but loses readability.
- **Separate `work_plan_days` table** — over-normalized for 1–7 values per plan.

---

## 7. Default work plan uniqueness enforcement

**Decision:** Enforce the "only one `is_default = true`" rule at the **service level** inside a transaction: when a create/update sets `is_default = true`, first run `tx.workPlan.updateMany({ where: { isDefault: true, id: { not: current } }, data: { isDefault: false } })`, then upsert the new default. No DB-level partial unique index.

**Rationale:** A partial unique index (`CREATE UNIQUE INDEX ... WHERE is_default`) would force the service to unset-then-set in two separate statements (no atomic swap), producing transient no-default states under concurrent writes. The service-side pattern in a single transaction is atomic, portable, and mirrors how other "singleton-flag" tables are typically managed.

**Alternatives considered:**
- **Postgres partial unique index** — requires careful ordering to avoid "two defaults for one instant" errors.
- **Trigger** — DB-specific, untested in the codebase's migration flow.

---

## 8. Employee work plan assignment: overlap resolution

**Decision:** When `POST /admin/work-plans/:id/assign` is called with `effective_from`, for each supplied `employee_id` the service runs a transaction that:

1. Finds every existing `employee_work_plans` row for that employee where `effective_to IS NULL OR effective_to >= new_effective_from`.
2. For each overlapping row, sets its `effective_to = new_effective_from - 1 day`.
3. Inserts the new row with the supplied `effective_from` and `effective_to`.

If the supplied `effective_from` is **before** an existing row's `effective_from`, the service throws `BadRequestException("Cannot assign a work plan that starts before an existing assignment")` — the spec's wording suggests forward-only assignment, and retroactive re-assignment is out of scope.

**Rationale:** The spec's Business Rule #2 says "existing overlapping assignments for those employees are ended (effective_to set to day before new effective_from)" — this is exactly that, plus the forward-only guard.

**Alternatives considered:**
- **Allow retroactive reassignment** — would invalidate historical attendance records that reference the superseded plan; out of scope until explicitly requested.
- **Interval-tree structure** — over-engineered for the expected volume.

---

## 9. Monthly stats: how `expected_working_days` is computed

**Decision:** Compute `expected_working_days` for a given `(employee_id, year, month)` as:

```text
1. Determine the employee's active work_plan for each day in the month via employee_work_plans + fallback to the default work_plan (same resolution as check-in logic).
2. For each day D in [month_start … month_end]:
     dow = dayjs(D, TZ).format('dddd').lower()
     if work_plan_for_day(D).working_days.includes(dow):
       expected_working_days += 1
       expected_working_hours += duration_of(work_plan_for_day(D))
3. Return expected_working_days, expected_working_hours
```

The month range is computed in deployment `TZ`. If an employee has multiple work plans during the month (mid-month reassignment), each day uses its own plan; `expected_working_hours` is the sum of per-day plan durations, not `expected_working_days * one_plan_duration`.

**Rationale:** The spec's "Monthly Stats Calculation" pseudo-code assumes a single plan per month. The clarified design for employee-work-plan assignment allows mid-month switches, so the stats computation must day-walk. Cost is O(31) per request — trivial.

**Alternatives considered:**
- **Use only the plan active on the first day of the month** — simpler but inaccurate for employees who change schedules mid-month.
- **Pre-compute nightly and cache** — premature optimization.

---

## 10. Test scope: service-level unit tests only

**Decision:** Follow the M05 precedent: ship **service unit tests only** (`*.service.spec.ts`, co-located under `tests/`) with a mocked `PrismaService` and a mocked `time.util.ts`. No controller-spec or e2e specs are authored in M06. The spec's acceptance criteria about 401/403/404/409/422 and audit trail writes are verified at the service level by asserting the thrown exception class and the call signature to the mocked `prisma.attendanceAudit.create`.

**Rationale:** Identical to M05 §4 — e2e harness is M32's scope. Introducing supertest here would duplicate the setup work.

**Impact on spec:** Acceptance criteria phrased as "E2E tests cover …" are **deferred to M32**. The spec text is left as-is and this deviation is surfaced in the final planning report.

**Alternatives considered:**
- Supertest e2e in M06 — defers but duplicates M32.
- Skip tests — contradicts `CLAUDE.md` + acceptance criteria.

---

## 11. Pagination param naming

**Decision:** Use `per_page` for the query parameter and `limit` inside the response `meta` — matching M04/M05 precedent. No deviation. Admin attendance list defaults to `per_page: 15, max: 100`. Employee attendance list defaults to `per_page: 31, max: 31` (spec wording).

**Rationale:** See M05 research §5. Consistency with M04/M05 outweighs the per_page/limit dual naming.

---

## 12. Auto-cleanup of stale check-ins (explicit non-decision)

**Decision:** No scheduled job is introduced. Forgotten check-outs are surfaced to admin via the list endpoint's `check_out_time IS NULL` filter (admin can add `is_late=true` or rely on the row being visible). This matches clarification Q1 answer D.

**Rationale:** Adding `@nestjs/schedule` cron jobs now would scope-creep M06 and introduces an execution-order concern (what if the server is down at end-of-day?). The admin-correction pathway is sufficient per the clarification.

---

## Summary of new dependencies

| Package | Version | Scope | Reason |
|---|---|---|---|
| `dayjs` | `^1.11.13` | `apps/api` runtime | Timezone-aware date math with DST handling |

No new dev dependencies. No workspace-root changes.

---

## Config changes

- `apps/api/src/config/env.validation.ts` → add `TZ: z.string().default('UTC')`.
- `.env.example` (create or update if present) → document `TZ=Africa/Cairo` or similar.

---

## Permission seed change

- `apps/api/src/rbac/constants/permissions.ts` → add `ATTENDANCE_DELETE: 'attendance.delete'`.
- `apps/api/src/rbac/prisma/seed-data.ts` → append seed item to `DEFAULT_PERMISSIONS` in the Attendance group. Append to the HR Manager role in `DEFAULT_ROLE_PERMISSIONS` (or whichever role already holds `attendance.update`). Seed is idempotent (`upsert`) so re-running is safe.
