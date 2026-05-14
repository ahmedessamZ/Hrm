# Tasks: M03 — RBAC & Permissions

**Input**: Design documents from `/specs/003-rbac-permissions/`
**Prerequisites**: plan.md ✅ | spec.md ✅ | research.md ✅ | data-model.md ✅

**Tests**: Unit tests included in Polish phase per spec acceptance criteria.

**Organization**: Tasks are grouped by functional increment. Each phase is independently completable and verifiable.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (no dependencies between tasks in the same group)
- **[US#]**: Which user story / functional group this task belongs to

---

## Phase 1: Setup

**Purpose**: Confirm the project structure exists and is ready for M03 additions.

*No files to create — the NestJS monorepo is already initialized from M01/M02. This phase is a readiness check.*

- [X] T001 Verify `apps/api/src/common/guards/` directory exists and `apps/api/prisma/seed.ts` is in place before proceeding

---

## Phase 2: Foundational — Prisma Schema & Migration

**Purpose**: Create all 5 RBAC database tables. Everything else depends on this.

**⚠️ CRITICAL**: No other phase can begin until migration runs successfully.

- [X] T002 Add `Role`, `Permission`, `RolePermission`, `AdminRole`, `EmployeeRole` models to `apps/api/prisma/schema.prisma`, and add `adminRoles AdminRole[]` back-relation to the existing `Admin` model and `employeeRoles EmployeeRole[]` back-relation to the existing `Employee` model — use the exact Prisma schema from `data-model.md`
- [X] T00X Run `pnpm --filter @hrm/api db:migrate` (i.e. `prisma migrate dev --name add_rbac_tables`) to generate and apply the migration

**Checkpoint**: `admins`, `employees`, `roles`, `permissions`, `role_permissions`, `admin_roles`, `employee_roles` tables all exist in the database. `prisma generate` completes without errors.

---

## Phase 3: US1 — Constants, Interfaces & Seed Data Definitions

**Goal**: All static lookup values and data shapes defined. These are pure TypeScript files with no runtime dependencies.

**Independent Test**: Files compile under `tsc --noEmit` with zero errors. PERMISSIONS has exactly 59 keys. ROLES has exactly 6 slugs. Seed data arrays are non-empty and consistent with `data-model.md`.

- [X] T00X [P] [US1] Create `apps/api/src/rbac/constants/permissions.ts` — `PERMISSIONS` const object with all 59 permission keys organized in 15 groups (employees, departments, positions, attendance, leave, work-plans, holidays, recruitment, assets, documents, medical-records, notifications, settings, reports, roles) and export `PermissionKey = typeof PERMISSIONS[keyof typeof PERMISSIONS]`
- [X] T00X [P] [US1] Create `apps/api/src/rbac/constants/roles.ts` — `ROLES` const object with 6 slugs: `HR_MANAGER: 'hr_manager'`, `HR_STAFF: 'hr_staff'`, `RECRUITER: 'recruiter'`, `DEPARTMENT_MANAGER: 'department_manager'`, `TEAM_LEAD: 'team_lead'`, `EMPLOYEE: 'employee'`
- [X] T00X [P] [US1] Create `apps/api/src/rbac/interfaces/rbac.interface.ts` — `UserWithRoles` interface (id, type, roles: string[]) and `RoleWithPermissions` interface (id, name, permissions: string[])
- [X] T00X [P] [US1] Create `apps/api/src/rbac/prisma/seed-data.ts` — export three arrays: `DEFAULT_PERMISSIONS` (59 items with key, displayName, group), `DEFAULT_ROLES` (6 items with name, displayName, description, target, isSystem), and `DEFAULT_ROLE_PERMISSIONS` (record mapping each role slug to its array of permission keys, per the mapping table in `data-model.md`)

**Checkpoint**: `tsc --noEmit` passes on all 4 files. Count assertions: `Object.keys(PERMISSIONS).length === 59`, `Object.keys(ROLES).length === 6`.

---

## Phase 4: US2 — RbacService

**Goal**: Core permission-checking service with request-scoped caching.

**Independent Test**: Instantiate `RbacService` with a mocked `PrismaService`. Call `getUserRoles` and `getUserPermissions` — verify single DB query fired (cache hit on second call returns cached result without querying). Call `assignRole` — verify `adminRoles.create` called. Call `removeRole` — verify `adminRoles.delete` called.

- [X] T00X [US2] Create `apps/api/src/rbac/services/rbac.service.ts` — implement `getUserRoles(req, userId, userType)`, `getUserPermissions(req, userId, userType)`, `hasPermission(req, userId, userType, permissionKey)`, `assignRole(userId, userType, roleName)`, `removeRole(userId, userType, roleName)`. Use a single nested Prisma include query (joining through `adminRoles`/`employeeRoles` → `rolePermissions` → `permission`) and cache results on `req` using key `"rbac:{userId}:{userType}"`. Use `AuthUser` from `apps/api/src/auth/interfaces/auth-user.interface.ts` for typing. Inject `PrismaService` from `apps/api/src/prisma/prisma.service.ts`.

**Checkpoint**: Unit test for `RbacService` passes with mocked PrismaService. Cache key is used on second call within same request.

---

## Phase 5: US3 — Decorators & Guards

**Goal**: `@Roles()` / `@Permissions()` decorators + the two RBAC guards that enforce them.

**Independent Test**: Apply `@Roles('hr_manager')` to a mock handler — reflector reads the metadata correctly. Apply `@Permissions('employees.create')` — reflector reads it. `RolesGuard.canActivate()` returns `true` when user has the role, throws `ForbiddenException` when not. `PermissionsGuard.canActivate()` returns `true` when user has all permissions, throws `ForbiddenException` when missing any.

- [X] T00X [P] [US3] Create `apps/api/src/rbac/decorators/roles.decorator.ts` — export `ROLES_KEY = 'roles'` and `@Roles(...roles: string[])` decorator using `SetMetadata(ROLES_KEY, roles)`
- [X] T0XX [P] [US3] Create `apps/api/src/rbac/decorators/permissions.decorator.ts` — export `PERMISSIONS_KEY = 'permissions'` and `@Permissions(...perms: PermissionKey[])` decorator using `SetMetadata(PERMISSIONS_KEY, perms)`; import `PermissionKey` from `apps/api/src/rbac/constants/permissions.ts`
- [X] T0XX [US3] Create `apps/api/src/rbac/guards/roles.guard.ts` — `@Injectable() RolesGuard implements CanActivate`; inject `Reflector` and `RbacService`; use `reflector.getAllAndOverride` with `ROLES_KEY`; if no metadata return `true`; call `rbacService.getUserRoles(req, user.id, user.type)`; **OR logic** — `roles.some(r => userRoles.includes(r))`; throw `ForbiddenException('Insufficient role')` on failure; use `user.id` (not `user.sub`) from `req.user as AuthUser`
- [X] T0XX [US3] Create `apps/api/src/rbac/guards/permissions.guard.ts` — same pattern as `RolesGuard` but uses `PERMISSIONS_KEY`; call `rbacService.getUserPermissions(req, user.id, user.type)`; **AND logic** — `perms.every(p => userPerms.includes(p))`; throw `ForbiddenException('Insufficient permissions')` on failure

**Checkpoint**: Guards return correct results for roles/permissions presence and absence. ForbiddenException (403) thrown — not UnauthorizedException (401).

---

## Phase 6: US4 — User Type Guards (AdminGuard / EmployeeGuard)

**Goal**: Simple user-type guards for `@UseGuards(AdminGuard, PermissionsGuard)` pattern. No DB dependency.

**Independent Test**: `AdminGuard.canActivate()` returns `true` when `req.user.type === 'admin'`, throws `ForbiddenException` otherwise. `EmployeeGuard` mirrors for `'employee'`.

- [X] T0XX [P] [US4] Create `apps/api/src/common/guards/admin.guard.ts` — `@Injectable() AdminGuard implements CanActivate`; read `req.user as AuthUser`; `if (user?.type !== 'admin') throw new ForbiddenException('Admin access required')`; return `true`
- [X] T0XX [P] [US4] Create `apps/api/src/common/guards/employee.guard.ts` — same pattern; `if (user?.type !== 'employee') throw new ForbiddenException('Employee access required')`
- [X] T0XX [US4] Update `apps/api/src/common/common.module.ts` — add `AdminGuard` and `EmployeeGuard` to both `providers` and `exports` arrays

**Checkpoint**: `CommonModule` exports both guards. Any module that imports `CommonModule` can use `AdminGuard` and `EmployeeGuard` in `@UseGuards()`.

---

## Phase 7: US5 — Seeding

**Goal**: `pnpm db:seed` creates all 59 permissions, 6 roles, and correct role-permission mappings idempotently.

**Independent Test**: Run `pnpm db:seed` twice — verify no duplicate rows. Query DB: `SELECT COUNT(*) FROM permissions` = 59, `FROM roles` = 6, `FROM role_permissions` matches total from mapping table. Verify `hr_manager` role has all 59 permissions. Verify `employee` role has 0 permissions.

- [X] T0XX [US5] Create `apps/api/src/rbac/services/seed.service.ts` — NestJS `@Injectable() SeedService`; inject `PrismaService`; implement `seedAll()`, `seedPermissions()`, `seedRoles()`, `seedRolePermissions()`; use `upsert` by `key` for permissions, `upsert` by `name` for roles, `createMany({ skipDuplicates: true })` for `role_permissions`; import arrays from `apps/api/src/rbac/prisma/seed-data.ts`
- [X] T0XX [US5] Update `apps/api/prisma/seed.ts` — after the existing admin upsert block, add RBAC seeding using a plain `PrismaClient` (no NestJS bootstrap); import `DEFAULT_PERMISSIONS`, `DEFAULT_ROLES`, `DEFAULT_ROLE_PERMISSIONS` from `apps/api/src/rbac/prisma/seed-data.ts`; implement the same idempotent upsert logic (`upsert` permissions by `key`, `upsert` roles by `name`, `createMany({ skipDuplicates: true })` for role-permission mappings — resolve role and permission IDs by querying after upserts); log counts of created/updated records

**Checkpoint**: `pnpm db:seed` exits with code 0. Running twice produces no errors and no new rows.

---

## Phase 8: US6 — Module Wiring

**Goal**: `RbacModule` registered globally, `RbacService`/guards available app-wide.

**Independent Test**: `AppModule` compiles. `nest start` boots without DI errors. `RbacService` is injectable in any module without importing `RbacModule`.

- [X] T0XX [US6] Create `apps/api/src/rbac/rbac.module.ts` — `@Global() @Module({ imports: [PrismaModule], providers: [RbacService, SeedService, RolesGuard, PermissionsGuard], exports: [RbacService, SeedService, RolesGuard, PermissionsGuard] }) export class RbacModule {}`
- [X] T0XX [US6] Update `apps/api/src/app.module.ts` — add `RbacModule` to the `imports` array (after `AuthModule`)

**Checkpoint**: `pnpm --filter @hrm/api build` completes with no TypeScript errors. App boots.

---

## Phase 9: Polish & Tests

**Purpose**: Unit test coverage for critical paths. Final build validation.

- [X] T0XX [P] Create `apps/api/src/rbac/rbac.spec.ts` — unit tests covering all classes introduced in M03:
  - `RbacService`: (1) `getUserRoles` returns role names for admin user, (2) `getUserRoles` returns role names for employee user, (3) second call returns cached result without querying DB, (4) returns empty array when user has no roles, (5) `getUserPermissions` returns flattened keys for admin user, (6) `getUserPermissions` returns flattened keys for employee user, (7) deduplicates permissions across roles, (8) `hasPermission` returns true when key present, (9) `hasPermission` returns false when key absent, (10) `assignRole` calls `adminRoles.create` with correct args, (11) `assignRole` calls `employeeRoles.create` with correct args, (12) `assignRole` throws `NotFoundException` when role not found, (13) `removeRole` calls `adminRoles.deleteMany` with correct args, (14) `removeRole` calls `employeeRoles.deleteMany` with correct args, (15) `removeRole` throws `NotFoundException` when role not found
  - `RolesGuard`: (1) returns true when no `@Roles()` decorator set, (2) OR logic — passes when user has any one matching role, (3) throws `ForbiddenException` when user has none of the required roles
  - `PermissionsGuard`: (1) returns true when no `@Permissions()` decorator set, (2) AND logic — passes when user has all required permissions, (3) throws `ForbiddenException` when any permission is missing
  - `AdminGuard`: (1) returns true when `user.type === 'admin'`, (2) throws `ForbiddenException` when `user.type === 'employee'`, (3) throws `ForbiddenException` when `req.user` is undefined
  - `EmployeeGuard`: (1) returns true when `user.type === 'employee'`, (2) throws `ForbiddenException` when `user.type === 'admin'`, (3) throws `ForbiddenException` when `req.user` is undefined
- [X] T0XX [P] Update `docs/STATUS.md` — mark M03 RBAC & Permissions as `complete` with today's date

**Checkpoint**: `pnpm --filter @hrm/api test` passes. `docs/STATUS.md` reflects completion.

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup check)
  └─► Phase 2 (Schema + Migration) ← BLOCKS EVERYTHING
        ├─► Phase 3 (Constants/Interfaces/Seed Data) — no DB needed, but T007 seed-data used by T017
        │     └─► Phase 4 (RbacService) — needs Prisma types from schema
        │           └─► Phase 5 (Guards + Decorators)
        │                 └─► Phase 8 (Module Wiring)
        ├─► Phase 6 (AdminGuard/EmployeeGuard) — independent of RbacService
        └─► Phase 7 (Seeding) — needs schema (T002) + seed-data (T007)
              └─► Phase 8 (Module Wiring) — needs SeedService

Phase 9 (Polish): after all phases complete
```

### Task-Level Dependencies

| Task | Depends On |
|------|-----------|
| T002 | T001 |
| T003 | T002 |
| T004–T007 | T003 (Prisma types available) |
| T008 | T004, T005, T006, T003 |
| T009–T010 | T004 (PermissionKey type) |
| T011 | T008, T009 |
| T012 | T008, T010 |
| T013–T014 | (none — only reads `req.user`) |
| T015 | T013, T014 |
| T016 | T007, T003 |
| T017 | T007, T003 |
| T018 | T008, T011, T012, T016 |
| T019 | T018 |
| T020 | T008, T011, T012 |
| T021 | All phases complete |

### Parallel Opportunities per Phase

```
# Phase 3 — all 4 tasks in parallel:
T004 (permissions.ts) | T005 (roles.ts) | T006 (interfaces) | T007 (seed-data.ts)

# Phase 5 — decorators in parallel, then guards:
T009 (roles.decorator) | T010 (permissions.decorator)
  └─► T011 (roles.guard) | T012 (permissions.guard) [parallel with each other]

# Phase 6 — all in parallel then update module:
T013 (admin.guard) | T014 (employee.guard)
  └─► T015 (common.module.ts)

# Phase 7 — service and seed.ts are independent:
T016 (seed.service.ts) | T017 (seed.ts)

# Phase 9 — tests and status update in parallel:
T020 (rbac.spec.ts) | T021 (STATUS.md)
```

---

## Implementation Strategy

### MVP (Minimum Viable Guard Stack)

1. Phase 2: Schema + migration
2. Phase 3: Constants + seed data
3. Phase 4: RbacService
4. Phase 5: RolesGuard + PermissionsGuard
5. **STOP**: M04 can now use `@Roles()` and `@Permissions()` decorators

### Full Completion

6. Phase 6: AdminGuard + EmployeeGuard
7. Phase 7: Seeding (`pnpm db:seed` creates default roles)
8. Phase 8: Module wiring
9. Phase 9: Tests + STATUS.md update

---

## Summary

| Phase | Tasks | Parallelizable | Blocks |
|-------|-------|---------------|--------|
| 1 Setup | 1 | — | Phase 2 |
| 2 Schema | 2 | T003 after T002 | All |
| 3 Constants/Data | 4 | All 4 [P] | Phase 4, 7 |
| 4 RbacService | 1 | — | Phase 5, 8 |
| 5 Guards | 4 | T009+T010 [P], T011+T012 [P] | Phase 8 |
| 6 Type Guards | 3 | T013+T014 [P] | Phase 8 |
| 7 Seeding | 2 | T016+T017 [P] | Phase 8 |
| 8 Wiring | 2 | T019 after T018 | Phase 9 |
| 9 Polish | 2 | T020+T021 [P] | — |
| **Total** | **21** | **11 [P]** | |

---

## Notes

- `req.user` is `AuthUser = { id, type }` — guards use `user.id`, NOT `user.sub` (see research.md §5)
- `RolesGuard` = OR logic. `PermissionsGuard` = AND logic.
- Guards throw `ForbiddenException` (403), not `UnauthorizedException` (401) — auth is already done by `JwtAuthGuard`
- `RbacModule` is `@Global()` — **do not** add it to `imports` in feature modules (M04, M05, etc.)
- `AdminGuard`/`EmployeeGuard` come from `CommonModule` — import `CommonModule` to use them
- Seeding is idempotent — `upsert` by unique key/name, `createMany skipDuplicates`
