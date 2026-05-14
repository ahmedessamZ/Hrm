# Implementation Plan: M10 — Asset API

**Branch**: `claude/naughty-swirles-202444` (planning on behalf of `feature/010-asset-api`) | **Date**: 2026-04-22 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/010-asset-api/spec.md` (5 clarifications ratified 2026-04-22)

## Summary

Backend-only API for the asset lifecycle: admin CRUD + assign/return + soft-delete, plus a read-only employee endpoint for "my assigned assets." Concurrency-safe status transitions use `SELECT ... FOR UPDATE` inside a Prisma transaction. `asset_id` values are generated from a dedicated PostgreSQL sequence (`asset_id_seq`) formatted as `AST{6-digit-padded}`. Soft-delete is the `is_active` boolean flag (ratified deviation from the constitution's `deleted_at` convention — see Complexity Tracking). All seven admin endpoints and one employee endpoint follow the standard Controller → DTO → Service → Prisma pipeline; response shape is applied by the global `ResponseInterceptor`; errors are normalized by the global `HttpExceptionFilter`.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies**: NestJS 10, Prisma 5, Zod (via `@hrm/dto`), `class-transformer`/`class-validator` not used (Zod is the validation layer)
**Storage**: PostgreSQL 15 — adds `assets` table, `AssetStatus` + `AssetCondition` enums, and `asset_id_seq` sequence
**Testing**: Jest 29 + ts-jest, mocked `PrismaService` (Principle V)
**Target Platform**: Linux server (NestJS HTTP service behind the global `/api/v1` prefix)
**Project Type**: web-service — backend API module inside the monorepo
**Performance Goals**: Standard HR CRUD; no specific latency targets defined for this module (deferred platform-wide)
**Constraints**: Up to **999,999** assets per deployment (6-digit `AST` suffix cap); `serial_number` globally unique; assign/return must be concurrency-safe under two simultaneous admins
**Scale/Scope**: 7 admin endpoints + 1 employee endpoint; 1 Prisma model; 2 new enums; 1 new sequence; ~4 DTO schemas; 1 service (≈9 public methods including helpers)

## Constitution Check

*GATE: evaluated against `.specify/memory/constitution.md` v1.0.0 (ratified 2026-04-19).*

| Principle | Status | Notes |
|---|---|---|
| **I. CLAUDE.md Integrity (NON-NEGOTIABLE)** | **PASS** | No changes to `CLAUDE.md`. The Speckit plan workflow's step "run `.specify/scripts/bash/update-agent-context.sh claude`" is **intentionally skipped** per the deferred TODO(SPECKIT_PLAN_HOOK) in the constitution's Sync Impact Report; that script mutates `CLAUDE.md` which would violate Principle I. This skip is mentioned in the plan report per the TODO's remediation option (b). |
| **II. Spec-Driven Development** | **PASS** | 5 Clarifications ratified under `## Clarifications > ### Session 2026-04-22` in [spec.md](./spec.md). Every design decision in this plan traces to a spec section or clarification — no unflagged deviations. |
| **III. Module Scope Discipline** | **PASS** | The only cross-module edit is adding the one-line `assignedAssets Asset[]` backward-relation field to the existing `Employee` model. This is explicitly listed under Files to Modify below AND is a direct consequence of the Asset model's `assignee: Employee?` forward relation (Prisma requires both sides of a relation to be declared for typed access). No other cross-module edits. Migration owns only the `assets` table, the `AssetStatus` + `AssetCondition` enums, and the `asset_id_seq` sequence. |
| **IV. Architectural Conventions Are Normative** | **PASS with one recorded deviation** | Controller → DTO (Zod) → Service → Prisma; global guards; global response/error interceptors; UUID PK; `@map` snake_case columns; timestamps on every table. **Deviation**: soft-delete uses `is_active: Boolean` instead of the convention `deleted_at: DateTime?`. Justified in Complexity Tracking below. |
| **V. Service-Layer Test Coverage** | **PASS** | `asset.service.spec.ts` planned for every branching path: create/update validation, status transitions (available↔under_repair↔retired, retired→available), assign success/409 (already-assigned / under-repair / retired), assign 404 (unknown employee), return success/409, soft-delete success/409/404, default-active filtering on list, pagination math, warranty auto-calc on create, warranty recalc on update with explicit-override precedence, `asset_id` formatting from sequence values. |

### Dependency verification

- `Depends on:` listed in spec: **M04 (Employee API)**.
- `docs/STATUS.md` reads `M04 = not-started` but the codebase contains `apps/api/src/employee/employee.module.ts` with an exported `EmployeeService.findById(id)` and the migration `20260415150231_m04_employee_and_storage`. **STATUS.md is stale.** This is a documentation-only issue and does not block planning. Flagged for a human to reconcile separately.

## Project Structure

### Documentation (this feature)

```text
specs/010-asset-api/
├── spec.md                 # ratified (clarified 2026-04-22)
├── plan.md                 # this file — /speckit-plan output
├── research.md             # Phase 0 — design rationales + decisions
├── data-model.md           # Phase 1 — entities, enums, state machine
├── contracts/              # Phase 1 — endpoint contracts
│   ├── admin-assets.yaml
│   └── employee-assets.yaml
├── quickstart.md           # Phase 1 — curl-based verification script
└── tasks.md                # Phase 2 — created by /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
apps/api/
├── src/
│   └── asset/                                  # NEW — M10 module
│       ├── asset.module.ts                     # registers controllers, service; imports EmployeeModule, PrismaModule
│       ├── asset.service.ts                    # business logic; transactions; asset_id formatting
│       ├── asset.controller.ts                 # /api/v1/admin/assets/*  (AdminGuard)
│       ├── asset-employee.controller.ts        # /api/v1/employee/assets (EmployeeGuard)
│       ├── dto/
│       │   ├── create-asset.dto.ts             # re-export schema type from @hrm/dto
│       │   ├── update-asset.dto.ts
│       │   ├── assign-asset.dto.ts
│       │   └── query-asset.dto.ts
│       ├── entities/
│       │   └── asset.entity.ts                 # AdminAssetResource + EmployeeAssetResource interfaces
│       └── asset.service.spec.ts               # Jest unit tests (Principle V)
└── prisma/
    ├── schema.prisma                            # MODIFIED — add enums + Asset model + Employee backref field
    └── migrations/
        └── 20260422NNNNNN_m10_assets/
            └── migration.sql                    # NEW — CREATE TYPE enums, CREATE SEQUENCE asset_id_seq, CREATE TABLE assets

packages/
├── dto/
│   └── src/
│       └── asset/                               # NEW
│           ├── create-asset.schema.ts
│           ├── update-asset.schema.ts
│           ├── assign-asset.schema.ts
│           ├── query-asset.schema.ts
│           └── index.ts
└── types/
    └── src/
        └── asset.ts                             # NEW — response type interfaces shared with apps/web (for M24 later)
```

**Structure Decision**: **web-service** layout (Option 2 / backend-only subset) — `apps/api` receives the new module; `packages/dto` receives the Zod schemas; `packages/types` receives response type interfaces for future frontend consumption (M24). No changes under `apps/web` (frontend work is deferred to M24).

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | Global JWT auth (registered as `APP_GUARD`) | All asset endpoints implicitly; `@Public()` NOT used |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Enforces `req.user.type === 'admin'` | `AssetController` (class-level `@UseGuards`) |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | Enforces `req.user.type === 'employee'` | `AssetEmployeeController` (class-level `@UseGuards`) |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps responses in `{status,message,data,meta?}` | All endpoints (global) |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps exceptions to `{status:false,message,errors}`; preserves Zod field errors as 422 | All endpoints (global) |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | `safeParse` → `UnprocessableEntityException` with field errors | Each asset route's `@Body(new ZodValidationPipe(schema))` / `@Query(new ZodValidationPipe(QueryAssetSchema))` |
| `@CurrentUser()` | `apps/api/src/common/decorators/current-user.decorator.ts` | `AuthUser { id, type }` from `req.user` | `AssetEmployeeController` — scopes list to `user.id` |
| `EmployeeService.findById` | `apps/api/src/employee/employee.service.ts` | Validates an employee exists (returns entity or throws `NotFoundException`) | `AssetService.assign()` — pre-validates target employee before locking asset row |
| `EmployeeModule` | `apps/api/src/employee/employee.module.ts` | Exports `EmployeeService` | Imported by `AssetModule` |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Prisma client with `$transaction`, `$queryRaw` | `AssetService` (DI) |
| `PrismaModule` | `apps/api/src/prisma/prisma.module.ts` (global) | Provides `PrismaService` | Implicit in `AssetModule` |
| `@hrm/dto` Zod patterns | `packages/dto/src/employee/*.schema.ts` | Template for schema → inferred DTO type | New `packages/dto/src/asset/*.schema.ts` files follow the same pattern |
| `@hrm/types` response wrapper | `packages/types/src/api-response.ts` | `ApiResponse<T>`, `PaginationMeta` | Asset response types extend these |

## File Inventory

### Files to Create

**Backend module (`apps/api/src/asset/`)**
- `asset.module.ts` — Nest module; imports `EmployeeModule`; providers `AssetService`; controllers `AssetController`, `AssetEmployeeController`
- `asset.service.ts` — `list`, `findById`, `create`, `update`, `softDelete`, `assign`, `return`, `listForEmployee`, plus private helpers `formatAssetId`, `withAssetLock` (transaction + SELECT FOR UPDATE)
- `asset.controller.ts` — admin routes under `/admin/assets` (7 endpoints)
- `asset-employee.controller.ts` — employee route under `/employee/assets` (1 endpoint)
- `dto/create-asset.dto.ts` — re-exports `CreateAssetDto` type from `@hrm/dto/asset`
- `dto/update-asset.dto.ts` — re-exports `UpdateAssetDto`
- `dto/assign-asset.dto.ts` — re-exports `AssignAssetDto`
- `dto/query-asset.dto.ts` — re-exports `QueryAssetDto`
- `entities/asset.entity.ts` — `AdminAssetResource`, `EmployeeAssetResource` response-shape interfaces
- `asset.service.spec.ts` — Jest unit tests

**Prisma**
- `apps/api/prisma/migrations/20260422NNNNNN_m10_assets/migration.sql` — `CREATE TYPE "AssetStatus"`, `CREATE TYPE "AssetCondition"`, `CREATE SEQUENCE "asset_id_seq" START 1`, `CREATE TABLE "assets"` with indexes, FK to `employees(id)`

**Shared packages**
- `packages/dto/src/asset/create-asset.schema.ts` — `CreateAssetSchema` + inferred `CreateAssetDto`
- `packages/dto/src/asset/update-asset.schema.ts` — `UpdateAssetSchema` + `UpdateAssetDto` (all optional)
- `packages/dto/src/asset/assign-asset.schema.ts` — `AssignAssetSchema` + `AssignAssetDto` (single `employee_id: UUID`)
- `packages/dto/src/asset/query-asset.schema.ts` — `QueryAssetSchema` with `search`, `category`, `status`, `condition`, `assigned_to`, `sort_by`, `sort_order`, `page`, `limit`
- `packages/dto/src/asset/index.ts` — barrel export
- `packages/types/src/asset.ts` — `AdminAssetResource`, `EmployeeAssetResource`, `AssetStatus`, `AssetCondition` string-literal types

**Speckit artifacts**
- `specs/010-asset-api/research.md`
- `specs/010-asset-api/data-model.md`
- `specs/010-asset-api/contracts/admin-assets.yaml`
- `specs/010-asset-api/contracts/employee-assets.yaml`
- `specs/010-asset-api/quickstart.md`

### Files to Modify

- `apps/api/prisma/schema.prisma` — add `AssetStatus`, `AssetCondition` enums; add `Asset` model; add `assignedAssets Asset[]` backward-relation field to existing `Employee` model
- `apps/api/src/app.module.ts` — import and register `AssetModule` in `imports: []`
- `packages/dto/src/index.ts` — re-export `./asset`
- `packages/types/src/index.ts` — re-export `./asset`

### Files to Delete

(none)

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Soft-delete column is `is_active: Boolean @default(true)` instead of the constitution's `deleted_at: DateTime?` convention | The field was present in the spec's original Prisma model and was ratified in Clarifications Q1 (2026-04-22) as the soft-delete mechanism. Changing to `deleted_at` now would (a) contradict a ratified clarification without a new Q/A pair (violating Principle II) and (b) require editing the spec's Prisma schema block post-ratification. | `deleted_at: DateTime?` would give forensic value (knowing *when* an asset was removed from inventory). Rejected because the spec authors' stated rationale ("preserves row for audit/history") is satisfied by any non-destructive mechanism, the admin UI's "active/inactive" wording maps cleanly onto a boolean, and query predicates `where: { is_active: true }` are one token shorter than `where: { deleted_at: null }`. A reviewer may escalate this deviation to a constitution amendment if the `deleted_at` convention is deemed strictly binding; in that case, a new spec clarification Q/A should precede the schema change. |

## Phase 0 — Research

Resolves design-level decisions that underpin Phase 1 artifacts. No NEEDS CLARIFICATION markers remain (all resolved in spec's Clarifications section).

See [research.md](./research.md).

## Phase 1 — Design & Contracts

- Entities, enums, state transitions, and validation rules: [data-model.md](./data-model.md)
- Endpoint contracts (request/response shapes, status codes): [contracts/admin-assets.yaml](./contracts/admin-assets.yaml), [contracts/employee-assets.yaml](./contracts/employee-assets.yaml)
- Manual verification script: [quickstart.md](./quickstart.md)

### Agent context update: **skipped**

Per the constitution's deferred `TODO(SPECKIT_PLAN_HOOK)` (Sync Impact Report at top of `.specify/memory/constitution.md`), the plan workflow's invocation of `.specify/scripts/bash/update-agent-context.sh claude` would append to `CLAUDE.md`, violating Principle I (NON-NEGOTIABLE). The remediation option (b) in that TODO — "finish with `git checkout origin/main -- CLAUDE.md` and mention it in the plan report" — is not available to automation in this project (CLAUDE.md explicitly prohibits running git commands). Therefore option (a) applies: the step is guarded out. This note fulfills the "mention it in the plan report" requirement.

## Post-Design Re-evaluation of Constitution Check

Same result as the pre-design check. The one recorded deviation (Complexity Tracking row above) stands; no new deviations were introduced by Phase 0/1 design. Service-layer test matrix (Principle V) is preserved in full across all planned branches.

## Next command

`/speckit-tasks 010` — generates `tasks.md` from this plan.
