# Tasks: M11 — Document API

**Input**: Design documents from `/specs/011-document-api/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Service-layer unit tests with mocked `PrismaService` are MANDATORY under Constitution Principle V. Controller-level e2e tests are out-of-scope (deferred to M32). Tests for branching logic are therefore included by default.

**Organization**: Tasks are grouped by user story. Each user story is independently testable at the service layer. MVP = US1.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on other in-flight tasks)
- **[Story]**: US1 / US2 / US3 for user-story phase tasks; Setup / Foundational / Polish carry no story label
- All file paths are relative to repo root unless prefixed with `apps/api/` etc.

## Path Conventions

Monorepo layout (from `plan.md` §Project Structure):
- Backend code: `apps/api/src/document/`
- Prisma schema/migrations: `apps/api/prisma/`
- Shared DTOs: `packages/dto/src/document/`
- Shared types: `packages/types/src/document.ts`

---

## User Stories (derived from spec.md)

- **US1 — Admin Document Management (P1, MVP)**: HR admin can upload, list, detail, update, soft-delete/restore, and download documents. Assignment to a specific employee (or shared via `assigned_to = NULL`) is included. Works with `folder_id = NULL` (unfoldered). Enables immediate value: admins distribute files without any folder organization.
- **US2 — Admin Folder Management (P2)**: HR admin can organize documents into hierarchical folders with case-insensitive name uniqueness, circular-reference prevention, empty-folder delete guard, and a per-folder `is_private` flag (flag stored; enforcement lives in US3).
- **US3 — Employee Document Access (P3)**: Authenticated employee can list, detail-view, and download documents they are assigned or that are shared (`assigned_to IS NULL` and `is_private = false`), transitively excluding any document whose ancestor folder has `is_private = true`. Soft-deleted documents are invisible.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the directory skeletons required by all later tasks. The monorepo is already initialized; no package installs needed.

- [X] T001 Create feature module directory `apps/api/src/document/` with subdirectories `serializers/`, `interfaces/`, and `tests/`
- [X] T002 [P] Create shared-DTO subdirectory `packages/dto/src/document/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, migrations, shared types/DTOs, storage-abstraction extension, and module skeleton. Every user story below depends on this phase completing.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Prisma Schema & Migration

- [X] T003 Add `Folder` and `Document` models to `apps/api/prisma/schema.prisma` under a new `// ── M11: Document API ──` section, following the drop-in block in `specs/011-document-api/data-model.md` §"Prisma Schema Fragment (drop-in)"
- [X] T004 Add inverse relations in `apps/api/prisma/schema.prisma` on existing models: `Admin.createdFolders`, `Admin.createdDocuments`, `Employee.assignedDocuments`, `File.documents`
- [X] T005 Generate migration with `pnpm --filter api prisma migrate dev --create-only --name create_folders_and_documents` (creates `apps/api/prisma/migrations/YYYYMMDDHHMMSS_create_folders_and_documents/migration.sql`)
- [X] T006 Append the partial unique index to the generated `migration.sql` at `apps/api/prisma/migrations/YYYYMMDDHHMMSS_create_folders_and_documents/migration.sql`: `CREATE UNIQUE INDEX folders_parent_name_unique ON folders (parent_id, lower(name)) NULLS NOT DISTINCT WHERE deleted_at IS NULL;`
- [X] T007 Apply migration with `pnpm --filter api prisma migrate dev` and verify the partial unique index exists via `psql "$DATABASE_URL" -c "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'folders';"`

### Shared Zod DTO Schemas (`packages/dto`)

- [X] T008 [P] Create `packages/dto/src/document/create-folder.schema.ts` exporting `CreateFolderSchema` and `CreateFolderDto` (fields: `name` required 1–255, `parent_id` optional UUID, `description` optional ≤2000, `color` optional hex `/^#[0-9A-Fa-f]{6}$/`, `is_private` optional boolean)
- [X] T009 [P] Create `packages/dto/src/document/update-folder.schema.ts` exporting `UpdateFolderSchema` and `UpdateFolderDto` (all fields optional; `parent_id` accepts UUID or explicit null)
- [X] T010 [P] Create `packages/dto/src/document/folder-query.schema.ts` exporting `FolderQuerySchema` and `FolderQueryDto` (field: `parent_id` optional UUID; omitted → roots)
- [X] T011 [P] Create `packages/dto/src/document/create-document.schema.ts` exporting `CreateDocumentSchema` and `CreateDocumentDto` (fields: `title` required 1–255, `description` optional ≤2000, `folder_id` optional UUID, `assigned_to` optional UUID, `is_private` optional boolean; `file` is multipart — NOT in the Zod schema)
- [X] T012 [P] Create `packages/dto/src/document/update-document.schema.ts` exporting `UpdateDocumentSchema` and `UpdateDocumentDto` (all metadata fields optional; `folder_id` and `assigned_to` accept UUID or null; intentionally no `file` field — service rejects 422 if a multipart `file` part is present)
- [X] T013 [P] Create `packages/dto/src/document/document-query.schema.ts` exporting `DocumentQuerySchema` and `DocumentQueryDto` (fields: `search`, `folder_id`, `assigned_to`, `file_type` ∈ enum of 11 allowed extensions, `include_deleted` default false, `sort_by` ∈ `[title, created_at, updated_at]` default `created_at`, `sort_order` ∈ `[asc, desc]` default `desc`, `page` default 1, `per_page` default 15 max 100 — matching existing `employee-query.schema.ts` pattern)
- [X] T014 Add re-export lines to `packages/dto/src/index.ts` for all 6 new schemas (append after the existing leave/holiday exports, under a new `// M11 — Document schemas` comment banner)
- [X] T015 Build `@hrm/dto` so downstream packages see the new types: `pnpm --filter @hrm/dto build`

### Shared TypeScript Types (`packages/types`)

- [X] T016 Create `packages/types/src/document.ts` exporting interfaces `FolderResource`, `FolderChildSummary`, `FolderSummary`, `CreatorSummary`, `AssigneeSummary`, `FileSummary`, `DocumentResource`, `DocumentEmployeeResource` matching the shapes in `contracts/admin-folders.yaml`, `contracts/admin-documents.yaml`, `contracts/employee-documents.yaml`
- [X] T017 Append `export * from './document';` to `packages/types/src/index.ts`
- [X] T018 Build `@hrm/types` so the API sees the new types: `pnpm --filter @hrm/types build`

### Storage Abstraction Extension (scoped cross-module edit — Principle III carve-out)

- [X] T019 Add `get(disk: string, path: string): Promise<Buffer>` to the `StorageDriver` interface in `apps/api/src/storage/drivers/storage-driver.interface.ts`
- [X] T020 [P] Implement `get()` in `apps/api/src/storage/drivers/local.driver.ts` using `fs.readFile(path.join(this.localRoot, filePath))`
- [X] T021 [P] Implement `get()` in `apps/api/src/storage/drivers/s3.driver.ts` using `GetObjectCommand` + stream-to-buffer helper
- [X] T022 Add `async get(fileId: string): Promise<{ file: File; buffer: Buffer }>` to `apps/api/src/storage/storage.service.ts` — fetch file record via `filesService.findById(fileId)` (throw `NotFoundException` if missing), then call `this.driver.get(file.disk, file.path)` and return `{ file, buffer }`

### Module Skeleton

- [X] T023 Create `apps/api/src/document/document.module.ts` as an empty `@Module` skeleton that imports `PrismaModule`, `StorageModule`, `EmployeeModule`, and `MulterModule.register({ storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 }, fileFilter: (req, file, cb) => cb(null, ALLOWED_MIMES.has(file.mimetype)) })` where `ALLOWED_MIMES` is the spec-defined whitelist (define the `Set` in a `constants.ts` file next to the module or inline)
- [X] T024 Register `DocumentModule` in `apps/api/src/app.module.ts` by adding it to the `imports` array alongside existing module registrations

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 — Admin Document Management (Priority: P1) 🎯 MVP

**Goal**: HR admin uploads, lists, details, updates, soft-deletes, restores, and downloads documents. Supports assignment to an employee (`assigned_to = UUID`) or sharing with all (`assigned_to = NULL`). Operates with `folder_id = NULL` for this story (folder organization arrives in US2).

**Independent Test**: Execute `quickstart.md` steps 4, 6, 6b, 6c, 7, 10 successfully. Verify via `pnpm --filter api test -- --testPathPattern="document.service"` that all US1 service-layer unit tests pass.

### Implementation for User Story 1

- [X] T025 [P] [US1] Create admin document serializer at `apps/api/src/document/serializers/document.serializer.ts` exporting `serializeDocument(doc, options?)` that maps Prisma `Document` (with eager-loaded `folder`, `file`, `assignee`, `creator`) to the `DocumentResource` shape from `packages/types/src/document.ts`
- [X] T026 [US1] Implement `DocumentService` in `apps/api/src/document/document.service.ts` with admin-scope methods: constructor(PrismaService, StorageService, EmployeeService), `create(dto, file, adminId)` with two-step upload+compensation per `research.md` §R2, `findById(id, { includeDeleted })`, `list(query, { scope: 'admin' })` with pagination math + search + filters (`folder_id`, `assigned_to`, `file_type`, `include_deleted`, sort), `update(id, dto)` with FK validation, `softDelete(id)`, `restore(id)` (404 if not currently soft-deleted), `downloadForAdmin(id)` returning `{ file, buffer }` plus a best-effort fire-and-forget `last_accessed_at` update per `research.md` §R6
- [X] T027 [US1] Implement admin `DocumentController` in `apps/api/src/document/document.controller.ts` with base path `/api/v1/admin/documents`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes per `contracts/admin-documents.yaml`: `GET /`, `POST /` (with `FileInterceptor('file')` and the `ZodValidationPipe(CreateDocumentSchema)`), `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/restore`, `GET /:id/download` (uses `@Res() res: Response`, sets `Content-Type` to `file.mimeType` and `Content-Disposition: attachment; filename*=UTF-8''<encodeURIComponent(file.originalName)>`, streams `buffer`)
- [X] T028 [US1] Register `DocumentController` under `controllers` and provide `DocumentService` under `providers`+`exports` in `apps/api/src/document/document.module.ts`
- [X] T029 [US1] Write `apps/api/src/document/tests/document.service.spec.ts` with admin-scope tests using a mocked `PrismaService`, `StorageService`, and `EmployeeService`: `create` happy path, `create` invalid `folder_id` → 404, `create` invalid `assigned_to` → 404, `create` compensates storage on DB failure, `list` pagination math + include_deleted branch, `list` search matches title OR description, `softDelete` sets `deleted_at`, `restore` clears `deleted_at`, `restore` 404 if already active, `downloadForAdmin` returns buffer + fires best-effort `last_accessed_at` update (covering the branch where the update itself throws and is swallowed), `downloadForAdmin` 404 if soft-deleted

**Checkpoint**: US1 is fully functional. Admin can CRUD documents at the root level with file upload, soft-delete/restore, and download. `quickstart.md` §4, §6, §6b, §6c, §7, §10 pass.

---

## Phase 4: User Story 2 — Admin Folder Management (Priority: P2)

**Goal**: HR admin organizes documents into a hierarchical folder tree with case-insensitive name uniqueness, circular-reference prevention, empty-folder delete guard (including soft-deleted documents per spec §Business Rule 2), and an `is_private` flag (stored; enforcement lives in US3). Documents can be placed into folders via `PATCH /documents/:id { folder_id }` which is already supported by `DocumentService.update()` from US1.

**Independent Test**: Execute `quickstart.md` steps 5, 5b, 8 successfully. Verify via `pnpm --filter api test -- --testPathPattern="folder.service"` that all US2 service-layer unit tests pass.

### Implementation for User Story 2

- [X] T030 [P] [US2] Create folder serializer at `apps/api/src/document/serializers/folder.serializer.ts` exporting `serializeFolder(folder, options?: { includeChildren?: boolean; childrenCount?: number; documentsCount?: number; children?: FolderChildSummary[] })` that maps Prisma `Folder` (with eager-loaded `creator`) to the `FolderResource` shape
- [X] T031 [US2] Implement `FolderService` in `apps/api/src/document/folder.service.ts`: constructor(PrismaService), `create(dto, adminId)` with pre-insert case-insensitive-uniqueness check + FK validation for `parent_id` (throw 409 on collision, 404 on missing parent, catch P2002 from the partial unique index as authoritative backstop), `findById(id)` returning folder + children-at-one-level + `children_count` + `documents_count` (soft-deleted documents NOT counted for display), `list(parentId?)` (roots when `parentId` omitted), `update(id, dto)` with self-ref check (→ 422), descendant check via parent-chain traversal (→ 422), uniqueness check at target parent (→ 409), and FK validation, `delete(id)` rejects with 409 if any child folders exist OR any documents exist **including soft-deleted** per spec §Business Rule 2
- [X] T032 [US2] Implement `FolderController` in `apps/api/src/document/folder.controller.ts` with base path `/api/v1/admin/folders`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes per `contracts/admin-folders.yaml`: `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` — all using `ZodValidationPipe` with the corresponding schema from `@hrm/dto`
- [X] T033 [US2] Add `FolderController` to `controllers` and `FolderService` to `providers`+`exports` in `apps/api/src/document/document.module.ts`
- [X] T034 [US2] Write `apps/api/src/document/tests/folder.service.spec.ts` with mocked `PrismaService`: `create` happy + duplicate name same parent (case-insensitive) → 409 + invalid parent → 404 + same name under different parent succeeds, `findById` returns counts correctly + 404 on missing, `list` returns roots when `parentId` omitted, `update` rename succeeds + self-reference → 422 + descendant reference → 422 + move to parent with colliding sibling name → 409, `delete` empty succeeds + with child folders → 409 + with active documents → 409 + **with only soft-deleted documents still → 409** (this is the tricky spec rule)

**Checkpoint**: US2 is fully functional. Admins can build nested folder trees and place documents into them. `quickstart.md` §5, §5b, §8 pass. US1 still works; documents created in US1 can now be moved into folders via the existing `PATCH /documents/:id` endpoint.

---

## Phase 5: User Story 3 — Employee Document Access (Priority: P3)

**Goal**: Authenticated employee lists, detail-views, and downloads documents scoped to visibility rules: assigned-to-me OR (shared AND `Document.is_private = false`), AND the document is not soft-deleted, AND no ancestor folder has `Folder.is_private = true`.

**Independent Test**: Execute `quickstart.md` §9 (all of 9a–9d) successfully — including the private-folder toggle test that's the clarification's flagship behavior. Verify via `pnpm --filter api test -- --testPathPattern="document.service"` that all US3 employee-scope service-layer unit tests pass.

### Implementation for User Story 3

- [X] T035 [P] [US3] Create employee document serializer at `apps/api/src/document/serializers/document-employee.serializer.ts` exporting `serializeDocumentForEmployee(doc)` that maps Prisma `Document` (with eager-loaded `folder`, `file`) to the `DocumentEmployeeResource` shape — hiding `assigned_to`, `is_private`, `created_by`, `metadata`, `last_accessed_at`, `deleted_at`, `updated_at`
- [X] T036 [US3] Extend `DocumentService` in `apps/api/src/document/document.service.ts` with employee-scope methods: `listForEmployee(userId, query)` using the recursive-CTE raw query from `research.md` §R5 (returns `{ data, meta }` identical to admin pagination shape but serialized via the employee serializer at the controller), `findByIdForEmployee(userId, id)` using an iterative parent walk (<5 hops typical), `downloadForEmployee(userId, id)` wrapping `findByIdForEmployee` + `StorageService.get()` + best-effort `last_accessed_at` update. All three return 404 when the document is inaccessible (regardless of reason — do not leak existence)
- [X] T037 [US3] Implement `DocumentEmployeeController` in `apps/api/src/document/document-employee.controller.ts` with base path `/api/v1/employee/documents`, `@UseGuards(EmployeeGuard)`, routes per `contracts/employee-documents.yaml`: `GET /`, `GET /:id`, `GET /:id/download` — all passing `@CurrentUser() user` (type `employee`) and `user.id` to service methods
- [X] T038 [US3] Add `DocumentEmployeeController` to `controllers` in `apps/api/src/document/document.module.ts` (no new service — reuses `DocumentService` from US1)
- [X] T039 [US3] Extend `apps/api/src/document/tests/document.service.spec.ts` with employee-scope tests: `findByIdForEmployee` returns doc when `assigned_to = userId`, returns doc when shared + non-private + no-private-ancestor-folder, 404 when `assigned_to` is another employee, 404 when soft-deleted, 404 when shared but `Document.is_private = true`, **404 when any ancestor folder (including transitive grandparent) has `Folder.is_private = true`** (this is the clarification's flagship behavior — test it at depth 1, 2, and 3 ancestors), `downloadForEmployee` 404 obeys the same rules + updates `last_accessed_at` best-effort on success, `listForEmployee` pagination and filter interactions with the visibility CTE

**Checkpoint**: All three user stories functional. `quickstart.md` §9 (all sub-steps including the private-folder toggle clarification) passes. Run the full `document.service.spec.ts` suite — every branching path covered.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Finalize quality gates, governance compliance, and feature status tracking. No code changes should originate here — only verification and documentation.

- [ ] T040 Run the full API test suite with `pnpm --filter api test` and fix any regression the new module introduced into unrelated tests
- [ ] T041 [P] Run `pnpm --filter api lint` and resolve any lint violations in the new `apps/api/src/document/` files
- [ ] T042 [P] Run `pnpm typecheck` at repo root to verify `@hrm/types` and `@hrm/dto` changes compile cleanly across all consumers
- [ ] T043 Execute `specs/011-document-api/quickstart.md` end-to-end manually against a local database; fix any discrepancy between the quickstart and actual behavior
- [X] T044 Verify Principle I compliance: run `git diff origin/main -- CLAUDE.md` and confirm the output is empty; if any line differs, run `git checkout origin/main -- CLAUDE.md` before opening the PR
- [X] T045 Update `docs/STATUS.md` to change M11's status from `not-started` to `complete`, recording the completion date and a one-line summary

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** — no dependencies; can start immediately.
- **Foundational (Phase 2)** — depends on Setup; **blocks all user stories**. Within Phase 2 there is a strict sub-order:
  1. Schema + migration (T003 → T004 → T005 → T006 → T007) — nothing else can compile against the new Prisma types until this is done.
  2. Shared DTOs (T008–T013 in parallel, then T014 → T015) — services import from `@hrm/dto`, which must be built.
  3. Shared types (T016 → T017 → T018) — serializers import `Resource` types from `@hrm/types`, which must be built.
  4. Storage extension (T019 → T020/T021 parallel → T022) — download endpoints depend on this.
  5. Module skeleton (T023 → T024) — module must register before any controller can be hit.
  Steps 2, 3, and 4 have no dependencies on each other and can run in parallel once step 1 is done.
- **User Stories (Phases 3–5)** — all depend on Foundational completion. US1, US2, and US3 have **independent file scopes within the module** and can be developed in parallel by different developers. However, within each story, service → controller → module-registration → tests is sequential because they touch the same files.
- **Polish (Phase 6)** — depends on all selected user stories being complete.

### User Story Dependencies

- **US1 (Admin Documents)** — depends only on Foundational.
- **US2 (Admin Folders)** — depends only on Foundational. Does **not** depend on US1 (folder code does not call document code directly; the empty-delete check uses `prisma.document.count` which works as long as the schema exists from Phase 2).
- **US3 (Employee Documents)** — depends on Foundational. The employee controller reuses `DocumentService` from US1, so the service class file must exist from US1 (T026) before US3 extends it (T036). Tree: US3 can start independently (serializer T035) but T036 must follow T026.

### Within Each User Story (per-story sequencing)

| Story | Sequential chain | Parallel |
|-------|------------------|----------|
| US1 | T026 → T027 → T028 → T029 | T025 [P] can run alongside T026 |
| US2 | T031 → T032 → T033 → T034 | T030 [P] can run alongside T031 |
| US3 | T036 → T037 → T038 → T039 | T035 [P] can run alongside T036; T036 depends on T026 from US1 |

### Parallel Opportunities

- Phase 2 DTO block: **T008, T009, T010, T011, T012, T013** — all different files, no interdependencies.
- Phase 2 storage drivers: **T020, T021** — different driver files.
- Phase 2: once schema is done (T007), the **DTO chain**, **types chain**, and **storage chain** can run in parallel.
- Cross-story (once Phase 2 is done): US1 serializer (T025), US2 serializer (T030), and US3 serializer (T035) can all be written in parallel. Services (T026, T031, T036) are in different files, so they can also run in parallel if multiple developers are available — though T036 depends on T026's file existing.
- Phase 6: **T041** and **T042** can run in parallel.

---

## Parallel Example: Phase 2 DTO Batch

Once the schema is in place (after T007):

```text
# Launch all 6 DTO schema tasks simultaneously:
Task T008: Create packages/dto/src/document/create-folder.schema.ts
Task T009: Create packages/dto/src/document/update-folder.schema.ts
Task T010: Create packages/dto/src/document/folder-query.schema.ts
Task T011: Create packages/dto/src/document/create-document.schema.ts
Task T012: Create packages/dto/src/document/update-document.schema.ts
Task T013: Create packages/dto/src/document/document-query.schema.ts

# Then serialize the barrel export and build:
Task T014: Update packages/dto/src/index.ts
Task T015: pnpm --filter @hrm/dto build
```

## Parallel Example: Cross-Story Serializers

Once Phase 2 is complete:

```text
# Different developers or parallel tool calls:
Task T025 [US1]: Create apps/api/src/document/serializers/document.serializer.ts
Task T030 [US2]: Create apps/api/src/document/serializers/folder.serializer.ts
Task T035 [US3]: Create apps/api/src/document/serializers/document-employee.serializer.ts
```

---

## Implementation Strategy

### MVP First (US1 Only)

1. Complete Phase 1: Setup (T001–T002).
2. Complete Phase 2: Foundational (T003–T024) — **CRITICAL, blocks everything**.
3. Complete Phase 3: US1 (T025–T029).
4. **STOP and VALIDATE**: Run `document.service.spec.ts`; exercise `quickstart.md` §4, §6, §6b, §6c, §7, §10.
5. This is a shippable MVP: HR admins can upload, list, update, soft-delete/restore, and download documents assigned to employees or shared with all — without folder organization.

### Incremental Delivery

1. Setup + Foundational → Foundation ready.
2. US1 (Admin Documents) → ship MVP.
3. US2 (Admin Folders) → ship folder organization (includes `is_private` flag storage, not yet enforced).
4. US3 (Employee Access) → ship employee portal read/download with private-folder enforcement — this is when the `is_private` clarification takes effect.
5. Polish → full sign-off per Principle I (CLAUDE.md unchanged) + status update.

### Parallel Team Strategy (3 developers)

After Foundational (Phase 2) completes:

- **Developer A**: US1 (T025–T029)
- **Developer B**: US2 (T030–T034)
- **Developer C**: US3 (T035 serializer immediately; wait for Developer A's T026 to land, then proceed with T036–T039 — coordinate on `document.service.ts` via small PRs or feature branches)

Polish (Phase 6) is a shared sprint at the end.

---

## Constitution Compliance Notes (per plan.md §Constitution Check)

- **Principle I — CLAUDE.md Integrity**: T044 explicitly verifies no changes.
- **Principle II — Spec-Driven**: Tasks reference spec.md acceptance criteria and the Clarifications session (private-folder semantics, last_accessed_at, file retention, attachment disposition, folder name uniqueness, per_page pagination). Any deviation discovered during implementation MUST be recorded as a follow-up clarification Q/A in `spec.md` §Clarifications, not silently implemented.
- **Principle III — Module Scope Discipline**: T019–T022 are the scoped cross-module edit (`StorageDriver.get()` + impls + `StorageService.get()`). Strictly additive. No other `apps/api/src/storage/` code is modified. No changes to `apps/api/src/employee/`, `apps/api/src/admin/`, etc.
- **Principle IV — Architectural Conventions**: Prisma mapping (camelCase TS / snake_case DB via `@map`), UUID PKs, `@@index`, `deleted_at`, Controller→Service→Prisma layering, `@hrm/dto` Zod schemas, guards, `ResponseInterceptor`, `HttpExceptionFilter` — all applied.
- **Principle V — Service-Layer Test Coverage**: T029, T034, and T039 cover every branching path listed in `plan.md` §Task-Ready Test Coverage. No controller-level or e2e tests are produced (M32 infrastructure absent).

---

## Notes

- `[P]` tasks = different files, no dependency on in-flight tasks.
- `[Story]` label maps each implementation task to one of US1/US2/US3 for traceability.
- The migration file timestamp in T005/T006 is determined by `prisma migrate dev --create-only` — update the referenced path with the actual generated directory name before running T007.
- T044 is a **governance gate**, not a code task. If you detect any `CLAUDE.md` diff before opening the PR, run `git checkout origin/main -- CLAUDE.md` — this is explicitly endorsed by the constitution's deferred TODO (`SPECKIT_PLAN_HOOK`).
- Commit suggestion: one commit per checkpoint (end of Phase 2, end of each user-story phase, end of Polish). Never skip hooks (`--no-verify`).
- If during US3 implementation the recursive-CTE query (T036) proves slower than ~50ms p95 at the target scale (10k docs / 2k folders), the fallback plan in `research.md` §R5 is to introduce a materialized path column in a follow-up migration — but this is NOT in scope for M11 and would require its own spec update.
