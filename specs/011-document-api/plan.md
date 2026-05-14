# Implementation Plan: M11 — Document API

**Branch**: `feature/011-Document-API` | **Date**: 2026-04-23 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/011-document-api/spec.md`

## Summary

M11 delivers a backend-only document-management API with a hierarchical folder structure, file uploads via the existing storage abstraction, admin CRUD + soft-delete/restore, and scoped employee read/download access. Employee visibility is gated by per-document assignment, per-document `is_private`, and a transitive per-folder `is_private` override (clarified during `/speckit-clarify`). Downloads always stream with `Content-Disposition: attachment` (RFC 5987-encoded). Folder names are case-insensitively unique within the same parent. The underlying file in storage is retained on soft-delete so `restore` is fully reversible; there is no hard-delete endpoint in this module. Implementation follows the established NestJS Controller → DTO (Zod) → Service → Prisma pattern, reuses the storage, auth, and employee modules, and adds one service-layer change to the storage driver interface (`get(disk, path): Promise<Buffer>`) to support authorization-gated downloads.

## Technical Context

**Language/Version**: TypeScript 5 (strict) on Node.js 20 LTS
**Primary Dependencies**: NestJS 10, Prisma 5, Zod (via `@hrm/dto`), `@nestjs/platform-express` (multer), `@hrm/types`
**Storage**: PostgreSQL 15 (Prisma) + filesystem/S3 via existing storage abstraction (`StorageService` / `StorageDriver`)
**Testing**: Jest 29 + ts-jest (service-layer unit tests with mocked `PrismaService`, per Constitution Principle V)
**Target Platform**: Linux server (container), single-tenant per deployment (no multi-tenancy)
**Project Type**: Web-service module inside `apps/api` of an existing monorepo (Turborepo + pnpm)
**Performance Goals**: Not explicitly quantified by the spec. Design targets: paginated list p95 < 200 ms at 10k documents / 1k folders; download throughput bounded only by storage driver bandwidth. Formal NFR targets deferred to the platform-wide M32 (testing infrastructure) module.
**Constraints**: 20 MB max upload size; allowed MIMEs fixed to a 10-entry whitelist (spec §Business Rules §6 / §Validation Rules `CreateDocumentDto.file`); no orphan-file purge in scope; no hard delete.
**Scale/Scope**: PaaS single-tenant per deployment. Expected per-tenant: ≤ 10 HR admins, ≤ 5k employees, ≤ 50k documents, ≤ 2k folders. Folder nesting depth is unbounded by the schema; circular-reference check traverses the parent chain.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Applies to M11? | Compliance |
|-----------|-----------------|------------|
| I. CLAUDE.md Integrity (NON-NEGOTIABLE) | Yes | **PASS** — this plan does NOT run `update-agent-context.sh` (per the constitution's Sync Impact Report deferred TODO). No file under this feature modifies `CLAUDE.md`. |
| II. Spec-Driven Development | Yes | **PASS** — artifacts live under `specs/011-document-api/`. One clarification deviation (`limit` → `per_page` for codebase consistency) is recorded as a follow-up Q/A in `spec.md` §Clarifications. |
| III. Module Scope Discipline | Yes | **PASS with scoped cross-module edit** — M11 creates only `Folder` and `Document` Prisma models and the `folders` / `documents` migrations. One justified cross-module edit is needed: add a `get(disk, path): Promise<Buffer>` method to `StorageDriver` (and both implementations) so the download endpoint can stream bytes through NestJS for authorization. See "Complexity Tracking" below. |
| IV. Architectural Conventions Are Normative | Yes | **PASS** — Controller → DTO → Service → Prisma layering; `@hrm/dto` Zod schemas; existing guards (`JwtAuthGuard`, `AdminGuard`, `EmployeeGuard`); `ResponseInterceptor` and `HttpExceptionFilter`; UUID PKs; snake_case columns via `@map`; `deleted_at` soft-delete; `per_page` pagination (aligned with all other API modules); no `tenant_id`, no feature flags. |
| V. Service-Layer Test Coverage | Yes | **PASS** — every branching service method has a unit test listed in §Task-Ready Test Coverage (written during `/speckit-tasks`). The spec's e2e acceptance criteria that cannot currently run (no M32 infra) are covered by service-level unit tests of the same logic path, per Principle V carve-out. |

**Initial gate: PASS.** Proceeding to Phase 0.

### Post-Design Re-Check (2026-04-23)

After Phase 0 (`research.md`) and Phase 1 (`data-model.md`, `contracts/`, `quickstart.md`) were produced:

- **Principle I (CLAUDE.md Integrity)** — PASS. No artifact in this feature touches `CLAUDE.md`. Phase 1 step 3 (`update-agent-context.sh`) was deliberately skipped; see §Notes.
- **Principle II (Spec-Driven Development)** — PASS. `spec.md` §Clarifications now has a 2026-04-23 session with six Q/A entries (five from `/speckit-clarify`, one follow-up for `per_page` naming recorded during this plan run).
- **Principle III (Module Scope Discipline)** — PASS. Only `Folder` and `Document` models are added to `schema.prisma`. The one scoped cross-module edit (storage `get()` method) is justified in §Complexity Tracking and remains strictly additive (no existing call site is modified).
- **Principle IV (Architectural Conventions)** — PASS. `data-model.md` mirrors existing Prisma conventions (camelCase TS + `@map` snake_case columns, UUID PKs, `@db.Timestamptz`, `deleted_at` soft-delete, `@@index`). DTOs follow the existing Zod + `z.coerce.number()` + `per_page` convention. Controllers/guards/interceptors match existing modules.
- **Principle V (Service-Layer Test Coverage)** — PASS. §Task-Ready Test Coverage lists every branching path in `FolderService` and `DocumentService`. Any e2e AC that cannot currently run (M32 infrastructure absent) has a service-level unit-test counterpart in the same list.

**Post-design gate: PASS.** Plan is ready for `/speckit-tasks`.

## Phase 0: Research Outcomes

See [research.md](./research.md). All NEEDS CLARIFICATION items resolved — there are none remaining after `/speckit-clarify` and this planning pass.

## Phase 1: Design Outcomes

See:
- [data-model.md](./data-model.md) — Prisma schema additions, indexes, constraints, derivation rules.
- [contracts/](./contracts) — per-endpoint OpenAPI fragments for admin folder/document and employee document endpoints.
- [quickstart.md](./quickstart.md) — local setup, migration run, and manual verification script.

## Project Structure

### Documentation (this feature)

```text
specs/011-document-api/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── admin-folders.yaml
│   ├── admin-documents.yaml
│   └── employee-documents.yaml
├── tasks.md             # Phase 2 — created by /speckit-tasks (not this command)
└── spec.md              # Input (already written & clarified)
```

### Source Code (monorepo)

```text
apps/api/
├── src/
│   ├── document/                        # NEW — this feature
│   │   ├── document.module.ts
│   │   ├── folder.service.ts
│   │   ├── folder.controller.ts         # /api/v1/admin/folders
│   │   ├── document.service.ts
│   │   ├── document.controller.ts       # /api/v1/admin/documents
│   │   ├── document-employee.controller.ts  # /api/v1/employee/documents
│   │   ├── serializers/
│   │   │   ├── folder.serializer.ts
│   │   │   ├── document.serializer.ts
│   │   │   └── document-employee.serializer.ts
│   │   ├── interfaces/
│   │   │   ├── folder-query.interface.ts
│   │   │   └── document-query.interface.ts
│   │   └── tests/
│   │       ├── folder.service.spec.ts
│   │       └── document.service.spec.ts
│   ├── storage/                         # MODIFIED (scoped cross-module edit)
│   │   ├── drivers/
│   │   │   ├── storage-driver.interface.ts   # + `get(disk, path): Promise<Buffer>`
│   │   │   ├── local.driver.ts               # + `get()` impl (fs.readFile)
│   │   │   └── s3.driver.ts                  # + `get()` impl (GetObjectCommand)
│   │   └── storage.service.ts               # + `get(fileId): Promise<{ file, buffer }>`
│   └── app.module.ts                    # MODIFIED — register DocumentModule
├── prisma/
│   ├── schema.prisma                    # MODIFIED — add Folder, Document models + relations on Admin/Employee/File
│   └── migrations/
│       └── YYYYMMDDHHMMSS_create_folders_and_documents/
│           └── migration.sql            # NEW — includes partial unique index on (parent_id, lower(name))
packages/
├── dto/src/
│   └── document/                        # NEW
│       ├── create-folder.schema.ts
│       ├── update-folder.schema.ts
│       ├── folder-query.schema.ts
│       ├── create-document.schema.ts
│       ├── update-document.schema.ts
│       └── document-query.schema.ts
└── types/src/
    ├── document.ts                      # NEW — DocumentResource, FolderResource, etc.
    └── index.ts                         # MODIFIED — re-export document.ts
```

**Structure Decision**: Web-service module. Single NestJS feature module named `document` (singular, matching existing convention: `employee`, `department`, `attendance`). Folder-related code lives alongside document code in the same module because they share ownership, migration, and test fixtures (one-to-many via `folder_id`). Shared DTOs under `packages/dto/src/document/` and shared types under `packages/types/src/document.ts` follow the established mono-file-per-module convention.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | JWT validation + attaches `req.user = { id, type }` | All 3 M11 controllers |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Requires `req.user.type === 'admin'` | `FolderController`, `DocumentController` (admin) |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | Requires `req.user.type === 'employee'` | `DocumentEmployeeController` |
| `@CurrentUser()` | `apps/api/src/common/decorators/current-user.decorator.ts` | Injects `AuthUser { id: string; type: 'admin' \| 'employee' }` | All 3 controllers (set `created_by`, filter employee visibility, update `last_accessed_at`) |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | `new ZodValidationPipe(schema)` — throws 422 on failure | All 6 DTOs (create/update/query × folder/document) |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data, meta? }` | All JSON endpoints (applied globally; download endpoints bypass by using `@Res()` to stream raw bytes) |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps exceptions to `{ status: false, message, errors }` | All endpoints (global) |
| `StorageService.upload()` | `apps/api/src/storage/storage.service.ts:17` | `upload(buffer, mime, 'document', originalName) → File` | `DocumentService.create()` |
| `StorageService.delete()` | `apps/api/src/storage/storage.service.ts:39` | Removes file from disk + DB | Not used by M11 (files are retained on soft-delete; hard delete is out-of-scope) |
| `StorageService.get()` | **NEW** — add to same file | `get(fileId) → { file, buffer }` for authorization-gated streaming | `DocumentService.download()` — admin + employee |
| `StorageService.toFileResource()` | `apps/api/src/storage/storage.service.ts:51` | Serializes `File` → `FileResource` | Admin `DocumentResource.file` (URL is not used by employees since download is gated) |
| `FilesService` | `apps/api/src/storage/files.service.ts` | CRUD on `files` table | Transitive via `StorageService` — not imported directly |
| `EmployeeService.findById()` | `apps/api/src/employee/employee.service.ts` | Validates employee exists & is not soft-deleted | `DocumentService.create/update` — validates `assigned_to` |
| `prisma` Prisma client | `apps/api/src/prisma/prisma.service.ts` | Database access (transactions, queries) | `FolderService`, `DocumentService` |
| `File` Prisma model | `apps/api/prisma/schema.prisma:177` | Files table (unchanged) | `Document.file_id` FK references it |
| `Admin` Prisma model | `apps/api/prisma/schema.prisma:21` | Admins table | `Folder.created_by`, `Document.created_by` FKs |
| `Employee` Prisma model | `apps/api/prisma/schema.prisma:83` | Employees table | `Document.assigned_to` FK |
| Existing Zod pattern | `packages/dto/src/employee/employee-query.schema.ts` | `z.coerce.number().int().min(1).max(100).default(15)` for `per_page` etc. | Copy for M11 DTO query schemas |
| `department` module layout | `apps/api/src/department/` | Reference pattern: `controller.ts` / `service.ts` / `module.ts` / `serializers/` / `interfaces/` | M11 directory structure mirrors this |

## File Inventory

### Files to Create

**Backend (`apps/api`):**
- `apps/api/src/document/document.module.ts` — registers all 3 controllers + 2 services; imports `StorageModule`, `EmployeeModule`, `PrismaModule`; configures multer via `MulterModule.register({ storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } })`.
- `apps/api/src/document/folder.service.ts` — folder CRUD; circular-reference traversal; empty-folder check on delete; case-insensitive name-uniqueness check.
- `apps/api/src/document/folder.controller.ts` — `/api/v1/admin/folders` (5 endpoints). Guards: `AdminGuard`, `PermissionsGuard` (JwtAuthGuard runs globally).
- `apps/api/src/document/document.service.ts` — document CRUD; soft-delete/restore; visibility query builder for employee scope (includes recursive private-folder ancestry check); download orchestration (fetch `File` via FK, call `StorageService.get()`, update `last_accessed_at`).
- `apps/api/src/document/document.controller.ts` — `/api/v1/admin/documents` (7 endpoints). Guards: `AdminGuard`, `PermissionsGuard` (JwtAuthGuard runs globally). Uses `FileInterceptor('file')` on `POST`.
- `apps/api/src/document/document-employee.controller.ts` — `/api/v1/employee/documents` (3 endpoints). Guards: `EmployeeGuard` (JwtAuthGuard runs globally). All queries go through `DocumentService` with `scope: 'employee', userId: user.id`.
- `apps/api/src/document/serializers/folder.serializer.ts` — DB → `FolderResource` (counts, nested children, creator).
- `apps/api/src/document/serializers/document.serializer.ts` — DB → admin `DocumentResource`.
- `apps/api/src/document/serializers/document-employee.serializer.ts` — DB → employee `DocumentResource` (simplified, no `assigned_to` / `is_private` / `created_by`).
- `apps/api/src/document/interfaces/folder-query.interface.ts` — typed `FolderQueryDto` from Zod schema.
- `apps/api/src/document/interfaces/document-query.interface.ts` — typed `DocumentQueryDto`.
- `apps/api/src/document/tests/folder.service.spec.ts` — unit tests (mocked `PrismaService`): create, get-with-counts, list-by-parent, move, circular-ref rejection (self + descendant), name-uniqueness collision, non-empty delete rejection.
- `apps/api/src/document/tests/document.service.spec.ts` — unit tests: create with upload, soft-delete, restore, list with filters, employee-visibility scoping (assigned / shared / private-folder ancestor rejection), download updates `last_accessed_at` best-effort.
- `apps/api/prisma/migrations/YYYYMMDDHHMMSS_create_folders_and_documents/migration.sql` — generated by `prisma migrate dev --create-only` with **manual addition**: `CREATE UNIQUE INDEX folders_parent_name_unique ON folders (parent_id, lower(name)) WHERE deleted_at IS NULL;`.

**Shared packages:**
- `packages/dto/src/document/create-folder.schema.ts`
- `packages/dto/src/document/update-folder.schema.ts`
- `packages/dto/src/document/folder-query.schema.ts`
- `packages/dto/src/document/create-document.schema.ts` — includes MIME whitelist, file-size ceiling (validated at multer level; schema validates metadata fields only)
- `packages/dto/src/document/update-document.schema.ts`
- `packages/dto/src/document/document-query.schema.ts`
- `packages/types/src/document.ts` — `FolderResource`, `FolderSummary`, `DocumentResource`, `DocumentEmployeeResource`, `FolderListResponse`, `DocumentListResponse`

### Files to Modify

- `apps/api/src/app.module.ts` — register `DocumentModule` in the `imports` array.
- `apps/api/prisma/schema.prisma` — add `Folder` and `Document` models; add inverse relations on `Admin` (`folders: Folder[]`, `documents: Document[]`), `Employee` (`assignedDocuments: Document[]`), `File` (`documents: Document[]`). The `@@index` declarations are included per spec.
- `apps/api/src/storage/drivers/storage-driver.interface.ts` — add `get(disk: string, path: string): Promise<Buffer>` to the `StorageDriver` interface.
- `apps/api/src/storage/drivers/local.driver.ts` — implement `get()` using `fs.readFile(path.join(this.localRoot, filePath))`.
- `apps/api/src/storage/drivers/s3.driver.ts` — implement `get()` using AWS SDK `GetObjectCommand` + stream-to-buffer.
- `apps/api/src/storage/storage.service.ts` — add `async get(fileId: string): Promise<{ file: File; buffer: Buffer }>` that calls `filesService.findById()` + `driver.get()`.
- `packages/dto/src/index.ts` — append re-exports for 6 new document schemas.
- `packages/types/src/index.ts` — append `export * from './document';`.

### Files to Delete

(none)

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| Cross-module edit: add `get()` to `StorageDriver` interface + both drivers + `StorageService.get()` wrapper (Principle III) | The spec requires authorization-gated download streams (admin + employee, with employee-visibility rules including private-folder ancestry). The current `StorageDriver` only exposes `put`, `remove`, and `url` — it has no primitive to read bytes. Using `url()` and redirecting the client would bypass the authorization layer entirely and leak files to any unauthenticated URL holder. | (a) **Redirect to `url()`** — rejected: bypasses guards; fails spec AC "Employee can only download documents they have access to". (b) **Duplicate storage I/O inside M11** — rejected: fragments the storage abstraction, breaks parity with a future versioning module (M?), and forces M11 to know about local-vs-S3 plumbing. (c) **Ship a partial M11 without downloads** — rejected: spec's download endpoints are non-negotiable and several acceptance criteria depend on them. The chosen approach is strictly additive (one new interface method + two new implementations + one service wrapper), does not alter any existing call site, and is a direct consequence of M11's contract (Principle III carve-out). |

## Deviations from Spec Body

| Where in spec | Spec says | Plan implements | Reason |
|---|---|---|---|
| §API Endpoints → Query Parameters | `limit=15`, `limit` (default 15, max 100) | `per_page=15`, `per_page` (default 15, max 100) | Every other API module uses `per_page`. Recorded as a follow-up clarification Q/A in `spec.md` §Clarifications (2026-04-23). Principle IV (Architectural Conventions Are Normative). |
| §Files to Create (spec) | `src/document/...` | `src/document/...` | Codebase uses `src/<feature>/` not `src/<feature>/` (see `src/employee/`, `src/department/`, etc.). Principle IV. |
| §Files to Create (spec) | `*.spec.ts` at module root | `tests/*.service.spec.ts` under module | Matches existing `src/attendance/tests/` pattern used elsewhere. Principle IV. |
| §Validation Rules → Update Document | Spec notes "File cannot be replaced via update." | Plan enforces this in `update-document.schema.ts` (no `file` field) and returns 422 if `file` multipart part is present | Consistency with spec intent; surfaced in tasks. |

## Task-Ready Test Coverage (pre-view for /speckit-tasks)

This list lets `/speckit-tasks` generate concrete test tasks that satisfy Principle V.

**FolderService:**
- `create()` — happy path, invalid `parent_id`, name collision (409), name collision under different parent (should succeed), case-insensitive collision
- `findById()` — happy path with counts, 404 on missing/soft-deleted
- `list(parentId?)` — root listing when `parentId` omitted, children listing
- `update()` — rename, move, self-reference (422), descendant-reference (422), name collision at target parent (409)
- `delete()` — empty folder (success), folder with documents (409), folder with child folders (409), folder with soft-deleted docs (409 — rule includes soft-deleted per spec §Business Rules 2)

**DocumentService:**
- `create()` — happy path with upload; validates `assigned_to` employee; validates `folder_id`; rejects private-folder assignment for non-admin? (no — admin creates always succeed)
- `findById({ scope: 'admin' })` — happy path, includes soft-deleted on request
- `findById({ scope: 'employee', userId })` — returns doc when assigned, returns doc when shared (`assigned_to IS NULL` + not private), 404 when assigned to another, 404 when ancestor folder is private, 404 when soft-deleted
- `list({ scope: 'admin' })` — pagination math, search, filters, `include_deleted=true`, sort
- `list({ scope: 'employee', userId })` — scoping query includes assigned + shared, excludes other assignees, excludes private-folder descendants, excludes soft-deleted
- `softDelete()` — sets `deleted_at`, idempotent
- `restore()` — clears `deleted_at`, 404 on not-found, 404 if not soft-deleted (spec-silent — pick 404 to match generic "document does not exist in deleted state")
- `download({ scope, userId, documentId })` — admin always succeeds if doc exists; employee obeys visibility; updates `last_accessed_at` to `now()`; download succeeds even if `last_accessed_at` update fails (best-effort per spec §Business Rules 9)
- `buildEmployeeVisibilityFilter(userId)` — unit test of the private-folder-ancestry subquery (recursive CTE or iterative parent walk — decision in research.md)

## Next Command

Run `/speckit-tasks 011` to generate `tasks.md` from this plan. After tasks are generated, run `/speckit-analyze 011` — it MUST return zero CRITICAL findings before `/speckit-implement`.

## Notes

- **Skipped step (intentional):** Phase 1 step 3 (`.specify/scripts/bash/update-agent-context.sh claude`) is deliberately NOT executed. Per Constitution §Sync Impact Report (deferred TODO `SPECKIT_PLAN_HOOK`) and Principle I (CLAUDE.md Integrity), this script mutates `CLAUDE.md` and therefore violates feature-branch hygiene. Planning is complete without it; the agent reads `CLAUDE.md` at session start (already has full context).
- **Setup script did not run:** `.specify/scripts/bash/setup-plan.sh` rejected the branch name `feature/011-Document-API` and failed on `mkdir '//wsl.localhost'` (UNC path). All artifacts in this PR were created manually at the correct locations; the plan template was copied inline rather than via `cp`.
