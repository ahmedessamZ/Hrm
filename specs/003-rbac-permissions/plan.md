# Implementation Plan: M03 — RBAC & Permissions

**Branch**: `003-rbac-permissions` | **Date**: 2026-04-14 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-rbac-permissions/spec.md`

---

## Summary

Custom role-based access control system built on NestJS guards and Prisma. Introduces 5 database tables (`roles`, `permissions`, `role_permissions`, `admin_roles`, `employee_roles`), a `@Global()` `RbacModule` that exports `RbacService`, `RolesGuard`, and `PermissionsGuard`. `AdminGuard` and `EmployeeGuard` (user-type checks) live in `CommonModule`. Six default roles and 59 permissions are seeded idempotently via plain Prisma calls in `prisma/seed.ts`. No API endpoints — pure infrastructure consumed by all subsequent feature modules.

---

## Technical Context

**Language/Version**: TypeScript 5.7 (strict mode), Node.js 22
**Primary Dependencies**: NestJS 10, Prisma 5.22, `@nestjs/common` (Reflector, SetMetadata, ForbiddenException), `passport-jwt`
**Storage**: PostgreSQL — 5 new tables via Prisma migration
**Testing**: Jest 29 — unit tests for `RbacService` and guards using mocked `PrismaService`
**Target Platform**: Linux server (Node.js)
**Project Type**: Backend infrastructure module (NestJS feature module, no API endpoints)
**Performance Goals**: Permission check = 1 DB query per request lifecycle (single nested include, result cached in `req` Map)
**Constraints**: Guards must run after `JwtAuthGuard`; `RbacModule` is `@Global()` so feature modules need no explicit import; `AdminGuard`/`EmployeeGuard` have no DB dependency
**Scale/Scope**: 6 default roles, 59 permissions, role-permission mappings per default mapping table

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

No formal project constitution defined (`.specify/memory/constitution.md` is a blank template). Constraints derived from `CLAUDE.md`:

| Rule | Status | Notes |
|------|--------|-------|
| No `tenant_id` anywhere | PASS | No tenant columns in any M03 table |
| No feature flags or plan tiers | PASS | Pure permission-based access |
| No business logic in controllers | PASS | No controllers in this module |
| No repository layer — Prisma is data access | PASS | `RbacService` uses `PrismaService` directly |
| UUIDs for all PKs | PASS | All 5 tables use `@id @db.Uuid` |
| Timestamps on every table | PASS | `createdAt`/`updatedAt` on all tables |
| No polymorphic relations | PASS | Separate `admin_roles` and `employee_roles` (no polymorphic `model_has_roles`) |
| Strict TypeScript, no `any` | MUST ENFORCE | All new files must compile under strict mode |

---

## Project Structure

### Documentation (this feature)

```text
specs/003-rbac-permissions/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
└── tasks.md             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code

```text
apps/api/
├── prisma/
│   ├── schema.prisma              # MODIFY — add 5 RBAC models + relations on Admin/Employee
│   └── seed.ts                    # MODIFY — extend with RBAC permissions/roles/mappings
│
└── src/
    ├── app.module.ts              # MODIFY — import RbacModule
    ├── common/
    │   ├── common.module.ts       # MODIFY — add AdminGuard, EmployeeGuard to providers + exports
    │   └── guards/
    │       ├── admin.guard.ts     # CREATE
    │       └── employee.guard.ts  # CREATE
    └── rbac/
        ├── rbac.module.ts         # CREATE — @Global() module
        ├── services/
        │   ├── rbac.service.ts    # CREATE — getUserRoles, getUserPermissions, assignRole, removeRole
        │   └── seed.service.ts    # CREATE — seedAll(), seedPermissions(), seedRoles(), seedRolePermissions()
        ├── guards/
        │   ├── roles.guard.ts     # CREATE — OR logic on @Roles()
        │   └── permissions.guard.ts # CREATE — AND logic on @Permissions()
        ├── decorators/
        │   ├── roles.decorator.ts      # CREATE — @Roles(...roleNames)
        │   └── permissions.decorator.ts # CREATE — @Permissions(...permKeys)
        ├── constants/
        │   ├── permissions.ts     # CREATE — PERMISSIONS object (59 keys) + PermissionKey type
        │   └── roles.ts           # CREATE — ROLES object (6 slugs)
        ├── interfaces/
        │   └── rbac.interface.ts  # CREATE — UserWithRoles, RoleWithPermissions
        ├── prisma/
        │   └── seed-data.ts       # CREATE — default roles[], permissions[], role-permission mapping[]
        └── rbac.spec.ts           # CREATE — unit tests
```

**Structure Decision**: Backend-only feature module. No frontend changes. `RbacModule` is `@Global()` and imported in `AppModule`. `AdminGuard`/`EmployeeGuard` live in `CommonModule` as they have no DB dependency.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | DB access client | `RbacService`, `SeedService`, `seed.ts` |
| `PrismaModule` | `apps/api/src/prisma/prisma.module.ts` | `PrismaService` provider | Imported by `RbacModule` |
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | JWT validation (must run before RBAC guards) | Guard composition in consuming modules |
| `AuthUser` interface | `apps/api/src/auth/interfaces/auth-user.interface.ts` | `{ id: string; type: 'admin' \| 'employee' }` — shape of `req.user` | All 4 new guards |
| `CommonModule` | `apps/api/src/common/common.module.ts` | Shared infrastructure module | Extended to export `AdminGuard`, `EmployeeGuard` |
| `AppModule` | `apps/api/src/app.module.ts` | Root module | Extended to import `RbacModule` |
| `prisma/seed.ts` | `apps/api/prisma/seed.ts` | Seed entry point for `pnpm db:seed` | Extended with RBAC seed logic |
| `schema.prisma` | `apps/api/prisma/schema.prisma` | Prisma schema — Admin + Employee stub models already defined | Extended with 5 RBAC models and back-relations |

---

## File Inventory

### Files to Create

- `apps/api/src/rbac/rbac.module.ts` — `@Global()` NestJS module; imports `PrismaModule`; exports `RbacService`, `RolesGuard`, `PermissionsGuard`, `SeedService`
- `apps/api/src/rbac/services/rbac.service.ts` — `getUserRoles`, `getUserPermissions`, `hasPermission`, `assignRole`, `removeRole`; request-scoped `Map` cache on `req`
- `apps/api/src/rbac/services/seed.service.ts` — NestJS `@Injectable()` seed service; callable programmatically by future tooling
- `apps/api/src/rbac/guards/roles.guard.ts` — Reads `@Roles()` metadata; OR logic; throws `ForbiddenException` on failure
- `apps/api/src/rbac/guards/permissions.guard.ts` — Reads `@Permissions()` metadata; AND logic; throws `ForbiddenException` on failure
- `apps/api/src/rbac/decorators/roles.decorator.ts` — `@Roles(...roleNames: string[])` via `SetMetadata`
- `apps/api/src/rbac/decorators/permissions.decorator.ts` — `@Permissions(...permKeys: PermissionKey[])` via `SetMetadata`
- `apps/api/src/rbac/constants/permissions.ts` — `PERMISSIONS` const object (59 keys), `PermissionKey` type
- `apps/api/src/rbac/constants/roles.ts` — `ROLES` const object (6 default role slugs)
- `apps/api/src/rbac/interfaces/rbac.interface.ts` — `UserWithRoles`, `RoleWithPermissions` interfaces
- `apps/api/src/rbac/prisma/seed-data.ts` — Default role definitions, permission definitions, role→permission mapping arrays
- `apps/api/src/rbac/rbac.spec.ts` — Unit tests for `RbacService` and guards (mocked `PrismaService`)
- `apps/api/src/common/guards/admin.guard.ts` — Checks `req.user.type === 'admin'`; throws `ForbiddenException` otherwise
- `apps/api/src/common/guards/employee.guard.ts` — Checks `req.user.type === 'employee'`; throws `ForbiddenException` otherwise

### Files to Modify

- `apps/api/prisma/schema.prisma` — Add `Role`, `Permission`, `RolePermission`, `AdminRole`, `EmployeeRole` models; add `adminRoles AdminRole[]` relation to `Admin`; add `employeeRoles EmployeeRole[]` relation to `Employee`
- `apps/api/prisma/seed.ts` — Append RBAC seeding (permissions upsert by `key`, roles upsert by `name`, role-permission mappings via `createMany` with `skipDuplicates`)
- `apps/api/src/app.module.ts` — Add `RbacModule` to `imports` array
- `apps/api/src/common/common.module.ts` — Add `AdminGuard` and `EmployeeGuard` to `providers` and `exports`

### Files to Delete

(none)

---

## Complexity Tracking

No constitution violations. All decisions within `CLAUDE.md` conventions.
