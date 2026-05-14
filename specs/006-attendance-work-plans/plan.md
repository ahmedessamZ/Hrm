# Implementation Plan: M06 — Attendance & Work Plans API

**Branch**: `feature/006-attendance-work-plans` *(to be created from `development`)* | **Date**: 2026-04-20 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/006-attendance-work-plans/spec.md`

## Summary

Build the attendance tracking and work plan management backbone of the HRM PaaS platform. Two new NestJS modules, four new tables, seventeen endpoints split between admin (`/api/v1/admin/*`) and employee self-service (`/api/v1/employee/*`). Core mechanics:

- **Check-in / check-out** with transactional duplicate-prevention via the unique `(employee_id, date)` constraint.
- **Overnight-shift support** achieved by storing `check_in_time` / `check_out_time` as full `TIMESTAMPTZ` (not `TIME`), so working-hour diffs naturally cross midnight.
- **Work plan resolution** per employee per date via `employee_work_plans` history, with fallback to a single `is_default = true` plan.
- **Late calculation** against `start_time + grace_period_minutes`, evaluated in the deployment's `TZ`.
- **Tamper-evident audit trail**: every admin create/edit/delete on `attendances` writes one `attendance_audits` row inside the same transaction, capturing `before_json` / `after_json` / `actor_admin_id` / `action`.
- **Live polling** on `/employee/attendance/duration`, throttled at 120 req/min per IP.

All design decisions flow from the clarifications in `spec.md > ## Clarifications` (Session 2026-04-20) and the research in [research.md](./research.md). No multi-tenancy, no feature flags, no `tenant_id`.

## Technical Context

**Language/Version**: TypeScript 5 (strict) on Node.js 20 LTS — NestJS 10
**Primary Dependencies**: `@nestjs/common`, `@nestjs/core`, `@nestjs/throttler`, `@prisma/client`, `zod`, `@hrm/dto`, `@hrm/types`, **`dayjs` (new)** with `utc` + `timezone` plugins
**Storage**: PostgreSQL 15 via Prisma ORM (`apps/api/prisma/schema.prisma`), 4 new tables + 1 new enum
**Testing**: Jest — `*.service.spec.ts` unit tests co-located under `tests/` with mocked `PrismaService` and `time.util.ts` (following M04/M05 precedent; e2e deferred to M32 per research §10)
**Target Platform**: Linux server (single-TZ PaaS deployment, one DB per client, no multi-tenancy)
**Project Type**: Web-service module inside `apps/api` NestJS monolith
**Performance Goals**: p95 < 200 ms on check-in / check-out / duration polling; list endpoints return within 300 ms for up to 10 000 attendance rows; stats aggregation under 500 ms for 30-day × 500-employee windows
**Constraints**: All admin endpoints under `/api/v1/admin/attendance|work-plans`; all employee endpoints under `/api/v1/employee/attendance`; JWT httpOnly cookie auth; deployment `TZ` env var mandatory for correct date math
**Scale/Scope**: ≤ 1 000 active employees per deployment; up to 500 attendance rows/day; ~10-year retention expected (audit trail grows 2× attendance write volume)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

The project constitution (`.specify/memory/constitution.md`) is **currently an unfilled template**. No ratified principles exist to gate against. The authoritative project-wide rules are in `CLAUDE.md` (Backend Conventions, Do/Don't). This plan is measured against those:

| CLAUDE.md rule | Compliance |
|---|---|
| Controller → DTO → Service → Prisma | ✅ Two admin controllers (`attendance.controller.ts`, `work-plan.controller.ts`) + one employee controller (`attendance-employee.controller.ts`). No repository layer — services call `PrismaService` directly. |
| Prisma for all DB access | ✅ All queries and transactions via `PrismaService`. |
| Zod schemas from `@hrm/dto` for input validation | ✅ New `attendance/` and `work-plan/` schema folders. |
| Guards for auth + role checks | ✅ `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally) + PermissionsGuard` on admin routes; `EmployeeGuard` (JwtAuthGuard runs globally) on employee routes. |
| No `tenant_id` anywhere | ✅ None added. Single-tenant PaaS. |
| No feature flags / plan tiers | ✅ None. |
| Business logic out of controllers | ✅ Thin controllers, delegation to services. |
| UUIDs for PKs, snake_case DB columns | ✅ All four new tables follow the M04/M05 pattern. |
| Soft deletes where needed | ✅ Not needed on `attendances` per research §2 (audit trail covers history); `work_plans` uses `is_active` for archival (matches spec). |
| Timestamps (`created_at` / `updated_at`) | ✅ On `work_plans` and `attendances`; `employee_work_plans` has `created_at` only (immutable except for `effective_to`); `attendance_audits` has `created_at` only. |
| Response interceptor + exception filter (global) | ✅ Services return `{ message, data, meta? }`; global `ResponseInterceptor` wraps. |
| Logical CSS `ms-/me-` (N/A — backend only) | N/A |
| No git commands from assistant | ✅ User manages git |

**Result:** PASS (no violations). The three additions that warrant a note:
- **New npm dependency (`dayjs`)** — justified by research §1; no simpler alternative without date-library sprawl.
- **New permission key (`attendance.delete`)** — consistent with existing `*.delete` pattern per research §3; one-line seed addition.
- **New env var (`TZ`)** — mandated by clarification Q4; backwards-compatible default `'UTC'`.

## Project Structure

### Documentation (this feature)

```text
specs/006-attendance-work-plans/
├── plan.md                         # This file
├── spec.md                         # Feature spec (with Clarifications section)
├── research.md                     # Phase 0 output
├── data-model.md                   # Phase 1 output
├── quickstart.md                   # Phase 1 output
├── contracts/                      # Phase 1 output — OpenAPI fragments
│   ├── attendance.openapi.yaml
│   └── work-plans.openapi.yaml
└── tasks.md                        # Created later by /speckit-tasks
```

### Source Code (repository root)

Follows the **actual** M01–M05 layout. Flat `src/<feature>/` module folders.

```text
apps/api/
├── prisma/
│   ├── schema.prisma                                    # MODIFIED: add 4 models + 1 enum; inverse relations on Employee & Admin
│   └── migrations/
│       └── 20260420000000_m06_attendance_work_plans/    # NEW
│           └── migration.sql
└── src/
    ├── attendance/                                       # NEW
    │   ├── attendance.module.ts
    │   ├── attendance.controller.ts                     # Admin: list, create, update, delete, stats
    │   ├── attendance-employee.controller.ts            # Employee: list, today, check-in, check-out, duration, stats
    │   ├── attendance.service.ts                        # Core CRUD + stats + audit writes
    │   ├── services/
    │   │   ├── work-plan-resolver.service.ts            # employee → active plan on date
    │   │   ├── late-calculator.service.ts               # pure fn: (checkIn, plan) → lateMinutes
    │   │   ├── working-hours-calculator.service.ts      # pure fn: (in, out) → hours (overnight-aware)
    │   │   └── monthly-stats.service.ts                 # day-walk stats aggregation
    │   ├── serializers/
    │   │   ├── attendance.serializer.ts                 # Full admin-view resource
    │   │   ├── attendance-today.serializer.ts
    │   │   ├── attendance-duration.serializer.ts
    │   │   ├── attendance-stats.serializer.ts           # monthly employee stats
    │   │   └── admin-stats.serializer.ts                # today's summary (admin dashboard)
    │   ├── interfaces/
    │   │   ├── attendance-query.interface.ts
    │   │   └── audit-payload.interface.ts
    │   └── tests/
    │       ├── attendance.service.spec.ts
    │       ├── attendance-check-in.service.spec.ts      # focused on check-in state machine
    │       ├── attendance-check-out.service.spec.ts
    │       └── monthly-stats.service.spec.ts
    ├── work-plan/                                        # NEW
    │   ├── work-plan.module.ts
    │   ├── work-plan.controller.ts
    │   ├── work-plan.service.ts                         # CRUD + assignment + default-swap invariant
    │   ├── serializers/
    │   │   └── work-plan.serializer.ts
    │   └── tests/
    │       └── work-plan.service.spec.ts
    ├── common/                                           # MODIFIED (additions only)
    │   └── time/
    │       └── time.service.ts                          # NEW: dayjs wrapper reading TZ from ConfigService
    ├── config/
    │   └── env.validation.ts                            # MODIFIED: add TZ env var
    ├── rbac/
    │   ├── constants/permissions.ts                     # MODIFIED: add ATTENDANCE_DELETE
    │   └── prisma/seed-data.ts                          # MODIFIED: seed ATTENDANCE_DELETE permission
    └── app.module.ts                                    # MODIFIED: import AttendanceModule + WorkPlanModule

packages/
├── dto/src/
│   ├── attendance/                                      # NEW
│   │   ├── create-attendance.schema.ts
│   │   ├── update-attendance.schema.ts
│   │   ├── attendance-query.schema.ts
│   │   ├── employee-attendance-query.schema.ts
│   │   ├── employee-stats-query.schema.ts
│   │   └── index.ts
│   ├── work-plan/                                       # NEW
│   │   ├── create-work-plan.schema.ts
│   │   ├── update-work-plan.schema.ts
│   │   ├── work-plan-query.schema.ts
│   │   ├── assign-work-plan.schema.ts
│   │   └── index.ts
│   └── index.ts                                         # MODIFIED: re-export attendance/ and work-plan/
└── types/src/
    ├── attendance.ts                                    # NEW (all response shapes per data-model.md)
    ├── work-plan.ts                                     # NEW
    └── index.ts                                         # MODIFIED: export new types

apps/api/package.json                                     # MODIFIED: add dayjs ^1.11.13
```

**Structure Decision**: Two sibling feature folders (`attendance/` and `work-plan/`) rather than a combined `attendance-and-work-plans/`, matching the two domain aggregates. `work-plan/` stays small (~1 controller, 1 service); `attendance/` decomposes into specialized services for testability (a 600-line fat `attendance.service.ts` would be brittle; splitting the pure calculators from the Prisma-bound service lets us unit-test late/hours/stats math against plain objects).

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Global Prisma client | Both new services |
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | Validates JWT, respects `@Public()` | All new controllers |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | `req.user.type === 'admin'` check | Admin controllers |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | `req.user.type === 'employee'` check | Employee controller |
| `PermissionsGuard` | `apps/api/src/common/guards/permissions.guard.ts` | `@Permissions(...)` RBAC check via `RbacService` | Admin controllers |
| `@Permissions` decorator | `apps/api/src/common/decorators/permissions.decorator.ts` | Metadata for `PermissionsGuard` | Admin controller handlers |
| `@CurrentUser` decorator | `apps/api/src/common/decorators/current-user.decorator.ts` | Extracts `req.user: AuthUser` | Every handler |
| `AuthUser` interface | `apps/api/src/auth/interfaces/auth-user.interface.ts` | `{ id, type }` shape | Type-safe user injection |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | 422 response with `errors` map | All DTO-bound handlers |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps `{ message, data, meta }` → `{ status, message, data, meta }` | Global — no wiring |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps exceptions → error shape | Global — no wiring |
| `PERMISSIONS` constants | `apps/api/src/rbac/constants/permissions.ts` | `ATTENDANCE_*` + `WORK_PLANS_*` keys (one addition: `ATTENDANCE_DELETE`) | Controllers |
| `RbacService` | `apps/api/src/rbac/services/rbac.service.ts` | Permission resolution (invoked by guard) | Guard wiring |
| `DEFAULT_PERMISSIONS` seed | `apps/api/src/rbac/prisma/seed-data.ts` | Idempotent permission seeding | MODIFIED to add `ATTENDANCE_DELETE` |
| `ConfigModule` + `envSchema` | `apps/api/src/config/{config.module.ts,env.validation.ts}` | Zod-validated env loading | MODIFIED to add `TZ` |
| `ThrottlerModule` | Configured in `apps/api/src/app.module.ts` | Global 100 req/min + per-route `@Throttle()` override | `@Throttle()` on `/duration` endpoint |
| `PaginationMeta` type | `packages/types/src/api-response.ts` | Shared `{page, limit, total, totalPages}` | All list endpoints |
| `ApiResponse` type | `packages/types/src/api-response.ts` | Success envelope | All new resource types |
| Existing `Employee` model | `apps/api/prisma/schema.prisma` (lines 81–126) | Has `id`, `departmentId`, `status`; needs inverse relation added | FK target for attendance + assignments |
| Existing `Admin` model | `apps/api/prisma/schema.prisma` (lines 21–33) | FK target for audit `actor_admin_id` | Audit trail |
| Existing `Department` model | `apps/api/prisma/schema.prisma` (lines 130–148) | Used for admin list `department_id` filter | List filter |
| Prisma seed runner | `apps/api/prisma/seed.ts` | Idempotent `upsert` seed pattern | Picks up `ATTENDANCE_DELETE` automatically via `DEFAULT_PERMISSIONS` |
| Employee serializer pattern | `apps/api/src/employee/serializers/employee-list.serializer.ts` | Reference for ISO-date handling, Prisma-model → type mapping | Template for new serializers |
| DTO index re-export pattern | `packages/dto/src/index.ts` | Flat re-exports (ts-jest path-maps requirement) | Add `attendance/` and `work-plan/` exports |
| Types index re-export pattern | `packages/types/src/index.ts` | Flat re-exports | Add `attendance.ts` + `work-plan.ts` |

No employee-portal code exists yet (the Next.js `apps/web` employee portal is M28+). Backend is self-contained for M06.

## File Inventory

### Files to Create

**API — attendance module**
- `apps/api/src/attendance/attendance.module.ts` — NestJS module, imports PrismaModule, RbacModule, ConfigModule; provides `TimeService`
- `apps/api/src/attendance/attendance.controller.ts` — 5 admin routes
- `apps/api/src/attendance/attendance-employee.controller.ts` — 6 employee routes
- `apps/api/src/attendance/attendance.service.ts` — orchestrates CRUD, check-in/out, stats; owns transactions and audit writes
- `apps/api/src/attendance/services/work-plan-resolver.service.ts` — resolves active work plan for `(employee_id, date)`
- `apps/api/src/attendance/services/late-calculator.service.ts` — pure late-minute function
- `apps/api/src/attendance/services/working-hours-calculator.service.ts` — pure hours + missing-hours function (overnight-aware)
- `apps/api/src/attendance/services/monthly-stats.service.ts` — day-walk monthly aggregation
- `apps/api/src/attendance/serializers/attendance.serializer.ts`
- `apps/api/src/attendance/serializers/attendance-today.serializer.ts`
- `apps/api/src/attendance/serializers/attendance-duration.serializer.ts`
- `apps/api/src/attendance/serializers/attendance-stats.serializer.ts`
- `apps/api/src/attendance/serializers/admin-stats.serializer.ts`
- `apps/api/src/attendance/interfaces/attendance-query.interface.ts`
- `apps/api/src/attendance/interfaces/audit-payload.interface.ts`
- `apps/api/src/attendance/tests/attendance.service.spec.ts`
- `apps/api/src/attendance/tests/attendance-check-in.service.spec.ts`
- `apps/api/src/attendance/tests/attendance-check-out.service.spec.ts`
- `apps/api/src/attendance/tests/monthly-stats.service.spec.ts`

**API — work-plan module**
- `apps/api/src/work-plan/work-plan.module.ts`
- `apps/api/src/work-plan/work-plan.controller.ts`
- `apps/api/src/work-plan/work-plan.service.ts` — CRUD + default-swap invariant + assignment transaction
- `apps/api/src/work-plan/serializers/work-plan.serializer.ts`
- `apps/api/src/work-plan/tests/work-plan.service.spec.ts`

**API — common**
- `apps/api/src/common/time/time.service.ts` — dayjs + TZ wrapper (single cached zone)
- `apps/api/src/common/time/time.module.ts` — exports `TimeService` globally (or via shared import)

**API — migration**
- `apps/api/prisma/migrations/20260420000000_m06_attendance_work_plans/migration.sql`
  - `CREATE TYPE "AttendanceAuditAction" AS ENUM('create','update','delete');`
  - `CREATE TABLE "work_plans" (...);`
  - `CREATE TABLE "attendances" (...);`
  - `CREATE TABLE "employee_work_plans" (...);`
  - `CREATE TABLE "attendance_audits" (...);`
  - All indexes per data-model.md
  - No changes to existing tables (Prisma inverse relations don't emit SQL)

**DTO package — Zod schemas**
- `packages/dto/src/attendance/create-attendance.schema.ts`
- `packages/dto/src/attendance/update-attendance.schema.ts`
- `packages/dto/src/attendance/attendance-query.schema.ts` (admin list)
- `packages/dto/src/attendance/employee-attendance-query.schema.ts`
- `packages/dto/src/attendance/employee-stats-query.schema.ts`
- `packages/dto/src/attendance/index.ts`
- `packages/dto/src/work-plan/create-work-plan.schema.ts`
- `packages/dto/src/work-plan/update-work-plan.schema.ts`
- `packages/dto/src/work-plan/work-plan-query.schema.ts`
- `packages/dto/src/work-plan/assign-work-plan.schema.ts`
- `packages/dto/src/work-plan/index.ts`

**Types package — response shapes**
- `packages/types/src/attendance.ts` — all interfaces listed in data-model.md
- `packages/types/src/work-plan.ts`

### Files to Modify

- `apps/api/prisma/schema.prisma`
  - Add `enum AttendanceAuditAction`
  - Add `model WorkPlan`, `model Attendance`, `model EmployeeWorkPlan`, `model AttendanceAudit`
  - Add inverse relation `attendances Attendance[]` and `employeeWorkPlans EmployeeWorkPlan[]` to existing `Employee` model
  - Add inverse relation `attendanceAudits AttendanceAudit[]` to existing `Admin` model
- `apps/api/package.json` — add `"dayjs": "^1.11.13"` to dependencies
- `apps/api/src/config/env.validation.ts` — add `TZ: z.string().default('UTC')` to `envSchema`
- `apps/api/src/rbac/constants/permissions.ts` — add `ATTENDANCE_DELETE: 'attendance.delete'`
- `apps/api/src/rbac/prisma/seed-data.ts` — append `{ key: PERMISSIONS.ATTENDANCE_DELETE, displayName: 'Delete Attendance', group: 'attendance' }` to `DEFAULT_PERMISSIONS`; add the same key to whichever role(s) grant `attendance.update` in `DEFAULT_ROLE_PERMISSIONS`
- `apps/api/src/app.module.ts` — import `AttendanceModule` and `WorkPlanModule`
- `packages/dto/src/index.ts` — flat re-exports from `./attendance` and `./work-plan` (ts-jest pattern used since M04)
- `packages/types/src/index.ts` — export `./attendance` and `./work-plan`

### Files to Delete
(none)

## Performance & Observability Notes

- **Live polling endpoint**: No Prisma `include` — a single `findFirst` on `attendances` by `(employee_id, date=today, checkOutTime IS NULL)` ordered by `check_in_time DESC LIMIT 1`. Expected < 20 ms.
- **Monthly stats**: one `groupBy` on `attendances` for the month range + one `findMany` on `employee_work_plans` overlapping the month. Day-walk is pure in-memory.
- **Admin stats ("today")**: three aggregates on the `attendances` table bounded to `date = today`. Four indexes (`date`, `(employee_id, date)`, `late_minutes`, FK on `employee_id`) make this cheap.
- **Throttling**: `@Throttle({ default: { limit: 120, ttl: 60_000 } })` on `/employee/attendance/duration`; default global limits apply elsewhere.
- **Logging**: global `LoggingInterceptor` already logs requests/responses. No additional M06 logging required.
- **Metrics**: no metrics module exists yet (deferred to M15 analytics).

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Timezone confusion between client-supplied `date` and server "today" | All date derivation goes through `TimeService`; `attendance.service.ts` never calls `new Date()`. Unit tests mock `TimeService` and assert date math at DST-crossover moments. |
| Overnight shift `end_time < start_time` breaks legacy assumption | `working-hours-calculator.service.ts` explicitly handles `end < start` as `+24h` in expected-hours math. Tests cover: 22:00–06:00, 23:59–00:01, 00:30–08:30. |
| Audit trail breaks FK after hard delete | `attendance_audits.attendance_id` is **nullable** with `ON DELETE SET NULL`. `before_json` preserves the id. |
| Concurrent check-in / check-out race | Unique constraint + `updateMany` predicate (research §4). |
| `ATTENDANCE_DELETE` not granted to existing deployed admin roles | Seed is idempotent + modifies `DEFAULT_ROLE_PERMISSIONS`; `pnpm db:seed` after migration grants it to the default HR role. Deployment runbook updated accordingly. |
| Forgotten seed step leaves admin unable to delete attendance | Add a boot-time warning in the seed script if the HR role exists without `attendance.delete`. (Tasks file will include this as a small task.) |
| `dayjs` zone data missing at runtime | `dayjs/plugin/timezone` uses `Intl.DateTimeFormat` under the hood; Node 20 ships full ICU. Verified via quickstart step 6. |

## Complexity Tracking

No deviations from the codified CLAUDE.md rules. The three "notable" additions (new dep, new permission key, new env var) are justified and minimal.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (none)    | —          | —                                   |
