# Implementation Plan: M16 — QR Attendance API

**Branch**: `feature/016-qr-integration` | **Date**: 2026-04-27 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/016-qr-attendance/spec.md`

## Summary

M16 delivers a backend-only QR-code-based check-in mechanism. HR admins generate time-limited QR codes (default 10 hours, max 24); employees POST a scanned `code` to a dedicated endpoint that validates existence, active state, and expiry, then **delegates to the existing `AttendanceService.checkIn(employeeId)` from M06** — re-using the proven work-plan/late-minute pipeline rather than duplicating attendance logic. Codes are 32-hex random strings (`crypto.randomBytes(16).toString('hex')`) with a unique DB constraint. Multiple active QRs may coexist. Deactivation is permanent (one-way); there is no DELETE endpoint and no separate audit table — `generated_by`, `created_at`, `is_active`, the `LoggingInterceptor`, and the M06 attendance row already give full traceability. **Per-IP throttling** (5 req/min via `@nestjs/throttler` default tracker — per-employee keying is not feasible because `ThrottlerGuard` runs before `JwtAuthGuard` in the APP_GUARD chain; see research.md §R4) protects the check-in endpoint. Implementation follows the established Controller → DTO (Zod from `@hrm/dto`) → Service → Prisma layering with two controllers (admin + employee) sharing one service.

## Technical Context

**Language/Version**: TypeScript 5 (strict) on Node.js 20 LTS
**Primary Dependencies**: NestJS 10, Prisma 5, Zod (via `@hrm/dto`), `@nestjs/throttler` (already in `AppModule`), `@hrm/types`, Node `crypto` (built-in)
**Storage**: PostgreSQL 15 via Prisma — one new table (`qr_codes`)
**Testing**: Jest 29 + ts-jest — service-layer unit tests with mocked `PrismaService` and `AttendanceService` (per Constitution Principle V)
**Target Platform**: Linux server (container), single-tenant per deployment (no multi-tenancy, no feature flags)
**Project Type**: Web-service module inside `apps/api` of an existing monorepo (Turborepo + pnpm)
**Performance Goals**: Not explicitly quantified by the spec. Design targets: QR check-in p95 < 250 ms (one indexed lookup by `code` + the existing M06 transaction); admin list p95 < 200 ms at ≤ 5k QR rows. Formal NFR validation deferred to M32 (testing infrastructure).
**Constraints**: `expires_in_hours` ∈ [1, 24] (default 10); per-employee rate limit 5/min on QR check-in; QR codes retained indefinitely once generated (no purge job in scope); QR validation does **not** include any geofence or device check.
**Scale/Scope**: PaaS single-tenant per deployment. Expected per-tenant: ≤ 10 HR admins, ≤ 5k employees, ≤ 10 QR codes/day × 24-hour TTL → tens of thousands of rows over a few years; well within a single PG btree index.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Applies to M16? | Compliance |
|-----------|-----------------|------------|
| I. CLAUDE.md Integrity (NON-NEGOTIABLE) | Yes | **PASS** — this plan does NOT run `.specify/scripts/bash/update-agent-context.sh` (per the constitution's Sync Impact Report deferred TODO). No artifact in this feature edits, appends to, or deletes `CLAUDE.md`. |
| II. Spec-Driven Development | Yes | **PASS** — all artifacts (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`) live under `specs/016-qr-attendance/`. The five clarifications from `/speckit-clarify` (2026-04-27 session) are recorded in `spec.md` §Clarifications and ratified into `## Business Rules`, `### Out of scope`, and `## Acceptance Criteria`. No silent deviation. |
| III. Module Scope Discipline | Yes | **PASS** — M16 creates only the `QrCode` Prisma model, the `qr_codes` table migration, and code under `apps/api/src/qr-code/`. The lone cross-module touch is **adding one inverse relation to `Admin`** (`qrCodes QrCode[]`) — required because `QrCode.generatedBy` references `Admin.id`. This is the same pattern used by M11 (`createdFolders`, `createdDocuments` on `Admin`) and is a direct consequence of the feature's contract. **No new tables for other modules** are created. M06's `AttendanceService` is **imported and called**, not modified. |
| IV. Architectural Conventions Are Normative | Yes | **PASS** — Controller → DTO → Service → Prisma layering; `@hrm/dto` Zod schemas; existing guards (`JwtAuthGuard` global + `AdminGuard` / `EmployeeGuard`); `ResponseInterceptor` and `HttpExceptionFilter`; UUID PKs; snake_case columns via `@map`; `created_at` / `updated_at` (note: spec schema omits `updated_at` — see Complexity Tracking justification below); no `tenant_id`, no feature flags, no plan tiers. |
| V. Service-Layer Test Coverage | Yes | **PASS** — every branching `QrCodeService` method has a unit test enumerated in §Task-Ready Test Coverage. The spec's e2e acceptance criteria (M32 e2e harness not yet available) are mirrored by service-level unit tests of the same logic path, per Principle V's carve-out. |

**Initial gate: PASS.** Proceeding to Phase 0.

### Post-Design Re-Check (2026-04-27)

After Phase 0 (`research.md`) and Phase 1 (`data-model.md`, `contracts/`, `quickstart.md`) were produced:

- **Principle I (CLAUDE.md Integrity)** — PASS. No artifact in this feature touches `CLAUDE.md`. Phase 1 step 3 (`update-agent-context.sh`) was deliberately skipped; see §Notes.
- **Principle II (Spec-Driven Development)** — PASS. `spec.md` §Clarifications has the 2026-04-27 session with five Q/A entries; every clarification is reflected in §Business Rules / §Out of scope / §Acceptance Criteria.
- **Principle III (Module Scope Discipline)** — PASS. Only the `QrCode` model is added. The single cross-module edit (`Admin.qrCodes` inverse relation) is justified in §Complexity Tracking and is strictly additive — no existing call site of `Admin` is modified. M06's `AttendanceService` is consumed via `imports: [AttendanceModule]` (already exports the service), not changed.
- **Principle IV (Architectural Conventions)** — PASS. `data-model.md` mirrors existing Prisma conventions (camelCase TS + `@map` snake_case, UUID PKs, `@db.Timestamptz`, `@@index`). DTOs follow the established Zod + `z.coerce.number()` + `page` / `limit` pagination convention used by M10/M11. Controllers/guards/interceptors match.
- **Principle V (Service-Layer Test Coverage)** — PASS. §Task-Ready Test Coverage lists every branching path (existence-not-found, deactivated → 410, expired → 410, M06 already-checked-in → 400, validation 422, idempotent deactivate, computed `is_expired`, throttler 429 contract). e2e ACs without M32 infrastructure have a service-level counterpart.

**Post-design gate: PASS.** Plan is ready for `/speckit-tasks`.

## Phase 0: Research Outcomes

See [research.md](./research.md). All NEEDS CLARIFICATION items resolved — none remain after `/speckit-clarify` and this planning pass.

## Phase 1: Design Outcomes

See:
- [data-model.md](./data-model.md) — Prisma schema additions, indexes, computed fields, lifecycle states.
- [contracts/](./contracts) — per-endpoint OpenAPI fragments for the four admin endpoints and the one employee endpoint.
- [quickstart.md](./quickstart.md) — local setup, migration run, and manual verification script.

## Project Structure

### Documentation (this feature)

```text
specs/016-qr-attendance/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── admin-qr-codes.yaml
│   └── employee-qr-attendance.yaml
├── tasks.md             # Phase 2 — created by /speckit-tasks (not this command)
└── spec.md              # Input (already written & clarified)
```

### Source Code (monorepo)

```text
apps/api/
├── src/
│   ├── modules/
│   │   └── qr-code/                                # NEW — this feature (matches recruitment-style layout from spec §Files to Create)
│   │       ├── qr-code.module.ts
│   │       ├── qr-code.service.ts
│   │       ├── qr-code.controller.ts               # /api/v1/admin/qr-codes
│   │       ├── qr-attendance.controller.ts         # /api/v1/employee/attendance/qr-check-in
│   │       ├── serializers/
│   │       │   └── qr-code.serializer.ts
│   │       ├── interfaces/
│   │       │   └── qr-code-query.interface.ts
│   │       └── tests/
│   │           └── qr-code.service.spec.ts
│   └── app.module.ts                               # MODIFIED — register QrCodeModule
├── prisma/
│   ├── schema.prisma                               # MODIFIED — add QrCode model + Admin.qrCodes inverse relation
│   └── migrations/
│       └── YYYYMMDDHHMMSS_m16_qr_codes/
│           └── migration.sql                       # NEW — creates qr_codes table + indexes
packages/
├── dto/src/
│   ├── qr-code/                                    # NEW
│   │   ├── generate-qr-code.schema.ts
│   │   ├── qr-check-in.schema.ts
│   │   └── query-qr-code.schema.ts
│   └── index.ts                                    # MODIFIED — re-export qr-code/*
└── types/src/
    ├── qr-code.ts                                  # NEW — QrCodeResource, QrCheckInResponse
    └── index.ts                                    # MODIFIED — re-export qr-code.ts
```

**Structure Decision**: Web-service module. Single NestJS feature module named `qr-code` placed under `apps/api/src/qr-code/` exactly as the spec dictates in §Files to Create. (Note: most existing modules sit at `apps/api/src/<feature>/`; only `recruitment` and now `qr-code` use the `modules/` subdirectory. Honoring the spec preserves spec-implementation traceability — Principle II.) Two controllers in one module (`QrCodeController` for admin, `QrAttendanceController` for employee) share one service `QrCodeService`. The shared `@hrm/dto` schemas and `@hrm/types` shapes follow the established mono-file-per-module convention.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `AttendanceService.checkIn(employeeId)` | `apps/api/src/attendance/attendance.service.ts` | Atomic check-in with work-plan resolve + late-minute calc + `P2002`-on-duplicate handling | `QrCodeService.validateAndCheckIn` (after QR validation passes) |
| `AttendanceModule` (exports `AttendanceService`) | `apps/api/src/attendance/attendance.module.ts` | Already declares `exports: [AttendanceService, WorkPlanResolverService]` | `QrCodeModule.imports` |
| `JwtAuthGuard` (global APP_GUARD) | `apps/api/src/common/guards/jwt-auth.guard.ts` | Token validation; sets `req.user` | All M16 routes (no `@Public()` opt-out) |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Rejects non-admin `req.user.type` with 403 | `QrCodeController` (admin endpoints) |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | Rejects non-employee `req.user.type` with 403 | `QrAttendanceController` (employee endpoint) |
| `@CurrentUser()` decorator | `apps/api/src/common/decorators/current-user.decorator.ts` | Injects `AuthUser { id, type }` | Both controllers (admin `generated_by`, employee check-in id) |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Maps Zod failure to 422 with `{ errors: { field: [msgs] } }` | All endpoints with body/query input |
| `ResponseInterceptor` (global) | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps return values into `{ status, message, data, meta? }` | All endpoints |
| `HttpExceptionFilter` (global) | `apps/api/src/common/filters/http-exception.filter.ts` | Maps `*Exception` → `{ status: false, message, errors? }` with correct HTTP code (incl. 429 for `ThrottlerException`) | All endpoints |
| `ThrottlerModule` (global APP_GUARD) | Registered in `apps/api/src/app.module.ts` | Per-route `@Throttle()` decorator support; default 100 req/min | `@Throttle({ default: { limit: 5, ttl: 60_000 } })` on QR check-in |
| `Admin` model | `apps/api/prisma/schema.prisma` | Existing FK target for `QrCode.generated_by` | Inverse relation `qrCodes` added on `Admin` |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Type-safe Prisma client + `$transaction` helper | `QrCodeService` |

**No new packages.** Everything M16 needs is already installed and wired in `AppModule`.

## File Inventory

### Files to Create

- `apps/api/src/qr-code/qr-code.module.ts` — NestJS module wiring (imports `AttendanceModule`, `PrismaModule` is global via `PrismaModule`)
- `apps/api/src/qr-code/qr-code.service.ts` — `QrCodeService` (generate, findAll, findById, deactivate, validateAndCheckIn)
- `apps/api/src/qr-code/qr-code.controller.ts` — Admin REST endpoints
- `apps/api/src/qr-code/qr-attendance.controller.ts` — Employee REST endpoint with `@Throttle()` decorator
- `apps/api/src/qr-code/serializers/qr-code.serializer.ts` — Prisma row → `QrCodeResource` mapping; computes `is_expired = expires_at < now()`
- `apps/api/src/qr-code/interfaces/qr-code-query.interface.ts` — Internal pagination/filter shape consumed by service
- `apps/api/src/qr-code/tests/qr-code.service.spec.ts` — Jest unit tests (mocked `PrismaService` + mocked `AttendanceService`)
- `packages/dto/src/qr-code/generate-qr-code.schema.ts` — `GenerateQrCodeSchema` Zod
- `packages/dto/src/qr-code/qr-check-in.schema.ts` — `QrCheckInSchema` Zod
- `packages/dto/src/qr-code/query-qr-code.schema.ts` — `QueryQrCodeSchema` Zod
- `packages/types/src/qr-code.ts` — `QrCodeResource`, `QrGeneratorSummary`, `QrCheckInResponse`
- `apps/api/prisma/migrations/YYYYMMDDHHMMSS_m16_qr_codes/migration.sql` — auto-generated by `prisma migrate dev`

### Files to Modify

- `apps/api/prisma/schema.prisma` — add `model QrCode { ... }` + add inverse relation `qrCodes QrCode[]` on existing `model Admin`
- `apps/api/src/app.module.ts` — `import { QrCodeModule }` and add to `imports`
- `packages/dto/src/index.ts` — add `export * from './qr-code/...'` lines under a new "M16 — QR Codes" comment
- `packages/types/src/index.ts` — add `export * from './qr-code'`

### Files to Delete

(none)

## Task-Ready Test Coverage

The following service-layer unit tests cover every branching path. They will be enumerated as concrete tasks during `/speckit-tasks`. All run against mocked `PrismaService` and a mocked `AttendanceService`.

| # | `QrCodeService` method | Branch under test | Expected outcome |
|---|------------------------|-------------------|------------------|
| 1 | `generate(adminId, dto)` | Default `expires_in_hours` (omitted) | Creates row with `expires_at = now + 10h`, `is_active = true`, 32-char hex code |
| 2 | `generate(adminId, dto)` | Custom `expires_in_hours = 24` | `expires_at = now + 24h` |
| 3 | `generate(adminId, dto)` | Two consecutive calls | Both succeed, both `is_active = true` (multiple concurrent active QRs allowed — Clarification Q1) |
| 4 | `generate(adminId, dto)` | Prisma `P2002` on `code` (collision, theoretically near-impossible) | Service retries with a fresh code (max 3 attempts), then surfaces the error |
| 5 | `findAll(query)` | `is_active=true&is_expired=false` filters | WHERE clause includes `is_active = true AND expires_at >= now()` |
| 6 | `findAll(query)` | `is_expired=true` filter | WHERE clause includes `expires_at < now()` |
| 7 | `findAll(query)` | `sort_by=expires_at&sort_order=asc` | ORDER BY matches |
| 8 | `findAll(query)` | `limit=200` (over max) | Zod (DTO) rejects with 422; service is never reached — covered in DTO unit test |
| 9 | `findById(id)` | Row exists | Returns serialized resource with computed `is_expired` |
| 10 | `findById(id)` | Row absent | Throws `NotFoundException` (→ 404) |
| 11 | `deactivate(id)` | Row exists, `is_active = true` | Sets `is_active = false`; returns updated resource |
| 12 | `deactivate(id)` | Row exists, already `is_active = false` | Idempotent — no error, returns current resource (Business Rule 5) |
| 13 | `deactivate(id)` | Row absent | Throws `NotFoundException` (→ 404) |
| 14 | `validateAndCheckIn(employeeId, code)` | Code not found | Throws `NotFoundException` (→ 404 "QR code not found") |
| 15 | `validateAndCheckIn(employeeId, code)` | Code exists, `is_active = false` | Throws `GoneException` (→ 410 "QR code has been deactivated") — does NOT call `AttendanceService.checkIn` |
| 16 | `validateAndCheckIn(employeeId, code)` | Code exists, `expires_at < now()` | Throws `GoneException` (→ 410 "QR code has expired") — does NOT call `AttendanceService.checkIn` |
| 17 | `validateAndCheckIn(employeeId, code)` | All checks pass | Calls `attendanceService.checkIn(employeeId)` exactly once and returns its `CheckInResponse` |
| 18 | `validateAndCheckIn(employeeId, code)` | All checks pass; `AttendanceService.checkIn` throws `BadRequestException("Already checked in today")` | Bubbles up unchanged (→ 400) |
| 19 | `validateAndCheckIn(employeeId, code)` | All checks pass; `AttendanceService.checkIn` throws `BadRequestException("No work plan assigned")` | Bubbles up unchanged (→ 400) |
| 20 | `serializer.toResource(row)` | Row with `expires_at < now()` | `is_expired === true` |
| 21 | `serializer.toResource(row)` | Row with `expires_at > now()` | `is_expired === false` |

**429 (throttler) contract:** Verified by checking that `QrAttendanceController.checkIn` carries `@Throttle({ default: { limit: 5, ttl: 60_000 } })` (decorator-presence test in the controller spec; the throttler itself is e2e — deferred to M32). Acceptance Criterion line "returns 429 when an employee exceeds 5 attempts per minute" is therefore covered by (a) the decorator-presence assertion and (b) M32's future e2e harness.

**`is_active` lifecycle one-way enforcement:** No reactivation endpoint exists, so there is no service method to test against. The absence is enforced by the controller surface (no `PATCH .../activate` route).

## Notes

- **Phase 1 step 3 (`update-agent-context.sh`) is intentionally skipped.** Per Constitution Principle I (NON-NEGOTIABLE) and the deferred TODO in `.specify/memory/constitution.md`'s Sync Impact Report, that script writes to `CLAUDE.md` and must not run during feature work. Before opening the PR, the engineer should diff `CLAUDE.md` against `origin/main` and revert any unintended change (`git checkout origin/main -- CLAUDE.md`).
- **No e2e tests are tasked at the module level** (Constitution Principle V). e2e infrastructure ships in M32. The acceptance criteria with "returns 4xx" wording are validated by the unit tests above, all of which exercise the same exception types that the global filter maps to those status codes.
- **The spec asks for** `qr-code.controller.spec.ts` and `qr-attendance.controller.spec.ts` **in §Files to Create.** Per Constitution Principle V, controller-layer tests are *not* required at the feature-module level. We retain the controller specs as **light-touch** files (one test each: confirms guard stack via `Reflect.getMetadata` and `@Throttle()` decorator presence on the QR check-in route) — no full HTTP simulation. This satisfies the spec letter while honoring the constitution's no-controller-e2e rule.
- **PG `now()` semantics.** `expires_at < now()` is evaluated at the application layer (using `new Date()`) for the `is_expired` computed field, but in the `findAll` SQL filter it MUST be evaluated server-side (Prisma: `expires_at: { lt: new Date() }`). Using app-layer time keeps the API consistent with M06's existing time-handling (which uses `dayjs` via `TimeService` — but the QR module has no DST/overnight concerns and does not need `TimeService`).

## Complexity Tracking

> Filled because the schema diverges from one CLAUDE.md convention.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| `QrCode` model has no `updated_at` column (CLAUDE.md says "Timestamps on every table: `created_at` ... `updated_at`") | Spec §Database Tables explicitly omits `updated_at`. The only mutation is `is_active = false` (deactivation) and the timestamp of that change is recoverable from request logs (no audit table per Clarification Q4). Adding `updated_at` would be unused information storage. | Adding `updated_at` would be inert — Q4 ratified "no dedicated audit trail." Including it for nominal CLAUDE.md compliance does not improve traceability and contradicts a ratified clarification. Engineer reviewer should flag this if it conflicts with their reading of Principle IV. |
| Inverse relation `qrCodes QrCode[]` added to `Admin` (cross-module edit per Principle III) | `QrCode.generated_by` references `Admin.id`. Prisma requires the inverse side to type-check the relation. | Foreign key without inverse relation: Prisma compiles but loses type-safe access from `Admin → qrCodes`. The same pattern exists for `attendanceAudits`, `createdFolders`, `createdDocuments` already on `Admin` (introduced by their respective feature modules under the same Principle III carve-out). |
| `spec.md §Files to Create` lists `src/qr-code/entities/qr-code.entity.ts` — this file is **not created** | CLAUDE.md convention is to use shared types from `@hrm/types` rather than local entity files. `packages/types/src/qr-code.ts` (T005) fulfils the same purpose. No local entity file will be created. | Creating a local entity file alongside a shared type in `@hrm/types` would duplicate the response shape and diverge from every module shipped since M10. |
| `spec.md §Files to Create` lists local `dto/` files (`src/qr-code/dto/generate-qr-code.dto.ts`, etc.) — these are **not created** | CLAUDE.md requires Zod schemas from `@hrm/dto`. Schemas are in `packages/dto/src/qr-code/` (T002–T004). | Creating local DTO files would duplicate validation logic outside the shared package, breaking the frontend's ability to import the same Zod schema for form validation. |
