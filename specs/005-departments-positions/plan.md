# Implementation Plan: M05 — Departments & Positions API

**Branch**: `feature/005-departments-positions` | **Date**: 2026-04-19 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-departments-positions/spec.md`

## Summary

Build two admin-only CRUD resources — **Departments** and **Positions** — on the existing NestJS + Prisma API. Departments support self-referential hierarchy via `parent_id`. Positions belong to a department (FK required). Both use soft-delete (`deleted_at`) and `is_active` to archive/hide. Delete is blocked (409) if employees, child departments, or active positions reference the record. Endpoints are gated by the existing `PermissionsGuard` using seeded `departments.view|create|update|delete` and `positions.view|create|update|delete` permissions. All responses flow through the global `ResponseInterceptor` / `HttpExceptionFilter`, so service methods return `{ message, data, meta? }`.

This feature **extends** the stub `Department` and `Position` Prisma models created by M04. The M05 migration adds only the new columns (`description`, `parent_id`, `deleted_at` on departments; `description`, `deleted_at` on positions) plus the self-relation on Department.

## Technical Context

**Language/Version**: TypeScript 5 (strict) on Node.js 20 LTS — NestJS 10
**Primary Dependencies**: `@nestjs/common`, `@nestjs/core`, `@nestjs/throttler`, `@prisma/client`, `zod`, `@hrm/dto`, `@hrm/types`
**Storage**: PostgreSQL 15 via Prisma ORM (schema at `apps/api/prisma/schema.prisma`)
**Testing**: Jest (`*.service.spec.ts` co-located; no controller-spec or e2e files authored in prior modules — see research.md §4)
**Target Platform**: Linux server (PaaS-per-client deployment, one DB per client, no multi-tenancy)
**Project Type**: Web-service module inside the `apps/api` NestJS monolith (part of Turborepo monorepo)
**Performance Goals**: p95 < 200 ms on CRUD; list endpoints return within 300 ms for up to 1 000 departments or positions (expected org-size ceiling per deployment)
**Constraints**: All endpoints under `/api/v1/admin/*`; JWT httpOnly cookie auth; no `tenant_id`; soft-delete must hide rows from default queries
**Scale/Scope**: Org structures up to ~500 departments, ~2 000 positions per deployment; hierarchy depth ≤ 5 realistic (no enforced cap)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

The project constitution (`.specify/memory/constitution.md`) is **currently an unfilled template**. No ratified principles exist to gate against. The authoritative project-wide rules are in `CLAUDE.md` (Backend Conventions, Do/Don't). This plan is measured against those:

| CLAUDE.md rule | Compliance |
|---|---|
| Controller → DTO → Service → Prisma | ✅ Followed (no repository layer, per existing M04 structure) |
| Prisma for all DB access | ✅ Direct `PrismaService` in services |
| Zod schemas from `@hrm/dto` for input validation | ✅ New `department/` and `position/` schema folders added |
| Guards for auth + role checks | ✅ `AdminGuard` + `PermissionsGuard` + `@Permissions(...)` per endpoint |
| No `tenant_id` anywhere | ✅ None added |
| No feature flags / plan tiers | ✅ None |
| Business logic out of controllers | ✅ Thin controllers |
| UUIDs for PKs, snake_case DB columns | ✅ Extends existing models |
| Logical CSS `ms-/me-` (N/A — backend only) | N/A |

**Result:** PASS (no violations).

## Project Structure

### Documentation (this feature)

```text
specs/005-departments-positions/
├── plan.md              # This file
├── spec.md              # Feature spec (with Clarifications section)
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output — OpenAPI fragment + example payloads
│   ├── departments.openapi.yaml
│   ├── positions.openapi.yaml
│   └── examples/
└── tasks.md             # Created later by /speckit-tasks
```

### Source Code (repository root)

Follows the **actual** M01–M04 layout. The spec's proposed `src/department/` with a `repository.ts` is **not** used — the codebase standard is flat `src/<feature>/` and Prisma is the data-access layer.

```text
apps/api/
├── prisma/
│   ├── schema.prisma                                    # MODIFIED: extend Department + Position
│   └── migrations/
│       └── 20260419_m05_departments_positions/         # NEW
│           └── migration.sql
└── src/
    ├── department/                                      # NEW
    │   ├── department.module.ts
    │   ├── department.controller.ts
    │   ├── department.service.ts
    │   ├── serializers/
    │   │   ├── department.serializer.ts
    │   │   └── department-list.serializer.ts
    │   ├── interfaces/
    │   │   └── department-query.interface.ts
    │   └── tests/
    │       └── department.service.spec.ts
    ├── position/                                        # NEW
    │   ├── position.module.ts
    │   ├── position.controller.ts
    │   ├── position.service.ts
    │   ├── serializers/
    │   │   └── position.serializer.ts
    │   ├── interfaces/
    │   │   └── position-query.interface.ts
    │   └── tests/
    │       └── position.service.spec.ts
    ├── app.module.ts                                    # MODIFIED: import DepartmentModule + PositionModule
    └── rbac/prisma/seed-data.ts                         # UNCHANGED (departments/positions permissions already seeded)

packages/
├── dto/src/
│   ├── department/                                      # NEW
│   │   ├── create-department.schema.ts
│   │   ├── update-department.schema.ts
│   │   └── department-query.schema.ts
│   ├── position/                                        # NEW
│   │   ├── create-position.schema.ts
│   │   ├── update-position.schema.ts
│   │   └── position-query.schema.ts
│   └── index.ts                                         # MODIFIED: flat re-exports for ts-jest
└── types/src/
    ├── department.ts                                    # NEW
    ├── position.ts                                      # NEW
    └── index.ts                                         # MODIFIED: export new types
```

**Structure Decision**: Flat feature folders (`apps/api/src/department/`, `apps/api/src/position/`) matching the existing employee/auth/rbac layout. No `repository.ts` — services call `PrismaService` directly. Two separate NestJS modules keep concerns isolated and mirror the two domain aggregates.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Typed Prisma client (global module) | Both new services |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Ensures `req.user.type === 'admin'` | Both controllers |
| `PermissionsGuard` | `apps/api/src/common/guards/permissions.guard.ts` | Checks `@Permissions(...)` against user's RBAC permissions | Both controllers |
| `@Permissions` decorator | `apps/api/src/common/decorators/permissions.decorator.ts` | Attach required permission keys to a handler | All endpoint handlers |
| `PERMISSIONS` constants | `apps/api/src/rbac/constants/permissions.ts` | Includes `DEPARTMENTS_*` and `POSITIONS_*` already seeded | Controllers and tests |
| `RbacService` | `apps/api/src/rbac/services/rbac.service.ts` | Permission resolution (invoked indirectly by guard) | Guard wiring |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Turns Zod errors into 422 `{ errors }` | All DTO-bound handlers |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps `{message, data, meta}` into `{status, message, data, meta}` | Global — no work needed |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps thrown exceptions to error shape | Global — no work needed |
| `ApiResponse` / `PaginationMeta` types | `packages/types/src/api-response.ts` | Shared response envelope types | New `DepartmentResource` / `PositionResource` types |
| Existing `Department` stub model | `apps/api/prisma/schema.prisma:130` | `id, name, isActive, employees[], positions[]` | Extended with `description`, `parentId`, `deletedAt` |
| Existing `Position` stub model | `apps/api/prisma/schema.prisma:145` | `id, name, departmentId, isActive, employees[]` | Extended with `description`, `deletedAt` |
| Employee relations (FK columns) | `apps/api/prisma/schema.prisma:98-99` | `employees.department_id`, `employees.position_id` | Referenced for delete-protection counts |
| Employee soft-delete field | `apps/api/prisma/schema.prisma:109` | `employees.deleted_at` — count only non-deleted employees | Delete-protection queries |
| Seeded admin role | `apps/api/src/rbac/prisma/seed-data.ts` | Already grants all permissions, including new 8 | No seed change needed |

## File Inventory

### Files to Create

**API — domain modules**
- `apps/api/src/department/department.module.ts` — NestJS module
- `apps/api/src/department/department.controller.ts` — 5 routes (list, create, get, update, delete) + 1 nested route (list positions in dept)
- `apps/api/src/department/department.service.ts` — CRUD + hierarchy + counts + delete-protection
- `apps/api/src/department/serializers/department.serializer.ts` — detail shape with `parent`, optional `children`, counts
- `apps/api/src/department/serializers/department-list.serializer.ts` — list-optimized shape
- `apps/api/src/department/interfaces/department-query.interface.ts` — inferred from Zod schema, used by service
- `apps/api/src/department/tests/department.service.spec.ts` — unit tests (see research.md §4 for scope)
- `apps/api/src/position/position.module.ts`
- `apps/api/src/position/position.controller.ts` — 5 routes (list, create, get, update, delete)
- `apps/api/src/position/position.service.ts`
- `apps/api/src/position/serializers/position.serializer.ts`
- `apps/api/src/position/interfaces/position-query.interface.ts`
- `apps/api/src/position/tests/position.service.spec.ts`

**API — migration**
- `apps/api/prisma/migrations/20260419_m05_departments_positions/migration.sql` — ALTER TABLE to add columns, self-FK, index on `deleted_at` and `parent_id`

**DTO package — Zod schemas**
- `packages/dto/src/department/create-department.schema.ts`
- `packages/dto/src/department/update-department.schema.ts`
- `packages/dto/src/department/department-query.schema.ts`
- `packages/dto/src/position/create-position.schema.ts`
- `packages/dto/src/position/update-position.schema.ts`
- `packages/dto/src/position/position-query.schema.ts`

**Types package — response shapes**
- `packages/types/src/department.ts` — `DepartmentResource`, `DepartmentListItem`
- `packages/types/src/position.ts` — `PositionResource`

### Files to Modify
- `apps/api/prisma/schema.prisma` — add `description`, `parentId`, `deletedAt`, self-relation (`parent`/`children`), indexes on `Department`; add `description`, `deletedAt`, index on `Position`
- `apps/api/src/app.module.ts` — import `DepartmentModule`, `PositionModule`
- `packages/dto/src/index.ts` — add flat re-exports for the 6 new schema files (ts-jest pattern used by M04)
- `packages/types/src/index.ts` — export `department.ts` and `position.ts`

### Files to Delete
(none)

## Complexity Tracking

No deviations from the codified CLAUDE.md rules — table left empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (none)    | —          | —                                   |
