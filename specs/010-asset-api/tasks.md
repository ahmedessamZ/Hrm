# Tasks: M10 — Asset API

**Input**: Design documents from `specs/010-asset-api/` — [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests included**: Yes — **service-layer unit tests are MANDATORY** under Constitution Principle V for every branching path (status transitions, 4xx exceptions, validation, pagination math, auto-calc). Controller-level and HTTP e2e tests are **deferred to M32** (Testing & Security) per Principle V.

**Organization**: Three user stories, derived from the spec's Scope and API Endpoints sections:

- **US1 (P1, MVP)** — Admin asset lifecycle: CRUD + soft-delete
- **US2 (P1)** — Admin assign/return workflow
- **US3 (P2)** — Employee view own assigned assets

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps task to a user story (`[US1]`, `[US2]`, `[US3]`). Setup, Foundational, and Polish tasks have no story label.
- All paths are repo-root relative.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm monorepo prerequisites. Minimal — the monorepo (Turborepo + pnpm workspaces, NestJS, Prisma, shared packages) is already initialized by M01.

- [X] T001 Verify prerequisites: confirm `apps/api/src/employee/employee.module.ts` exports `EmployeeService`, confirm `apps/api/src/common/guards/{jwt-auth,admin,employee}.guard.ts` exist, confirm `apps/api/src/common/pipes/zod-validation.pipe.ts` exists, and confirm `packages/dto/src/employee/` follows the Zod pattern. (Read-only check; no code change.)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, migration, shared packages, and Nest module skeleton. Every user story depends on this.

**CRITICAL**: No user story work can begin until this phase is complete.

### Prisma schema & migration

- [X] T002 Add `AssetStatus` enum (`available`, `assigned`, `under_repair`, `retired`), `AssetCondition` enum (`excellent`, `good`, `fair`, `poor`), and the `Asset` model (all fields per [data-model.md](./data-model.md) including indexes on `status`, `category`, `assigned_to`, `is_active`) to `apps/api/prisma/schema.prisma`. Also add the backward-relation field `assignedAssets Asset[]` to the existing `Employee` model.
- [X] T003 Generate the migration: run `pnpm --filter api prisma migrate dev --name m10_assets --create-only`. Open the generated `apps/api/prisma/migrations/YYYYMMDD_m10_assets/migration.sql` and insert `CREATE SEQUENCE "asset_id_seq" START 1;` as a sibling statement next to the `CREATE TABLE "assets"` block (see [data-model.md](./data-model.md) Migration outline for exact SQL). *(Completed manually: migration SQL written directly to `apps/api/prisma/migrations/20260422160000_m10_assets/migration.sql`, since the Prisma CLI is not invocable from this worktree. Content matches what Prisma would have generated, plus the `CREATE SEQUENCE` statement.)*
- [ ] T004 **DEFERRED TO HUMAN** — Apply the migration (`pnpm --filter api prisma migrate dev`) and regenerate the Prisma client. Verify `AssetStatus`, `AssetCondition`, and `Asset` are exported from `@prisma/client`. *(Not executable from this worktree — no `node_modules` or `.env`. Migration SQL has been written to `apps/api/prisma/migrations/20260422160000_m10_assets/migration.sql` and will be picked up by the next `prisma migrate dev` in the main dev env.)*

### Shared packages (`@hrm/types`, `@hrm/dto`)

- [X] T005 [P] Create `packages/types/src/asset.ts` with string-literal types `AssetStatus` and `AssetCondition`, and interfaces `AssigneeSummary`, `AdminAssetResource`, `EmployeeAssetResource` — shapes taken verbatim from [contracts/admin-assets.yaml](./contracts/admin-assets.yaml) and [contracts/employee-assets.yaml](./contracts/employee-assets.yaml).
- [X] T006 [P] Update `packages/types/src/index.ts` to re-export `./asset`.
- [X] T007 [P] Create `packages/dto/src/asset/index.ts` as an empty barrel (placeholder — schemas are added by US1/US2 tasks: `export * from './create-asset.schema'` etc. Begin with `export {};`).
- [X] T008 [P] Update `packages/dto/src/index.ts` to re-export `./asset`.

### Nest module scaffolding

- [X] T009 Create `apps/api/src/asset/entities/asset.entity.ts` that re-exports the response-shape types from `@hrm/types` so Nest service/controller code has a local import path (per existing convention in other modules).
- [X] T010 Create `apps/api/src/asset/asset.service.ts` skeleton: `@Injectable()`, constructor injects `PrismaService` (from `../prisma/prisma.service`) and `EmployeeService` (from `../employee/employee.service`); declare — but do not yet implement — the public method signatures `list`, `findById`, `create`, `update`, `softDelete`, `assign`, `returnAsset` (avoid JS reserved `return`), `listForEmployee`; add a private `formatAssetId(n: number): string` helper stub.
- [X] T011 Create `apps/api/src/asset/asset.module.ts`: imports `[PrismaModule, EmployeeModule]`; providers `[AssetService]`; controllers array left empty for now (controllers are added in each story phase).
- [X] T012 Register `AssetModule` in `apps/api/src/app.module.ts`'s `imports` array.
- [X] T013 Create `apps/api/src/asset/tests/asset.service.spec.ts` Jest scaffolding *(path adjusted to `tests/` subdirectory to match the codebase convention used by `department/tests/`, `employee/tests/`, `storage/tests/`, `position/tests/` — original task path was flat `asset.service.spec.ts`)*. Uses plain `new AssetService(prisma as never, employeeService as never)` instantiation with `PrismaService` mock (`asset.*` delegate methods + `$transaction` callback-aware + `$queryRaw` as `jest.fn()`) and `EmployeeService` mock (`findById: jest.fn()`). The file already contains the full US1+US2+US3 test suite (see T027, T035, T039).

**Checkpoint**: Foundation ready. `pnpm --filter api test` passes (one placeholder test). User story phases can now begin.

---

## Phase 3: User Story 1 — Admin Asset Lifecycle: CRUD + Soft-Delete (Priority: P1) 🎯 MVP

**Goal**: Admin can create, list (with search/filter/sort/pagination), view, update, and soft-delete assets. Covers the full non-assignment lifecycle, including the Q3-ratified `retired → available` reversibility and the Q4-ratified warranty recalculation on PATCH.

**Independent Test**: Run `pnpm --filter api dev` and execute steps 1–5 and step 9 of [quickstart.md](./quickstart.md) end-to-end — all `Expected` outcomes match, without any assign/return call.

### DTO schemas (@hrm/dto)

- [X] T014 [P] [US1] Create `packages/dto/src/asset/create-asset.schema.ts`: export Zod `CreateAssetSchema` and inferred `CreateAssetDto` with rules per [spec.md](./spec.md) Validation Rules — `name` required ≤255, `description` optional ≤2000, `serial_number` required ≤255, `category` required ≤255, `brand`/`model`/`location` optional, `warranty_months` optional int ≥0, `condition` required enum, `purchase_date` optional date (must be ≤ today), `purchase_cost` optional number ≥0, `warranty_expires_at` optional date (must be > purchase_date if both provided), `status` optional enum restricted to `available | under_repair | retired` (NOT `assigned`).
- [X] T015 [P] [US1] Create `packages/dto/src/asset/update-asset.schema.ts`: export `UpdateAssetSchema` (all fields optional via `.partial()` on create schema minus `.status` constraint kept; `assigned_to` and `assigned_at` explicitly rejected via `.strict()` or unknown-key rejection) and inferred `UpdateAssetDto`.
- [X] T016 [P] [US1] Create `packages/dto/src/asset/query-asset.schema.ts`: export `QueryAssetSchema` and `QueryAssetDto` covering `search` (string), `category` (string), `status` (AssetStatus enum), `condition` (AssetCondition enum), `assigned_to` (UUID), `sort_by` (enum of allowed fields, default `created_at`), `sort_order` (`asc|desc`, default `desc`), `page` (int ≥1, default 1), `limit` (int 1–100, default 15). Coerce string query params to int/enum as needed.
- [X] T017 [US1] Update `packages/dto/src/asset/index.ts` to export `create-asset.schema`, `update-asset.schema`, `query-asset.schema` (append to the barrel; replaces the empty placeholder from T007).

### Nest DTO wrappers (thin re-exports)

- [X] T018 [P] [US1] Create `apps/api/src/asset/dto/create-asset.dto.ts` re-exporting `CreateAssetSchema` and `CreateAssetDto` from `@hrm/dto`.
- [X] T019 [P] [US1] Create `apps/api/src/asset/dto/update-asset.dto.ts` re-exporting `UpdateAssetSchema` and `UpdateAssetDto`.
- [X] T020 [P] [US1] Create `apps/api/src/asset/dto/query-asset.dto.ts` re-exporting `QueryAssetSchema` and `QueryAssetDto`.

### Service methods (all in `apps/api/src/asset/asset.service.ts` — sequential, same file)

- [X] T021 [US1] Implement `AssetService.create(dto)` in `apps/api/src/asset/asset.service.ts`: wrap in `prisma.$transaction`; call `tx.$queryRaw<{ nextval: number }[]>\`SELECT nextval('asset_id_seq') AS nextval\`` and format via `formatAssetId(n)` → `AST${String(n).padStart(6, '0')}`; if `purchase_date` AND `warranty_months` present, auto-calculate `warranty_expires_at = addMonths(purchase_date, warranty_months)`; INSERT via `tx.asset.create`; catch Prisma unique-constraint error on `serial_number` and rethrow `ConflictException('Duplicate serial_number')`. Reject `dto.status === 'assigned'` with `BadRequestException` (belt-and-suspenders — Zod already rejects it).
- [X] T022 [US1] Implement `AssetService.list(query)` in `apps/api/src/asset/asset.service.ts`: build `where` clause from query params (search → OR across name/serial_number/description with `contains`+`mode:'insensitive'`; exact match for category/status/condition/assigned_to; **always add `is_active: true`**); order by `{ [sort_by]: sort_order }`; paginate with `skip = (page-1)*limit`, `take = limit`; use `prisma.$transaction([findMany, count])` to fetch items and total in one roundtrip; return `{ items, meta: { page, limit, total, totalPages: Math.ceil(total/limit) } }`; include `assignee` relation for admin resource.
- [X] T023 [US1] Implement `AssetService.findById(id)` in `apps/api/src/asset/asset.service.ts`: `prisma.asset.findFirst({ where: { id, is_active: true }, include: { assignee: { select: { id, name, employee_id } } } })`; throw `NotFoundException('Asset not found')` if null; return the row.
- [X] T024 [US1] Implement `AssetService.update(id, dto)` in `apps/api/src/asset/asset.service.ts`: first fetch existing row via `findById` logic (reuse or duplicate the `is_active: true` guard — missing/inactive → 404); if `dto.serial_number` provided and differs, check uniqueness via `prisma.asset.findFirst({ where: { serial_number, id: { not: id } } })` → 409 if found; **warranty recalc**: if `dto.purchase_date !== undefined` OR `dto.warranty_months !== undefined`, compute merged values and auto-derive `warranty_expires_at`; if `dto.warranty_expires_at` is present in the body, that explicit value wins (overrides the auto-calc); **status-transition guard**: if `dto.status` present and differs from current, consult a local `VALID_TRANSITIONS` table (see [research.md](./research.md) §5) — throw `ConflictException` on disallowed transitions (e.g., `retired → under_repair`, `retired → assigned`, `assigned → *`, `under_repair → assigned`); reject `dto.status === 'assigned'` with `BadRequestException`; reject explicit `assigned_to`/`assigned_at` in dto with `BadRequestException`; persist via `prisma.asset.update`.
- [X] T025 [US1] Implement `AssetService.softDelete(id)` in `apps/api/src/asset/asset.service.ts`: fetch via `findById`-style with `is_active: true` filter → 404 if missing/already inactive; if `status` is `assigned` or `under_repair` → 409; else `prisma.asset.update({ where: { id }, data: { is_active: false } })`; return void.

### Admin controller

- [X] T026 [US1] Create `apps/api/src/asset/asset.controller.ts`: `@Controller('admin/assets')`, `@UseGuards(AdminGuard)` at class level. Implement routes — GET `/` (list; `@Query(new ZodValidationPipe(QueryAssetSchema)) query`); POST `/` (create; `@Body(new ZodValidationPipe(CreateAssetSchema)) dto`); GET `/:id`; PATCH `/:id` (`@Body(new ZodValidationPipe(UpdateAssetSchema)) dto`); DELETE `/:id` (`@HttpCode(204)`). Each route delegates one-liner to the service method. Return plain data; the global `ResponseInterceptor` wraps `{ status, message, data, meta? }`. Register the controller by adding it to `apps/api/src/asset/asset.module.ts` `controllers: [AssetController]`.

### Service tests (`apps/api/src/asset/asset.service.spec.ts` — one consolidated task, same file)

- [X] T027 [US1] Add service unit tests for US1 to `apps/api/src/asset/asset.service.spec.ts`:
  - **create**: success returns formatted `AST000001`; `prisma.$queryRaw` mocked to return `[{ nextval: 42 }]` yields `AST000042`; unique-constraint Prisma error (`P2002` on `serial_number`) → 409; warranty auto-calc when `purchase_date + warranty_months` provided; `status='assigned'` rejected (422).
  - **list**: correct `where` shape for each filter combo (search alone, category+status, assigned_to); default `is_active: true` present in every query; pagination math (`totalPages = ceil(total/limit)`); default `sort_by = 'created_at'` + `sort_order = 'desc'`; custom sort (`sort_by=name, sort_order=asc`) → mock confirms `orderBy: { name: 'asc' }`; invalid `sort_by` value rejected at the Zod layer before reaching the service.
  - **findById**: returns row with assignee include on success; 404 for missing id; 404 for `is_active: false` row.
  - **update**: warranty recalculates when `purchase_date` changes; warranty recalculates when `warranty_months` changes; explicit `warranty_expires_at` in body wins over the auto-derived value; `retired → available` allowed; `retired → under_repair` → 409; `retired → assigned` → 409; `assigned → retired` → 409 (must return first); `status='assigned'` in PATCH body → 422; duplicate `serial_number` excluding self → 409; explicit `assigned_to` or `assigned_at` in body → 422.
  - **softDelete**: success sets `is_active = false`; 409 when `status='assigned'`; 409 when `status='under_repair'`; 404 when asset is already `is_active = false`; 404 when unknown id.

**Checkpoint (US1)**: Admin can fully manage the static lifecycle of assets. MVP demonstrable — stop here if shipping just the MVP scope.

---

## Phase 4: User Story 2 — Admin Assign & Return (Priority: P1)

**Goal**: Admin assigns an asset to an employee and later returns it, with concurrency-safe semantics (two concurrent assigns resolve deterministically; second returns 409).

**Independent Test**: Run quickstart.md steps 6 and 7 — `POST /admin/assets/:id/assign` succeeds, status becomes `assigned`, `assigned_to.id` matches input; running it again returns 409; `POST /admin/assets/:id/return` restores `status='available'` and clears `assigned_to`/`assigned_at`. Assigning with a random `employee_id` returns 404.

### DTO schema

- [X] T028 [P] [US2] Create `packages/dto/src/asset/assign-asset.schema.ts`: export `AssignAssetSchema = z.object({ employee_id: z.string().uuid() })` and inferred `AssignAssetDto`.
- [X] T029 [US2] Update `packages/dto/src/asset/index.ts` to also export `assign-asset.schema`.
- [X] T030 [P] [US2] Create `apps/api/src/asset/dto/assign-asset.dto.ts` re-exporting `AssignAssetSchema` and `AssignAssetDto` from `@hrm/dto`.

### Service (concurrency-safe)

- [X] T031 [US2] Add private helper `withAssetLock<T>(id: string, cb: (tx, asset) => Promise<T>): Promise<T>` to `apps/api/src/asset/asset.service.ts`: wrap body in `prisma.$transaction`; inside, run `tx.$queryRaw<Asset[]>\`SELECT * FROM "assets" WHERE "id" = ${id}::uuid AND "is_active" = TRUE FOR UPDATE\``; if result empty → throw `NotFoundException`; else invoke `cb(tx, asset)` and return its result. (See [research.md](./research.md) §1 for the intended shape.)
- [X] T032 [US2] Implement `AssetService.assign(id, { employee_id })` in `apps/api/src/asset/asset.service.ts`: first validate the target employee via `EmployeeService.findById(employee_id)` — throw `NotFoundException('Employee not found')` if not present (outside the lock is fine — the employee row isn't the contested resource); then call `this.withAssetLock(id, async (tx, asset) => { if (asset.status !== 'available') throw new ConflictException(\`Asset is ${asset.status}\`); return tx.asset.update({ where: { id }, data: { status: 'assigned', assigned_to: employee_id, assigned_at: new Date() }, include: { assignee: { select: { id: true, name: true, employee_id: true } } } }); })`.
- [X] T033 [US2] Implement `AssetService.returnAsset(id)` in `apps/api/src/asset/asset.service.ts`: `this.withAssetLock(id, async (tx, asset) => { if (asset.status !== 'assigned') throw new ConflictException(\`Asset is ${asset.status}\`); return tx.asset.update({ where: { id }, data: { status: 'available', assigned_to: null, assigned_at: null } }); })`.

### Admin controller

- [X] T034 [US2] Add two routes to `apps/api/src/asset/asset.controller.ts`: `POST /:id/assign` (with `@Body(new ZodValidationPipe(AssignAssetSchema)) dto`, delegating to `service.assign(id, dto)`) and `POST /:id/return` (no body, delegating to `service.returnAsset(id)`). Both return the updated asset for use by the `ResponseInterceptor`.

### Service tests (same file)

- [X] T035 [US2] Add service unit tests for US2 to `apps/api/src/asset/asset.service.spec.ts`:
  - **assign success**: mocks `$transaction` to invoke callback with a mocked `tx`; `$queryRaw` returns `[{ status: 'available', ... }]`; `EmployeeService.findById` resolves; `tx.asset.update` called with `{ status: 'assigned', assigned_to, assigned_at: <Date> }`.
  - **assign 409 when already assigned**: `$queryRaw` returns `[{ status: 'assigned', ... }]` → expect `ConflictException`.
  - **assign 409 when under_repair / retired**: same pattern for each.
  - **assign 404 when employee unknown**: `EmployeeService.findById` throws `NotFoundException` → propagates; confirm `$transaction` NOT called (employee check happens before lock).
  - **assign 404 when asset missing or soft-deleted**: `$queryRaw` returns `[]` → `NotFoundException`.
  - **return success**: `$queryRaw` returns `[{ status: 'assigned', assigned_to: '...', ... }]` → `tx.asset.update` called with `{ status: 'available', assigned_to: null, assigned_at: null }`.
  - **return 409 when not assigned**: `$queryRaw` returns `[{ status: 'available', ... }]` → `ConflictException`.
  - **return 404 when asset missing or soft-deleted**: `$queryRaw` returns `[]` → `NotFoundException`.
  - **withAssetLock helper**: confirm raw SQL string contains `FOR UPDATE` and `is_active = TRUE` (string match against the mock's call args).

**Checkpoint (US2)**: Assets can flow through the full assign → return cycle; concurrent-assign race is provably closed.

---

## Phase 5: User Story 3 — Employee View Own Assigned Assets (Priority: P2)

**Goal**: An authenticated employee can list their own currently-assigned assets (slim resource; no `purchase_cost`, no `status`, no `is_active`, no `assigned_to`).

**Independent Test**: Quickstart step 8 — after assigning an asset to employee E in US2, E logs in and GET `/employee/assets` returns exactly that asset in the slim shape. Admin hitting the employee endpoint gets 403. Asset soft-deleted (US1) does not appear even if `assigned_to` was set.

### Service

- [X] T036 [US3] Implement `AssetService.listForEmployee(userId, { page, limit })` in `apps/api/src/asset/asset.service.ts`: `prisma.$transaction` with `findMany` (`where: { assigned_to: userId, is_active: true }`, `select: { id, name, description, serial_number, category, condition, assigned_at }`, pagination) and `count` (same `where`); return `{ items, meta: { page, limit, total, totalPages } }`.

### Employee controller

- [X] T037 [US3] Create `apps/api/src/asset/asset-employee.controller.ts`: `@Controller('employee/assets')`, `@UseGuards(EmployeeGuard)`. Single route: `@Get()` accepting `@Query(new ZodValidationPipe(z.object({ page, limit }).partial())) query` and `@CurrentUser() user: AuthUser`; delegate to `service.listForEmployee(user.id, { page: query.page ?? 1, limit: query.limit ?? 15 })`. Import `EmployeeGuard` from `../common/guards/employee.guard`.
- [X] T038 [US3] Register `AssetEmployeeController` in `apps/api/src/asset/asset.module.ts` `controllers: [AssetController, AssetEmployeeController]`.

### Service tests (same file)

- [X] T039 [US3] Add service unit tests for US3 to `apps/api/src/asset/asset.service.spec.ts`:
  - **listForEmployee success**: `where` includes `assigned_to: userId` AND `is_active: true`; `select` omits `purchase_cost`, `status`, `is_active`, `assigned_to`; pagination meta computed correctly.
  - **listForEmployee excludes other users**: confirm query never returns rows for a different `assigned_to`; mocked `findMany` call args inspected.
  - **listForEmployee excludes soft-deleted**: asset with `is_active: false` does not appear (enforced at the `where` level).
  - **empty list**: returns `items: []` and `meta: { page, limit, total: 0, totalPages: 0 }`.

**Checkpoint (US3)**: All three user stories are independently functional. M10 is feature-complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T040 [P] **DEFERRED TO HUMAN** — Rebuild shared-package artifacts so `.d.ts` is current for consumers: `pnpm --filter @hrm/types build` and `pnpm --filter @hrm/dto build`. *(No `node_modules` in this worktree.)*
- [ ] T041 **DEFERRED TO HUMAN** — Run `pnpm --filter api lint` and resolve any reported issues in new files.
- [ ] T042 **DEFERRED TO HUMAN** — Run `pnpm --filter api test` and confirm all newly added asset specs pass. Target: 100% of service branches covered (Principle V). Tests exist at `apps/api/src/asset/tests/asset.service.spec.ts` (note: path uses the codebase's `tests/` subdirectory convention, not the flat `asset.service.spec.ts` path originally listed in tasks).
- [ ] T043 **DEFERRED TO HUMAN** — Execute [quickstart.md](./quickstart.md) steps 1–10 against a local dev instance (`pnpm dev`, seeded admin + employee). Every `Expected` outcome must match. Record any discrepancy as a follow-up clarification in [spec.md](./spec.md)'s Clarifications section (per Principle II) rather than silently patching the implementation.
- [ ] T044 **DEFERRED TO HUMAN** — Update [docs/STATUS.md](../../docs/STATUS.md): mark M10 row as `complete` with today's date (only after T042/T043 pass). Also correct the stale M04 row from `not-started` to `complete` with the actual completion date inferred from its migration (`20260415150231_m04_employee_and_storage` → 2026-04-15). This is a documentation-only amendment; flag it explicitly in the PR description.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → instant (read-only verification).
- **Foundational (Phase 2)** depends on Setup. BLOCKS all user stories.
  - Within Phase 2, T002 → T003 → T004 is strictly sequential (schema → migration → generate).
  - T005–T008 (shared packages) can run in parallel with T002–T004 (they don't depend on Prisma types).
  - T009–T013 (Nest module) depend on T004 (Prisma client with Asset types).
- **US1 (Phase 3)** depends on Foundational.
- **US2 (Phase 4)** depends on Foundational. Can run in parallel with US1 if a separate developer owns it — they'll touch different service methods and add different controller routes, but they share `asset.service.ts`, `asset.controller.ts`, and `asset.service.spec.ts`. **In practice, US1 first is simpler.**
- **US3 (Phase 5)** depends on Foundational. Fully parallel with US1/US2 — lives entirely in its own controller file (`asset-employee.controller.ts`). It does add a method to the shared `asset.service.ts`, so care on merges.
- **Polish (Phase 6)** depends on all user stories being complete.

### User Story Dependencies (logical, not implementation)

- US1 (CRUD) is the foundation — without create, no asset exists.
- US2 (assign/return) assumes at least one asset exists (US1 create) and at least one employee exists (M04).
- US3 (employee view) assumes at least one asset is assigned (US2 assign).

Each story is independently testable via the quickstart scenario with appropriate preconditions seeded.

### Within Each User Story

- DTO schemas → service methods → controller routes → service tests.
- Multiple service methods in the same `asset.service.ts` are sequential (same file).
- Controller additions are sequential with each other within the same controller file.

### Parallel Opportunities

- **Phase 2**: T005, T006, T007, T008 all [P] (four different files in shared packages).
- **Phase 3 DTOs**: T014, T015, T016 all [P] (three Zod schema files); T018, T019, T020 all [P] (three Nest DTO wrappers).
- **Phase 4 DTO**: T028 [P] with T030 [P] (different files).
- **Phase 6**: T040 [P] with T041 (different commands, independent).

---

## Parallel Example: Phase 2 Foundational

```bash
# Sequential group A — Prisma (strictly ordered):
Task: "T002 Add AssetStatus, AssetCondition enums and Asset model to apps/api/prisma/schema.prisma"
# wait for completion
Task: "T003 Generate migration and add CREATE SEQUENCE statement"
# wait for completion
Task: "T004 Apply migration and regenerate Prisma client"

# Parallel group B — shared packages (all four together):
Task: "T005 Create packages/types/src/asset.ts"
Task: "T006 Update packages/types/src/index.ts"
Task: "T007 Create packages/dto/src/asset/index.ts"
Task: "T008 Update packages/dto/src/index.ts"

# Sequential group C — Nest module (after group A completes):
Task: "T009 Create entities/asset.entity.ts"
Task: "T010 Create asset.service.ts skeleton"
Task: "T011 Create asset.module.ts"
Task: "T012 Register AssetModule in app.module.ts"
Task: "T013 Create asset.service.spec.ts with mocks + placeholder"
```

## Parallel Example: Phase 3 DTOs

```bash
# Zod schemas — all parallel (different files):
Task: "T014 [US1] Create packages/dto/src/asset/create-asset.schema.ts"
Task: "T015 [US1] Create packages/dto/src/asset/update-asset.schema.ts"
Task: "T016 [US1] Create packages/dto/src/asset/query-asset.schema.ts"
# After those complete:
Task: "T017 [US1] Update packages/dto/src/asset/index.ts to re-export them"

# Nest DTO wrappers — all parallel:
Task: "T018 [US1] Create apps/api/src/asset/dto/create-asset.dto.ts"
Task: "T019 [US1] Create apps/api/src/asset/dto/update-asset.dto.ts"
Task: "T020 [US1] Create apps/api/src/asset/dto/query-asset.dto.ts"
```

---

## Implementation Strategy

### MVP first (US1 only)

1. Phase 1: Setup (T001) — trivial verification.
2. Phase 2: Foundational (T002–T013) — CRITICAL, blocks everything.
3. Phase 3: US1 (T014–T027) — admin CRUD + soft-delete.
4. **STOP and VALIDATE**: run quickstart steps 1–5 and 9. If all pass, MVP ships.

This gives a usable admin-side asset inventory without assign/return — enough for bulk data entry and triage ahead of the assign feature landing.

### Incremental delivery

1. MVP (above) → ship admin-only read/write CRUD.
2. Add US2 (T028–T035) → ship assign/return.
3. Add US3 (T036–T039) → ship employee portal view.
4. Run Polish (T040–T044) once at the end or after each story as appropriate.

### Parallel team strategy

With two developers:

- **Dev A**: owns Phase 2, then US1 (Phase 3).
- **Dev B**: once Phase 2 is complete, starts US3 (Phase 5) in parallel — US3 has minimal overlap with US1 (only one shared method on `asset.service.ts` and one shared test-spec file).
- After US1 ships, either dev picks up US2 (Phase 4).

With three developers: split US1/US2/US3 after Foundational, coordinate merges on `asset.service.ts` / `asset.service.spec.ts`.

---

## Notes

- `[P]` tasks = different files, no dependency on an in-flight sibling.
- `[Story]` label maps a task to a user story for traceability and for the `pnpm --filter api test -- -t "<storyId>"` grep pattern at review time (tests should include the story tag in their `describe` label).
- Tests are MANDATORY at the service layer (Principle V). Controller-level and HTTP e2e tests are M32's responsibility.
- Every task file path appears in [plan.md](./plan.md)'s File Inventory — no scope drift.
- Constitution deviation (`is_active` vs `deleted_at` soft-delete) is recorded in plan.md's Complexity Tracking table; no new clarifications are introduced by this tasks file.
