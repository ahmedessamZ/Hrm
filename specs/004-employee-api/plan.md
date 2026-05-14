# Implementation Plan: M04 — Employee API

**Branch**: `004-employee-api` | **Date**: 2026-04-15 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-employee-api/spec.md`

---

## Summary

Full employee lifecycle API: HR Admin CRUD (list/create/read/update/soft-delete), Excel/CSV bulk import, employee self-service profile view/update, and avatar upload via a driver-based storage abstraction (local filesystem / S3). Built on the existing NestJS + Prisma stack with JWT cookie auth and RBAC from M02/M03.

This module introduces four owned database tables:

1. **`employees`** — extends the M02 stub (6 cols → 29 cols) with all profile fields.
2. **`files`** — new shared infrastructure owned by M04; first module to need file uploads.
3. **`departments`** — minimal stub (id, name, is_active, timestamps). M05 extends with description/parent/hierarchy.
4. **`positions`** — minimal stub (id, name, department_id, is_active, timestamps). M05 extends with description.

Three NestJS modules are created:

- **`StorageModule`** (`@Global`) — driver-based storage abstraction (`LocalStorageDriver`, `S3StorageDriver`) and `FilesService` for DB-backed file metadata.
- **`EmployeeModule`** — admin CRUD, bulk import, attendance/requests passthrough endpoints.
- **`ProfileModule`** — employee self-service endpoints (view/update own profile, upload avatar).

Employee ID generation uses a fixed `EMP-NNNN` format (e.g., `EMP-0001`, `EMP-0002`) with a single global sequence and an advisory lock to handle concurrency. Bulk import auto-generates passwords, logs welcome email payloads (stub — real email transport deferred), and uses a partial-success strategy (valid rows imported, failed rows skipped and reported).

---

## Technical Context

**Language/Version**: TypeScript 5.7 (strict mode), Node.js 22
**Primary Dependencies**: NestJS 10, Prisma 5.22, `@nestjs/platform-express` (Multer), `bcryptjs`, `zod`, `exceljs` (xlsx parsing), `papaparse` (csv parsing), `@aws-sdk/client-s3` (S3 driver), `uuid`
**Storage**: PostgreSQL — 2 new tables (`files`, `employees`) + 2 stub tables (`departments`, `positions`); local filesystem (`uploads/`) or S3-compatible object store for blobs
**Testing**: Jest 29 — unit tests for services (mocked `PrismaService`), e2e tests via `@nestjs/testing` + Supertest against a test Postgres DB (per `CLAUDE.md` feedback: no DB mocks)
**Target Platform**: Linux server (Node.js); local development also supported on macOS/WSL
**Project Type**: Backend feature module (NestJS) — three modules (`EmployeeModule`, `ProfileModule`, `StorageModule`), no frontend changes
**Performance Goals**: List endpoint < 200ms p95 for 10k employees (indexed sort columns, `_count` aggregates via nested Prisma); bulk import ≥ 500 rows/sec on a single pod
**Constraints**:
- Avatars ≤ 2 MB (image/jpeg, image/png, image/webp); imports ≤ 10 MB (xlsx or csv)
- Employee ID generation must be concurrency-safe — must never produce duplicates under parallel inserts
- All endpoints preserve the global response envelope `{ status, message, data, meta? }`
- Storage driver switch must be env-driven (`STORAGE_DRIVER=local|s3`) — no code change required between dev and prod
**Scale/Scope**: 29-field employee resource; 11 API endpoints (8 admin + 3 employee); target 10k employees per deployment

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*
*Post-design re-check (2026-04-15): All rules PASS. Clarifications (EMP-NNNN ID, no thumbnails, stub email, no repository) aligned with CLAUDE.md.*

No formal project constitution defined (`.specify/memory/constitution.md` is the untouched template). Constraints derived from `CLAUDE.md`:

| Rule | Status | Notes |
|------|--------|-------|
| No `tenant_id` anywhere | PASS | Zero tenant columns across all 4 tables |
| No feature flags / plan tiers | PASS | All endpoints unconditionally enabled |
| No business logic in controllers | PASS | Controllers only validate + delegate to services |
| No repository layer — Prisma IS the data layer | PASS | `EmployeeService` and `FilesService` call `PrismaService` directly; no repo classes |
| UUIDs for all PKs | PASS | All new tables use `@id @db.Uuid` |
| Timestamps on every table | PASS | `createdAt`/`updatedAt` on `employees`, `files`, `departments`, `positions` |
| No polymorphic relations | PASS | `files` is referenced via explicit nullable FK (`employees.avatar_id`); no `fileable_type`/`fileable_id` |
| Soft deletes via `deleted_at` where needed | PASS | `employees.deleted_at` present; `files` has no soft delete (storage is source of truth) |
| Zod DTOs from `@hrm/dto` | PASS | Will add `packages/dto/src/employee/` — 6 schemas (create, update, update-profile, query, import, avatar) |
| Shared types in `@hrm/types` | PASS | Will add `packages/types/src/employee.ts` with `EmployeeResource`, `EmployeeListResource`, `Gender`, `MaritalStatus`, `ContractType`, `EmployeeLevel`, `EmployeeStatus`, `SocialInsuranceStatus` |
| `/api/v1/admin/*` + `/api/v1/employee/*` prefixes | PASS | All admin routes under `/api/v1/admin/employees`; employee routes under `/api/v1/employee/profile` |
| Auth via guards (`JwtAuthGuard` + `AdminGuard` / `EmployeeGuard` / `RolesGuard`) | PASS | All admin endpoints guarded with `@UseGuards(AdminGuard, PermissionsGuard)`; employee endpoints with `EmployeeGuard`; RBAC via `@Permissions('employees.*')` |
| Migrations own only their module's tables | **PARTIAL — see Complexity Tracking** | M04 creates stub `departments` and `positions` tables that M05 will later `ALTER` (add description, parent_id, etc.). Documented below. |
| Strict TypeScript, no `any` | MUST ENFORCE | All new files must compile under strict mode |

---

## Project Structure

### Documentation (this feature)

```text
specs/004-employee-api/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (OpenAPI fragments)
│   ├── admin-employees.openapi.yaml
│   ├── admin-employees-import.openapi.yaml
│   ├── admin-employee-attendance.openapi.yaml
│   ├── admin-employee-requests.openapi.yaml
│   └── employee-profile.openapi.yaml
└── tasks.md             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code

```text
apps/api/
├── prisma/
│   ├── schema.prisma                       # MODIFY — extend Employee (stub → full 29 fields), add File/Department/Position models, add enums
│   ├── migrations/<timestamp>_m04_employee_and_storage/ # NEW — single migration covering all M04 tables
│   └── seed.ts                             # MODIFY — seed dev admin gets a demo department/position assignment
│
└── src/
    ├── app.module.ts                       # MODIFY — import StorageModule, EmployeeModule, ProfileModule
    │
    ├── storage/                            # NEW — @Global() storage abstraction (created by M04, consumed by M10/M11/M14/etc.)
    │   ├── storage.module.ts
    │   ├── storage.service.ts              # Driver dispatch (LocalStorageDriver vs S3StorageDriver), upload/delete
    │   ├── files.service.ts                # DB metadata CRUD — upsert File row after driver.put(), cascade delete on driver.remove()
    │   ├── drivers/
    │   │   ├── storage-driver.interface.ts # put(buffer, mime, collection) → { disk, path }; remove(disk, path); url(disk, path)
    │   │   ├── local.driver.ts             # writes to ./uploads/{collection}/{uuid}.{ext}
    │   │   └── s3.driver.ts                # AWS SDK v3 — PutObjectCommand, DeleteObjectCommand, getSignedUrl
    │   ├── interfaces/
    │   │   └── storage-config.interface.ts # Parsed STORAGE_* env config
    │   ├── constants/
    │   │   └── collections.ts              # 'avatars' | 'documents' | 'logos' | 'assets' | 'imports'
    │   └── tests/
    │       ├── files.service.spec.ts
    │       ├── local.driver.spec.ts
    │       └── storage.e2e-spec.ts
    │
    ├── employee/                           # NEW — Admin employee CRUD + import + attendance/requests passthrough
    │   ├── employee.module.ts
    │   ├── employee.controller.ts          # /api/v1/admin/employees — 8 admin endpoints
    │   ├── employee.service.ts             # List/create/update/softDelete + listAttendance (stub: returns []) + listRequests (stub: returns [])
    │   ├── employee-id.service.ts          # Fixed EMP-NNNN ID generation with advisory lock
    │   ├── employee-import.service.ts      # xlsx/csv parsing + per-row validation + batched insert
    │   ├── serializers/
    │   │   ├── employee.serializer.ts      # 29-field EmployeeResource (full)
    │   │   ├── employee-list.serializer.ts # Slim list resource
    │   │   └── employee-profile.serializer.ts # Employee self-view (same as full, excludes password_set_at)
    │   ├── interfaces/
    │   │   └── employee-query.interface.ts
    │   └── tests/
    │       ├── employee.service.spec.ts
    │       ├── employee-id.service.spec.ts
    │       ├── employee-import.service.spec.ts
    │       └── employee.e2e-spec.ts
    │
    ├── profile/                            # NEW — Employee self-service
    │   ├── profile.module.ts
    │   ├── profile.controller.ts           # /api/v1/employee/profile — view, update, avatar upload
    │   ├── profile.service.ts              # Whitelist-based updates; avatar replace logic
    │   └── tests/
    │       ├── profile.service.spec.ts
    │       └── profile.e2e-spec.ts
    │
    └── mail/                               # NEW — stub mailer (logs only; real transport deferred)
        ├── mail.module.ts                  # @Global()
        └── mail.service.ts                 # sendWelcomeEmail(to, tempPassword) — logs payload to console

packages/
├── dto/src/employee/                       # NEW — 6 Zod schemas shared with web
│   ├── create-employee.schema.ts
│   ├── update-employee.schema.ts
│   ├── update-profile.schema.ts
│   ├── employee-query.schema.ts
│   ├── import-employees.schema.ts          # (for validating row shape post-parse)
│   └── index.ts
├── dto/src/index.ts                        # MODIFY — uncomment `export * from './employee'`
│
└── types/src/
    ├── employee.ts                         # NEW — EmployeeResource, EmployeeListResource, all enums
    ├── file.ts                             # NEW — FileResource { id, url, original_name, mime_type, size }
    ├── pagination.ts                       # NEW — PaginatedResponse<T>, PaginationMeta (re-export from api-response)
    └── index.ts                            # MODIFY — add employee/file exports
```

**Structure Decision**: Three new NestJS feature modules (`EmployeeModule`, `ProfileModule`, `StorageModule`) plus a lightweight `MailModule` (stub — logs only). `StorageModule` is `@Global()` so M10/M11/M14 can inject `FilesService`/`StorageService` without re-importing. The `employees` table replaces the M02 stub; the `files`, `departments`, and `positions` tables are net-new (departments/positions are stubs to be extended by M05). All schema changes land in a single Prisma migration named `m04_employee_and_storage`.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | DB access client | `EmployeeService`, `ProfileService`, `FilesService`, `EmployeeIdService`, `EmployeeImportService`, `MailService` (for welcome-email audit log if added later) |
| `PrismaModule` | `apps/api/src/prisma/prisma.module.ts` | `PrismaService` provider (global) | Already `@Global()` — no re-import needed in new modules |
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | APP_GUARD enforcing auth unless `@Public()` | Runs globally — M04 endpoints require no explicit `@UseGuards(JwtAuthGuard)` |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Restricts to `req.user.type === 'admin'` | All `EmployeeController` endpoints |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | Restricts to `req.user.type === 'employee'` | All `ProfileController` endpoints |
| `RolesGuard` | `apps/api/src/common/guards/roles.guard.ts` | OR-logic on `@Roles()` metadata | Not used in M04 — permission-based control is sufficient |
| `PermissionsGuard` | `apps/api/src/common/guards/permissions.guard.ts` | AND-logic on `@Permissions()` metadata | Each admin endpoint uses `@Permissions('employees.view' \| 'employees.create' \| …)` |
| `@Permissions()` decorator | `apps/api/src/common/decorators/permissions.decorator.ts` | SetMetadata helper | All 8 admin endpoints |
| `@CurrentUser()` decorator | `apps/api/src/common/decorators/current-user.decorator.ts` | Extracts `AuthUser` from request | `ProfileController` methods (to resolve `req.user.id` → employee) |
| `AuthUser` interface | `apps/api/src/auth/interfaces/auth-user.interface.ts` | `{ id: string; type: 'admin' \| 'employee' }` | Shape of `req.user` consumed in guards and controllers |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Validates body/query against a Zod schema; throws 422 with `{ message, errors }` | Every DTO-validated route via `@Body(new ZodValidationPipe(schema))` |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps handler return in `{ status, message, data, meta? }` | Registered globally — M04 returns raw objects; interceptor handles envelope |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps thrown exceptions → `{ status: false, message, errors? }` | Handles 401/403/404/409/422 from new code |
| `PERMISSIONS` / `PermissionKey` | `apps/api/src/rbac/constants/permissions.ts` | Typed permission key constants (incl. `EMPLOYEES_VIEW/CREATE/UPDATE/DELETE/IMPORT`) | `@Permissions(PERMISSIONS.EMPLOYEES_VIEW)` on controller methods |
| `RbacService` | `apps/api/src/rbac/services/rbac.service.ts` | Role/permission lookup with per-request cache | Consumed transitively through `PermissionsGuard` |
| `@hrm/types` `ApiResponse`, `PaginationMeta` | `packages/types/src/api-response.ts` | Shared response envelope types | Used by serializers + imported by web |
| `UserStatus` enum | `packages/types/src/user-status.ts` | `active`/`inactive`/`suspended`/`terminated` reference | `EmployeeStatus` enum values reuse this vocabulary |
| `bcryptjs` (already installed via M02) | `package.json` | Password hashing | `EmployeeService.create()` and `EmployeeImportService` |
| `ConfigModule` + `EnvConfig` | `apps/api/src/config/` | Validated env config | `StorageModule` reads `STORAGE_DRIVER`, `STORAGE_LOCAL_ROOT`, `S3_*` |
| Global `ThrottlerGuard` | `apps/api/src/app.module.ts` | Default 100 req/min | Applies to all M04 endpoints; import endpoint adds stricter `@Throttle({ default: { limit: 5, ttl: 60000 }})` |
| `BelongsToDepartment` back-relation slot on `Department` | (new — stub) | Allows `Employee.department` relation | Stub created by M04, extended by M05 |

---

## File Inventory

### Files to Create

**Prisma + migration**
- `apps/api/prisma/migrations/<timestamp>_m04_employee_and_storage/migration.sql` — single migration generated by `prisma migrate dev`

**Storage module (`apps/api/src/storage/`)**
- `storage.module.ts` — `@Global()` module; imports `PrismaModule`, `ConfigModule`; provides `StorageService`, `FilesService`, driver tokens; exports `StorageService`, `FilesService`
- `storage.service.ts` — thin facade: `upload(buffer, mime, collection)` → creates file record + writes via active driver; `delete(fileId)` → removes blob + DB row
- `files.service.ts` — pure DB CRUD for `files` table; used by `StorageService`
- `drivers/storage-driver.interface.ts` — contract: `put(buf, opts) → { disk, path }`, `remove(disk, path)`, `url(disk, path)`
- `drivers/local.driver.ts` — fs/promises writes to `STORAGE_LOCAL_ROOT` (default `./uploads`); URL = `{APP_URL}/uploads/{collection}/{file}`
- `drivers/s3.driver.ts` — AWS SDK v3; disk = bucket name; URL = presigned or public depending on config
- `interfaces/storage-config.interface.ts` — typed shape of validated env
- `constants/collections.ts` — union type `Collection = 'avatars' | 'documents' | 'logos' | 'assets' | 'imports'`
- `tests/files.service.spec.ts`, `tests/local.driver.spec.ts`, `tests/storage.e2e-spec.ts`

**Employee module (`apps/api/src/employee/`)**
- `employee.module.ts` — imports `PrismaModule`, `StorageModule` (avatars during import), `MailModule`; controllers + providers
- `employee.controller.ts` — 8 admin endpoints guarded by `JwtAuthGuard` + `AdminGuard` + `PermissionsGuard`
- `employee.service.ts` — list (paginated + filtered + sorted), create (bcrypt + EmployeeId + welcome email), get, update, soft-delete, get-attendance (returns empty array until M06), get-requests (returns empty array until M07)
- `employee-id.service.ts` — `generate()`: acquire Postgres advisory lock, SELECT max `employee_id`, parse numeric suffix, increment, return `EMP-NNNN`
- `employee-import.service.ts` — parse via `exceljs` (xlsx) or `papaparse` (csv); per-row validate with Zod; batch-insert via `prisma.$transaction`; generate password per row; collect errors
- `serializers/employee.serializer.ts` — shape full 29-field `EmployeeResource`
- `serializers/employee-list.serializer.ts` — slim `EmployeeListResource`
- `serializers/employee-profile.serializer.ts` — employee self-view (full profile minus password metadata)
- `interfaces/employee-query.interface.ts` — typed query params
- `tests/employee.service.spec.ts`, `tests/employee-id.service.spec.ts`, `tests/employee-import.service.spec.ts`, `tests/employee.e2e-spec.ts`

**Profile module (`apps/api/src/profile/`)**
- `profile.module.ts` — imports `PrismaModule`, `StorageModule`
- `profile.controller.ts` — `GET /profile`, `PUT /profile`, `POST /profile/avatar` guarded by `JwtAuthGuard` + `EmployeeGuard`
- `profile.service.ts` — `findMe(userId)`, `updateMe(userId, dto)` whitelist-filtered, `replaceAvatar(userId, file)` delete-old-then-upload-new
- `tests/profile.service.spec.ts`, `tests/profile.e2e-spec.ts`

**Mail module (`apps/api/src/mail/`)**
- `mail.module.ts` — `@Global()`
- `mail.service.ts` — `sendWelcomeEmail(to: string, tempPassword: string)` — logs payload to console (stub; real transport deferred)

**Shared packages**
- `packages/dto/src/employee/create-employee.schema.ts` — Zod `CreateEmployeeSchema`
- `packages/dto/src/employee/update-employee.schema.ts` — `UpdateEmployeeSchema` (partial)
- `packages/dto/src/employee/update-profile.schema.ts` — restricted to 5 whitelisted fields
- `packages/dto/src/employee/employee-query.schema.ts` — pagination + filters
- `packages/dto/src/employee/import-employees.schema.ts` — row-level schema used per-row by the importer
- `packages/dto/src/employee/index.ts` — barrel
- `packages/types/src/employee.ts` — `EmployeeResource`, `EmployeeListResource`, enums (`Gender`, `MaritalStatus`, `ContractType`, `EmployeeLevel`, `EmployeeStatus`, `SocialInsuranceStatus`)
- `packages/types/src/file.ts` — `FileResource`
- `packages/types/src/pagination.ts` — re-export `PaginationMeta` + add `PaginatedResponse<T>`

### Files to Modify

- `apps/api/prisma/schema.prisma` — (a) extend `Employee` stub from 6 → 29 columns and add relations; (b) add `File`, `Department` (stub), `Position` (stub) models + their enums (`Gender`, `MaritalStatus`, `ContractType`, `EmployeeLevel`, `EmployeeStatus`, `SocialInsuranceStatus`)
- `apps/api/prisma/seed.ts` — add a seed step that creates a demo `Engineering` department + `Backend Developer` position and assigns the seeded admin to allow login flows to resolve to an employee; keep idempotent via upsert on name
- `apps/api/src/app.module.ts` — import `StorageModule`, `EmployeeModule`, `ProfileModule`, `MailModule`
- `apps/api/src/main.ts` — (if not already) register static serving for `/uploads` in local mode (`app.useStaticAssets(...)` guarded by `STORAGE_DRIVER === 'local'`)
- `apps/api/.env.example` — add `STORAGE_DRIVER`, `STORAGE_LOCAL_ROOT`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL_BASE`, `APP_URL`
- `apps/api/src/config/env.validation.ts` — extend `EnvConfig` + validation schema with storage fields + `APP_URL`
- `packages/dto/src/index.ts` — uncomment `export * from './employee/index'`
- `packages/types/src/index.ts` — uncomment `export * from './employee'`; add `export * from './file'`; `export * from './pagination'`
- `docs/STATUS.md` — (updated by implementer on completion, not by planner) — will flip M04 to `complete`

### Files to Delete

(none)

---

## Complexity Tracking

> Two deviations from strict conventions, both required by the delivery model and documented here.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| **M04 creates stub `departments` and `positions` tables that M05 will later `ALTER`** (partial violation of "Each feature creates ONLY the Prisma models and migrations it owns") | Employee has required FKs (`department_id`, `position_id`). `STATUS.md` and the 3-engineer parallel track put M04 and M05 on separate owners, both unblocked after M03. M04 cannot wait for M05. Mirrors the established pattern — M02 created stub `admins`/`employees`, and M03/M04 extend them. | **Make M05 a hard prereq of M04**: rejected — blocks parallel execution explicitly called out in `STATUS.md` § "3-Engineer Parallel Tracks". **Drop the FK and use plain UUID columns**: rejected — loses referential integrity; introduces orphaned employees if a department is later deleted; forces runtime JOIN logic instead of Prisma relations. |
| **M04 owns the `files` table and storage abstraction** (no dedicated "storage" module exists in `STATUS.md`, yet specs M10/M11/M14/M07/M09 all reference it) | Six downstream modules consume `files`/`StorageService`. Leaving it for a later module would block M04's avatar feature and introduce a hidden cross-module dependency. M04 is the earliest consumer, so ownership lands here. | **Defer storage to M11 (Documents)**: rejected — M04 needs avatars now; deferring breaks the avatar acceptance criterion and requires M04 to stub the `files` table anyway. **Create a separate M03.5 module**: rejected — `STATUS.md` numbering is fixed; introducing a module outside the plan creates spec-drift. **Inline avatar storage only in M04**: rejected — M10/M11/M14 specs already say "via the storage abstraction (files table)" verbatim; duplicating storage logic per-module violates DRY and guarantees divergence. |

Both deviations are additive and do not regress existing conventions — they extend the scope of a single module rather than altering architectural rules.

---
