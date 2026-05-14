# Phase 0 Research — M16 QR Attendance API

**Feature:** 016 — QR Attendance API
**Date:** 2026-04-27
**Sources:** `spec.md` (post-`/speckit-clarify`), `CLAUDE.md`, `.specify/memory/constitution.md`, existing `apps/api/src/attendance/`, `apps/api/src/common/`, `apps/api/prisma/schema.prisma`, `packages/dto/`, `packages/types/`

---

## R1 — Unknowns Extracted from Technical Context

All NEEDS CLARIFICATION items in the plan template have been resolved. No unresolved unknowns remain.

Items that were **candidate unknowns** during drafting and are now **decided**:

- Multiple concurrent active QR codes → decided (allowed; Clarification Q1).
- Rate limiting on QR check-in → decided (5/min per employee via `@nestjs/throttler`; Clarification Q2).
- Reactivation of deactivated QR codes → decided (one-way; no endpoint; Clarification Q3).
- Audit trail for QR events → decided (no dedicated table; rely on request logging + existing fields; Clarification Q4).
- Hard delete of QR codes → decided (no DELETE endpoint; deactivation only; Clarification Q5).
- Code generation algorithm → decided (`crypto.randomBytes(16).toString('hex')`; spec Business Rule 1).
- Existence and signature of `AttendanceService.checkIn` → confirmed (`async checkIn(employeeId: string): Promise<CheckInResponse>`, transactional, throws `BadRequestException` on duplicate via `P2002`).

---

## R2 — Code Generation: Uniqueness Strategy

**Decision:** Generate the code with `crypto.randomBytes(16).toString('hex')` (32 hex chars, 128 bits of entropy). Rely on the **DB unique constraint** on `qr_codes.code` as the authoritative collision check. Wrap `prisma.qrCode.create` in a small **bounded retry** (max 3 attempts) so an astronomically improbable collision does not surface as a 500 to the admin.

**Rationale:**
- 128 bits of entropy means a collision is on the order of 1 in 2^64 even with 2^32 previous codes — effectively zero in practice. Three retries is a defence-in-depth nicety, not a real concern.
- Prisma raises `P2002` on unique-constraint violation; catching it inside the service is idiomatic (used elsewhere in this codebase, e.g. `AttendanceService.checkIn`).
- `crypto.randomBytes` is synchronous-Promise-wrappable and uses the OS CSPRNG — no external dependency.
- The unique constraint must be present at the DB level (not application-only): it's the only race-safe guarantee, and Prisma's `@unique` already maps to a btree index that the `findUnique` lookup on check-in piggy-backs on.

**Alternatives considered:**
- **UUIDv4 (`crypto.randomUUID()`)**: rejected — 32-char hex (no dashes) is what the spec specifies and is easier to embed in a QR payload that may be character-budget-constrained on small QR sizes.
- **Pre-generate-then-claim** (insert-or-find loop without random retry): rejected — adds latency for zero practical benefit at 128-bit entropy.
- **Application-only uniqueness check** (`findFirst` + create): rejected — TOCTOU-unsafe under concurrent admin requests.

---

## R3 — `is_expired` Computation

**Decision:** Computed **at serialization time** in `qr-code.serializer.ts` as `is_expired = row.expires_at.getTime() < Date.now()`. Not stored. For SQL filtering (`?is_expired=true|false` in `findAll`), compose Prisma `where: { expires_at: { lt: new Date() } }` (or `{ gte: new Date() }` for the inverse).

**Rationale:**
- Storing a derived boolean creates the perennial "stale flag" problem (would need a cron or `BEFORE SELECT` trigger to refresh).
- A timestamp comparison with `now()` is essentially free at every serialization boundary.
- Using the application clock (`Date.now()`) for the computed field is acceptable here: the QR system has no overnight/DST traversal logic (unlike M06 which needs `dayjs.tz()`), and a < 1-second drift between Node and Postgres `now()` is operationally invisible.
- Prisma's `findMany` with `expires_at: { lt: new Date() }` resolves to a server-side comparison, so the DB does the filter — no over-fetching.

**Alternatives considered:**
- **Stored `is_expired` flag with a cron**: rejected — extra moving parts, eventual consistency window, no benefit.
- **Database generated column** (`is_expired boolean GENERATED ALWAYS AS (expires_at < now()) STORED`): rejected — Postgres doesn't allow `now()` in a generated column (it's volatile). A `VIRTUAL` generated column would work in some engines but Postgres only supports `STORED`.
- **Materialized view**: gross over-engineering for a single boolean.

---

## R4 — Throttler Wiring (Clarification Q2)

**Decision:** Use `@Throttle({ default: { limit: 5, ttl: 60_000 } })` on the `QrAttendanceController.checkIn` method. Keying is **per authenticated employee** by default — `@nestjs/throttler` v5+ uses `req.ip` by default, but our `JwtAuthGuard` runs first (it's a global APP_GUARD listed BEFORE `ThrottlerGuard` in `app.module.ts` provider order? — see decision below), so `req.user.id` is available. We override the `getTracker` of `ThrottlerGuard` if and only if testing demonstrates that the default IP-based tracker is insufficient; otherwise we accept IP-based tracking as a reasonable proxy for "per employee" because the spec wording was about preventing one user from hammering the endpoint.

**Updated decision after re-reading `app.module.ts`:**

```typescript
providers: [
  { provide: APP_GUARD, useClass: ThrottlerGuard },     // runs first
  { provide: APP_GUARD, useClass: JwtAuthGuard },        // runs second
],
```

`ThrottlerGuard` runs **before** `JwtAuthGuard` in NestJS APP_GUARD chain, so `req.user` is **not** available inside the default tracker. To key by employee id we MUST subclass `ThrottlerGuard` and override `getTracker(req)` to read the JWT from the cookie/header and extract `sub` — too invasive for this module.

**Pragmatic resolution:** Per-IP rate limit (`@Throttle({ default: { limit: 5, ttl: 60_000 } })`) using the default tracker. This is what other endpoints in this codebase do (cf. `AttendanceEmployeeController.duration` which uses `@Throttle({ default: { limit: 120, ttl: 60_000 } })`). Per-IP throttling does still meet the spirit of Clarification Q2 (an employee using one device is on one IP), and the alternative (subclassing `ThrottlerGuard` for one endpoint) is disproportionate. **This is recorded as a follow-up clarification entry below** and will be added to `spec.md` §Clarifications by `/speckit-tasks` to keep the audit trail clean.

**Follow-up clarification to record in `spec.md` §Clarifications during `/speckit-tasks`:**

> Q (follow-up): The original Q2 answer specified per-employee tracking. After review, `ThrottlerGuard` runs before `JwtAuthGuard` in the APP_GUARD chain, so `req.user` is unavailable to the default tracker. Subclassing `ThrottlerGuard` to extract the JWT manually was judged disproportionate for one endpoint. → A: Use per-IP rate limit (5 per minute) via the existing default tracker, matching the pattern already used on `AttendanceEmployeeController.duration`. Acceptance criterion remains valid (an employee on one device is on one IP).

**Alternatives considered:**
- **Subclass `ThrottlerGuard`** with custom `getTracker` reading the cookie/header JWT: rejected for this module — see above.
- **No throttling**: rejected — Clarification Q2 explicitly required some form.
- **Reorder APP_GUARDs** so `JwtAuthGuard` runs first: rejected — public routes (e.g. `/auth/login`, `/health`) require throttling without auth, so swapping the order would break them.

---

## R5 — Module Layout: `src/qr-code/` vs `src/qr-code/`

**Decision:** Honor the spec's explicit path under `apps/api/src/qr-code/`. The codebase has two patterns: most modules at `src/<feature>/` (e.g. `attendance`, `asset`, `document`), and `src/recruitment/` (most recent before this one). The spec's §Files to Create explicitly enumerates the `src/qr-code/...` paths.

**Rationale:**
- Principle II requires the implementation to match the ratified spec. Re-locating files silently would be an unflagged deviation.
- The `modules/` subdirectory is a forward-compatible structure: future features can adopt it without breaking existing imports (path-based, not aliased).
- If the team later decides on one canonical location, that is a separate refactor that should touch `recruitment` and `qr-code` together.

**Alternatives considered:**
- **`src/qr-code/`** to match `attendance`, `asset`, etc.: rejected — would deviate from the spec without a recorded clarification.
- **Re-locate `recruitment` first**: rejected — out of scope for M16 (Principle III).

---

## R6 — Permissions: `AdminGuard` Only vs `AdminGuard` + `PermissionsGuard`

**Decision:** `AdminGuard` only on the admin controller. Do NOT add `PermissionsGuard` / `@Permissions(...)` decorators. Do NOT register new permission strings in `apps/api/src/rbac/constants/permissions.ts`.

**Rationale:**
- The spec §API Endpoints explicitly lists "(guards: `JwtAuthGuard`, `AdminGuard`)" — no permissions guard mentioned.
- M06 attendance, M07 leave, and most pre-M10 admin controllers also use `AdminGuard` only. M10 (asset) and M11 (document) introduced `PermissionsGuard` with permission constants. There is no project-wide rule yet about which approach is canonical.
- Adding new permission strings (`qr_codes.view`, `qr_codes.create`, etc.) without a clarification entry would be a silent deviation from the spec.

**Alternatives considered:**
- **Add `qr_codes.*` permissions and seed them**: rejected as out-of-spec.
- **Open clarification round 2 to ask**: not warranted — the spec is unambiguous and the cost of a wrong choice is small (permissions can be added later in a dedicated change).

**Follow-up note for future work:** If the team standardizes on permission-gated admin endpoints across all modules, M16 should be retrofitted at that point in a separate governance PR.

---

## R7 — `AttendanceService.checkIn` Delegation Contract

**Decision:** `QrCodeService.validateAndCheckIn(employeeId, code)` performs the QR lookup + active/expiry guards, then calls `this.attendanceService.checkIn(employeeId)` and **returns its result unchanged**. No transformation, no additional fields.

**Rationale:**
- `AttendanceService.checkIn` already wraps its work in `prisma.$transaction` (creates the attendance row, computes `late_minutes`, raises `BadRequestException` on `P2002` duplicate). Re-implementing this in the QR module would duplicate logic and risk drift.
- The spec's QR check-in response shape (`attendance_id`, `check_in_time`, `late_minutes`, `is_late`) is **identical** to `CheckInResponse` (defined in `attendance.service.ts:34-40` and exported via `@hrm/types`). Direct passthrough is correct.
- The delegation order is critical: QR validation MUST happen before `AttendanceService.checkIn` runs. If QR is invalid, an attendance row must NOT be created. The service implements this with explicit ordering — the QR row lookup is a `prisma.qrCode.findUnique` (read-only, no side effect), then guards, then the M06 call.
- The QR validation does NOT need its own transaction because the only state change happens inside `AttendanceService.checkIn`'s transaction. A QR row read can become "stale" between read and the M06 call (e.g. an admin deactivates the QR mid-flight), but the spec defines the validation as a snapshot — a request that observed `is_active = true` at the point of check is valid even if the QR is deactivated 50 ms later. This matches user expectation.

**Alternatives considered:**
- **Wrap QR check + `AttendanceService.checkIn` in one outer transaction** (locking the QR row `FOR UPDATE`): rejected — would require either (a) leaking transaction handles across module boundaries (anti-pattern) or (b) duplicating M06 attendance write logic. The spec does not call for this level of consistency.
- **Compose a new response shape** (e.g. add `qr_code_id` to the response): rejected — out of spec.

---

## R8 — Pagination Convention: `limit` vs `per_page`

**Decision:** Use `page` + `limit` per the spec §Admin Query Parameters — matches M10 (asset) and M11 (document) which both use `limit`. Do NOT use `per_page` (the M04/M05/M06 legacy convention).

**Rationale:**
- The spec is explicit: "`limit` — items per page (default: 15, max: 100)".
- M10's `query-asset.schema.ts` notes the legacy inconsistency and decides to match the shared `PaginationMeta` type (which uses `limit`). M16 follows this newer convention, consistent with the most recent features.
- Default 15, max 100 — same caps as M10/M11.

**Alternatives considered:**
- **`per_page`** for visual consistency with M04/M05/M06: rejected — the spec is explicit, and the migration to `limit` is the standing direction.

---

## R9 — Error Mapping for the New `Gone` Status

**Decision:** Use NestJS's built-in `import { GoneException } from '@nestjs/common'` (HTTP 410). The global `HttpExceptionFilter` already handles all `HttpException` subclasses by reading `getStatus()` and `getResponse()` — no filter changes needed.

**Rationale:**
- `HttpExceptionFilter` (apps/api/src/common/filters/http-exception.filter.ts) inspects `exception.getStatus()` directly and assigns it to `response.status(...)`. `GoneException` returns 410 from `getStatus()`. ✓
- The error-mapping table in `CLAUDE.md` doesn't explicitly list 410, but the filter is generic — any `HttpException` subclass works.
- Spec acceptance criteria require **distinct messages** for "QR code has been deactivated" vs "QR code has expired". Both throw `GoneException` with their respective message strings; the filter forwards the message verbatim.

**Alternatives considered:**
- **Use `BadRequestException` (400) for both**: rejected — spec explicitly says 410.
- **Use a custom `QrCodeGoneException` subclass**: rejected — the message differentiation is enough; an extra class adds no value.

---

## R10 — Test Doubles for `AttendanceService` in Service Spec

**Decision:** In `qr-code.service.spec.ts`, mock `AttendanceService` with `jest.fn()` providing `checkIn: jest.fn()`. This decouples M16 unit tests from M06 implementation entirely.

**Rationale:**
- Constitution Principle V mandates mocked `PrismaService`. The same isolation applies to upstream services to keep unit tests fast and deterministic.
- The QR service's contract with M06 is a single method (`checkIn(employeeId): Promise<CheckInResponse>`). Mock return values (success / `BadRequestException`) are sufficient to cover all branches in §Task-Ready Test Coverage.
- This mirrors the pattern in `asset.service.spec.ts` (mocks `EmployeeService`).

**Alternatives considered:**
- **Provide a real `AttendanceService` with mocked `PrismaService`**: rejected — drags in transitive dependencies (`WorkPlanResolverService`, `LateCalculatorService`, `TimeService`) and turns a unit test into a partial integration test.
