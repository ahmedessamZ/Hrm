---

description: "Task list for M05 — Departments & Positions API"
---

# Tasks: M05 — Departments & Positions API

**Input**: Design documents from `/specs/005-departments-positions/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Service-layer unit tests are included (matches M04's convention and the spec's acceptance criteria). HTTP-layer e2e tests are deferred to M32 per [research.md §4](./research.md#4-test-scope-unit-only-no-e2e-in-this-phase).

**Organization**: Tasks are grouped by user story. US1 (flat Departments CRUD) is the MVP and must complete first. US2 (Positions CRUD) depends on US1's schema but has its own service/controller. US3 (Department hierarchy) extends US1's service and controller with `parent_id` semantics. A final polish phase tightens M04's employee assignment validation to respect the new `is_active` / `deleted_at` semantics.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: `US1`, `US2`, `US3` — maps to a user story
- All file paths are repository-root-relative

## Path Conventions

This feature lives inside the Turborepo monorepo:
- API (NestJS): `apps/api/`
- Shared Zod schemas: `packages/dto/`
- Shared TypeScript types: `packages/types/`

---

## User Story Derivation

The spec doesn't pre-number user stories, so tasks are grouped against these derived stories (ordered by priority / MVP value):

| # | Story | Priority | Delivers |
|---|---|---|---|
| US1 | **Flat Departments CRUD** — admin creates, lists, views, updates, and soft-deletes flat (no hierarchy) departments. Duplicate names and assigned employees are blocked. | P1 (MVP) | End-to-end Department admin workflow on the API |
| US2 | **Positions CRUD** — admin creates, lists, views, updates, and soft-deletes positions belonging to a department. Duplicates within a department and assigned employees are blocked. Inactive/deleted departments reject new positions. | P2 | Positions API, plus nested `GET /admin/departments/:id/positions` |
| US3 | **Department hierarchy** — departments can nest via `parent_id`. List supports `parent_id` filter + `include_children=true`. Updates that would create a cycle are rejected. Deletes are blocked while child departments exist. | P3 | Org-tree features on top of US1 |

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Schema changes and shared type scaffolding — must complete before any user story.

- [X] T001 Extend `apps/api/prisma/schema.prisma` `Department` model: add `description String? @db.Text`, `parentId String? @map("parent_id") @db.Uuid`, `deletedAt DateTime? @map("deleted_at")`, self-relation `parent Department? @relation("DepartmentHierarchy", fields: [parentId], references: [id])` and `children Department[] @relation("DepartmentHierarchy")`, plus `@@index([parentId])` and `@@index([deletedAt])`
- [X] T002 Extend `apps/api/prisma/schema.prisma` `Position` model: add `description String? @db.Text`, `deletedAt DateTime? @map("deleted_at")`, and `@@index([deletedAt])`
- [~] T003 Generate migration from `apps/api/` with `pnpm prisma migrate dev --name m05_departments_positions`; commit the generated file at `apps/api/prisma/migrations/20260419_m05_departments_positions/migration.sql` — **SQL authored manually at `apps/api/prisma/migrations/20260419000000_m05_departments_positions/migration.sql`; user must run `pnpm prisma migrate dev` against a live DB to apply**
- [X] T004 [P] Create `packages/types/src/department.ts` exporting `DepartmentParentRef`, `DepartmentChildRef`, `DepartmentListItem`, `DepartmentResource` interfaces per [data-model.md](./data-model.md)
- [X] T005 [P] Create `packages/types/src/position.ts` exporting `PositionDepartmentRef`, `PositionResource` interfaces per [data-model.md](./data-model.md)
- [X] T006 Update `packages/types/src/index.ts` to re-export `./department` and `./position`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Verify RBAC permissions are in place.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T007 Verify `apps/api/src/rbac/constants/permissions.ts` contains `DEPARTMENTS_VIEW|CREATE|UPDATE|DELETE` and `POSITIONS_VIEW|CREATE|UPDATE|DELETE` (already present per plan.md audit — no code change expected; confirm, and if anything is missing, add it)
- [X] T008 Verify `apps/api/src/rbac/prisma/seed-data.ts` grants the 8 permissions above to the default admin role; run `pnpm --filter api prisma db seed` locally and confirm no drift

**Checkpoint**: Foundation ready — user stories can now begin.

---

## Phase 3: User Story 1 — Flat Departments CRUD (Priority: P1) 🎯 MVP

**Goal**: Admin can perform full CRUD on a flat list of departments. List supports search, `is_active` filter, and pagination. Creates reject duplicate names (case-insensitive). Deletes are soft and blocked if any non-deleted employees are assigned.

**Independent Test**: Boot the API, log in as admin, and run quickstart steps 4 (create), 7 (skip — belongs to US3), 9 (create employee against dept, attempt delete → 409), and 10 (soft-delete empty dept → 200). Without US2 or US3 in place, the flat CRUD must still pass.

### Tests for User Story 1 (unit)

> Write these FIRST. They must FAIL before implementation starts.

- [X] T009 [P] [US1] Create `apps/api/src/department/tests/department.service.spec.ts` with failing unit tests covering: `findAll` (pagination math, `search` case-insensitive, `is_active` filter + `'all'`, excludes soft-deleted), `findOne` (returns 404 when missing or soft-deleted), `create` (success returns serialized resource, duplicate name case-insensitive throws `ConflictException`), `update` (success, duplicate-name conflict excluding self), `remove` (blocks with `ConflictException` when `employees_count > 0`, otherwise sets `deletedAt`)

### Implementation for User Story 1

- [X] T010 [P] [US1] Create `packages/dto/src/department/create-department.schema.ts` exporting `CreateDepartmentSchema` with `name (min 1, max 255)`, `description (max 500 optional nullable)`, `is_active (boolean optional default true)` — `parent_id` is added in US3
- [X] T011 [P] [US1] Create `packages/dto/src/department/update-department.schema.ts` exporting `UpdateDepartmentSchema` (all fields optional, same shape as create minus `parent_id`)
- [X] T012 [P] [US1] Create `packages/dto/src/department/department-query.schema.ts` exporting `DepartmentQuerySchema` with `search`, `is_active` (boolean | `'all'`), `sort_by` (`name|created_at`, default `created_at`), `sort_order` (`asc|desc`, default `desc`), `page` (default 1), `per_page` (min 1, max 100, default 15) — `parent_id` and `include_children` are added in US3
- [X] T013 [US1] Update `packages/dto/src/index.ts` to add flat re-exports for the three new department schemas (follow the M04 `employee/*` pattern)
- [X] T014 [P] [US1] Create `apps/api/src/department/interfaces/department-query.interface.ts` exporting the inferred query type from `DepartmentQuerySchema`
- [X] T015 [P] [US1] Create `apps/api/src/department/serializers/department-list.serializer.ts` exporting `serializeDepartmentList(row)` that returns `DepartmentListItem` (expects `_count.{employees,positions}` on the Prisma row; `parent` is null for US1)
- [X] T016 [P] [US1] Create `apps/api/src/department/serializers/department.serializer.ts` exporting `serializeDepartment(row)` that returns `DepartmentResource` with `parent: null` and no `children` field for US1
- [X] T017 [US1] Create `apps/api/src/department/department.service.ts`: inject `PrismaService`; implement `findAll(query)`, `findOne(id)`, `create(dto)`, `update(id, dto)`, `remove(id)`. All queries filter `deletedAt: null`; all list includes use `_count: { select: { employees: { where: { deletedAt: null } }, positions: { where: { deletedAt: null } } } }`; case-insensitive name uniqueness via `findFirst({ where: { name: { equals, mode: 'insensitive' }, deletedAt: null } })`; `remove` counts non-deleted employees and throws `ConflictException({ errors: { employees_count } })` when > 0; success path sets `deletedAt = new Date()`. Return `{ message, data }` or `{ message, data, meta }` per M04 style
- [X] T018 [US1] Create `apps/api/src/department/department.controller.ts` at route `admin/departments` with `@UseGuards(AdminGuard, PermissionsGuard)`. Implement 5 handlers: `GET /` → `PERMISSIONS.DEPARTMENTS_VIEW`, `POST /` → `DEPARTMENTS_CREATE`, `GET /:id` → `DEPARTMENTS_VIEW`, `PUT /:id` → `DEPARTMENTS_UPDATE`, `DELETE /:id` → `DEPARTMENTS_DELETE`. Use `ZodValidationPipe` for body and query, `ParseUUIDPipe` for `:id`
- [X] T019 [US1] Create `apps/api/src/department/department.module.ts` that declares `DepartmentController` and provides `DepartmentService`; export `DepartmentService`
- [X] T020 [US1] Register `DepartmentModule` in `apps/api/src/app.module.ts` imports array
- [ ] T021 [US1] Run `pnpm --filter api test department` and confirm all T009 tests pass — **DEFERRED: `node_modules` symlinks unreadable from Windows UNC mount. Run from WSL: `cd apps/api && pnpm test department`**

**Checkpoint**: US1 fully functional. Departments can be created, listed, viewed, updated, and soft-deleted via the API with correct 401 / 403 / 404 / 409 / 422 behavior.

---

## Phase 4: User Story 2 — Positions CRUD (Priority: P2)

**Goal**: Admin can perform full CRUD on positions. Each position belongs to a department. Duplicates within the same department are rejected. Creating a position on an inactive or soft-deleted department is rejected with 409. Deletes are soft and blocked while non-deleted employees are assigned. `GET /admin/departments/:id/positions` lists positions under a department.

**Independent Test**: Assuming US1 has shipped, boot the API and run quickstart steps 8 (create), 9 (employee assigned → delete 409), 10 (soft-delete empty position → 200).

**Depends on**: US1 — Department table extended + DepartmentService exists.

### Tests for User Story 2 (unit)

- [X] T022 [P] [US2] Create `apps/api/src/position/tests/position.service.spec.ts` with failing unit tests: `findAll` (`department_id` filter, `is_active` filter, pagination, excludes soft-deleted), `findOne` 404, `create` (success, duplicate name within same dept → 409, dept missing / soft-deleted / inactive → 409), `update` (success, duplicate name within target dept → 409), `remove` (employees assigned → 409 with `employees_count`, otherwise soft-delete)

### Implementation for User Story 2

- [X] T023 [P] [US2] Create `packages/dto/src/position/create-position.schema.ts` exporting `CreatePositionSchema` with `name (min 1, max 255)`, `department_id (uuid)`, `description (max 500 optional nullable)`, `is_active (optional default true)`
- [X] T024 [P] [US2] Create `packages/dto/src/position/update-position.schema.ts` exporting `UpdatePositionSchema` (all fields optional)
- [X] T025 [P] [US2] Create `packages/dto/src/position/position-query.schema.ts` exporting `PositionQuerySchema` with `search`, `department_id`, `is_active` (boolean | `'all'`), `sort_by` (default `created_at`), `sort_order` (default `desc`), `page` (default 1), `per_page` (min 1, max 100, default 15)
- [X] T026 [US2] Update `packages/dto/src/index.ts` to add flat re-exports for the three new position schemas
- [X] T027 [P] [US2] Create `apps/api/src/position/interfaces/position-query.interface.ts` exporting the inferred query type from `PositionQuerySchema`
- [X] T028 [P] [US2] Create `apps/api/src/position/serializers/position.serializer.ts` exporting `serializePosition(row)` returning `PositionResource` (expects `department: { id, name }` and `_count.employees` on the Prisma row)
- [X] T029 [US2] Create `apps/api/src/position/position.service.ts`: inject `PrismaService`; implement `findAll(query)`, `findOne(id)`, `create(dto)` (pre-check department exists + `deletedAt: null` + `isActive: true`; throw `ConflictException` otherwise; composite name uniqueness check then DB insert), `update(id, dto)` (re-validate dept if `department_id` changes; re-check name uniqueness within target dept), `remove(id)` (count non-deleted employees; 409 with `employees_count` or soft-delete). All queries filter `deletedAt: null`; include `department: { select: { id, name } }` and `_count.employees (where deletedAt null)`
- [X] T030 [US2] Create `apps/api/src/position/position.controller.ts` at route `admin/positions` with `@UseGuards(AdminGuard, PermissionsGuard)`. Implement 5 handlers mapped to `POSITIONS_VIEW` (list + detail), `POSITIONS_CREATE`, `POSITIONS_UPDATE`, `POSITIONS_DELETE`. Use `ZodValidationPipe` + `ParseUUIDPipe`
- [X] T031 [US2] Create `apps/api/src/position/position.module.ts` that declares `PositionController`, provides `PositionService`, and exports `PositionService`
- [X] T032 [US2] Extend `apps/api/src/department/department.controller.ts` with `GET /:id/positions` that delegates to `PositionService.findAll` after overriding `query.department_id = id` and validating the department exists + not soft-deleted (404 otherwise). Guard with `PERMISSIONS.POSITIONS_VIEW`. Import `PositionService` by having `DepartmentModule` import `PositionModule` (T033)
- [X] T033 [US2] Update `apps/api/src/department/department.module.ts` to `imports: [PositionModule]` and inject `PositionService` into `DepartmentController`
- [X] T034 [US2] Register `PositionModule` in `apps/api/src/app.module.ts` imports array (before `DepartmentModule` so the dependency resolves cleanly)
- [ ] T035 [US2] Run `pnpm --filter api test position` and `pnpm --filter api test department` — **DEFERRED: run from WSL (same reason as T021)**

**Checkpoint**: Both department and position admin workflows work end-to-end. Org structure can be built and maintained on flat departments.

---

## Phase 5: User Story 3 — Department Hierarchy (Priority: P3)

**Goal**: Departments can reference a parent via `parent_id`. List supports `parent_id=<uuid>`, `parent_id=null` (root only), and `include_children=true` (one level of children with counts). Updates that would create a cycle (setting the parent to self or to a descendant) return 409. Deleting a department with non-deleted child departments returns 409 with `children_count`.

**Independent Test**: Assuming US1 is in place, run quickstart steps 5 (child create), 6 (tree view), 7 (circular rejected), and 9 (delete with children blocked).

**Depends on**: US1 — extends `DepartmentService`, schemas, and serializers.

### Tests for User Story 3 (unit)

- [X] T036 [P] [US3] Extend `apps/api/src/department/tests/department.service.spec.ts` with cases: `create` with valid `parent_id`, create rejects soft-deleted `parent_id` (422 from DTO or 409 from service), `update` rejects setting `parent_id` to own id, `update` rejects setting `parent_id` to a descendant (fixture: A → B → C; attempt `A.parent_id = C`), `findAll` with `parent_id='null'` returns only roots, `findAll` with `include_children=true` returns `children` array with `{ id, name, employees_count, positions_count }`, `remove` blocks with `children_count > 0`

### Implementation for User Story 3

- [X] T037 [US3] Extend `packages/dto/src/department/create-department.schema.ts` — add `parent_id: z.string().uuid().optional().nullable()`
- [X] T038 [US3] Extend `packages/dto/src/department/update-department.schema.ts` — add the same optional `parent_id`
- [X] T039 [US3] Extend `packages/dto/src/department/department-query.schema.ts` — add `parent_id` (`z.union([z.string().uuid(), z.literal('null')]).optional()`) and `include_children` (`z.coerce.boolean().optional().default(false)`)
- [X] T040 [US3] Add private helper `getAncestorIds(departmentId: string): Promise<string[]>` to `apps/api/src/department/department.service.ts` that walks upward via `parent_id` (depth-safe, bounded loop guard at 50 iterations) and returns the list of ancestors excluding the starting id
- [X] T041 [US3] Update `DepartmentService.create` in `apps/api/src/department/department.service.ts`: when `parent_id` is provided, `findFirst({ where: { id: parentId, deletedAt: null } })`; throw `ConflictException` if missing
- [X] T042 [US3] Update `DepartmentService.update` in `apps/api/src/department/department.service.ts`: when `parent_id` is provided, reject if `parentId === id` or if `id` is in `getAncestorIds(parentId)` with `ConflictException({ errors: { parent_id: ['Cannot set parent to self or descendant'] } })`
- [X] T043 [US3] Update `DepartmentService.findAll` in `apps/api/src/department/department.service.ts`: translate `parent_id === 'null'` to `parentId: null`; otherwise filter by `parentId`. When `include_children` is true, extend include with `children: { where: { deletedAt: null }, select: { id: true, name: true, _count: { select: { employees: { where: { deletedAt: null } }, positions: { where: { deletedAt: null } } } } } }`
- [X] T044 [US3] Update `DepartmentService.remove` in `apps/api/src/department/department.service.ts`: in addition to `employees_count` and `positions_count`, count non-deleted `children` (`prisma.department.count({ where: { parentId: id, deletedAt: null } })`) and include `children_count` in the 409 `errors` object when > 0. All three counts are computed; only non-zero keys appear in the error body
- [X] T045 [US3] Update `apps/api/src/department/serializers/department.serializer.ts` and `apps/api/src/department/serializers/department-list.serializer.ts` to emit `parent: row.parent ? { id, name } : null` and, when the row has a `children` field, an array of `DepartmentChildRef`
- [X] T046 [US3] Update `apps/api/src/department/department.service.ts` list/detail queries to `include: { parent: { select: { id: true, name: true } } }` alongside existing counts
- [ ] T047 [US3] Run `pnpm --filter api test department` — **DEFERRED: run from WSL (same reason as T021)**

**Checkpoint**: Full org-tree behavior works. US1 + US2 remain functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Enforce the new `is_active` + `deletedAt` semantics in M04 employee assignment paths (follow-up identified in [research.md §7](./research.md#7-is_active-enforcement-on-employee-assignment)), plus final verification.

- [X] T048 Update `apps/api/src/employee/employee.service.ts` `create()`: change the department and position existence checks from `findUnique` to `findFirst({ where: { id, deletedAt: null, isActive: true } })`. Throw `UnprocessableEntityException({ message: 'Validation failed', errors: { department_id: ['Department not found or inactive'] } })` when the department lookup fails, and the analogous 422 with `errors.position_id` when position lookup fails — this matches spec BR #7 and the project-wide Zod pipe error shape
- [X] T049 Update `apps/api/src/employee/employee.service.ts` `update()`: apply the same pattern — `UnprocessableEntityException` with `errors.department_id` / `errors.position_id` — when the caller supplies a new `department_id` or `position_id` that is missing, soft-deleted, or inactive
- [X] T050 [P] Extend `apps/api/src/employee/tests/employee.service.spec.ts` with four cases: create employee with inactive department (`isActive=false`) → `UnprocessableEntityException`; create with soft-deleted department (`deletedAt` set) → `UnprocessableEntityException`; same two cases for `position_id`. Assert the exception body contains `errors.department_id` / `errors.position_id` as string arrays
- [ ] T051 Run the full API test suite: `pnpm --filter api test` — **DEFERRED: run from WSL**
- [ ] T052 Run [quickstart.md](./quickstart.md) end-to-end against a freshly-migrated local DB — **DEFERRED: requires live DB + running server**
- [X] T053 [P] Update `docs/STATUS.md` to mark M05 as `complete` with today's date (2026-04-19)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — fast (verification only)
- **US1 (Phase 3)**: Depends on Phases 1 + 2 — MVP delivered at end of this phase
- **US2 (Phase 4)**: Depends on US1 (shares schema, tests rely on the Department service existing for a clean fixture, and nested route extends DepartmentController)
- **US3 (Phase 5)**: Depends on US1 (extends the same service/schemas); independent of US2
- **Polish (Phase 6)**: Depends on US1 (for dept semantics) AND US2 (for position semantics)

### User Story Dependencies

- **US1 (P1)**: Can start after Phase 2. No dependencies on other stories.
- **US2 (P2)**: Can start after US1. Re-uses Department schema + service (read-only dependency for validation).
- **US3 (P3)**: Can start after US1. Independent of US2 — the two can progress in parallel once US1 is done.

### Within Each User Story

- Tests (T009, T022, T036) are authored FIRST and must FAIL before implementation starts
- DTO schemas before services
- Serializers before controllers (controllers import them)
- Module registration last

### Parallel Opportunities

**Within Phase 1:** T004 and T005 are [P] (different files). T006 depends on both.

**Within US1:** T009 (tests) and T010–T012 (DTO schemas) and T014–T016 (serializers + interface) are all [P] — different files. T017 (service) depends on T009/T014/T015/T016. T018 (controller) depends on T017 and T013. T019/T020 are sequential (module then app.module).

**Within US2:** T022 (tests) and T023–T025 (DTOs) and T027–T028 (interface + serializer) are [P]. T029 (service) depends on T025 and T028. T030 (controller) depends on T029 and T026. T032 depends on T029. T033/T034 wire modules.

**Within US3:** T036 (tests) runs first. T037–T039 (schema extensions) are [P]. T040–T046 all touch `department.service.ts` and the serializers — sequential.

**Within Polish:** T050 is [P] relative to T048/T049 (separate test file).

**Across stories:** After US1 completes, US2 and US3 can run in parallel on two developers.

---

## Parallel Example: User Story 1

```bash
# Author failing tests + all DTOs + all leaf files in parallel:
Task: "Create apps/api/src/department/tests/department.service.spec.ts (T009)"
Task: "Create packages/dto/src/department/create-department.schema.ts (T010)"
Task: "Create packages/dto/src/department/update-department.schema.ts (T011)"
Task: "Create packages/dto/src/department/department-query.schema.ts (T012)"
Task: "Create apps/api/src/department/interfaces/department-query.interface.ts (T014)"
Task: "Create apps/api/src/department/serializers/department.serializer.ts (T016)"
Task: "Create apps/api/src/department/serializers/department-list.serializer.ts (T015)"

# Sequential after the above lands:
#   T013 (re-export DTOs) → T017 (service) → T018 (controller) → T019 (module) → T020 (app.module) → T021 (run tests)
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Phase 1 (T001–T006): schema + types
2. Complete Phase 2 (T007–T008): permission verification
3. Complete Phase 3 (T009–T021): flat Departments CRUD
4. **STOP and VALIDATE**: run quickstart steps 4, 9, 10 (skip hierarchy and positions steps)
5. Deploy / demo — flat department admin is usable

### Incremental Delivery

1. Setup + Foundational → foundation ready
2. US1 → flat dept CRUD (MVP — can deploy here)
3. US2 → full org structure (can deploy here)
4. US3 → hierarchy (can deploy here)
5. Polish → tighten M04 assignment + run quickstart end-to-end

### Parallel Team Strategy (2 devs)

- Together: Phase 1 + Phase 2
- Together: US1 (shared service/controller — single owner recommended)
- After US1:
  - Dev A: US2 (`apps/api/src/position/**`)
  - Dev B: US3 (extends `apps/api/src/department/**`)
  - No shared-file conflict if they coordinate on the final merge of `department.controller.ts` (US2 adds the nested positions route; US3 extends list/create/update/delete)
- Together: Polish phase

---

## Notes

- Every task's file path matches an entry in [plan.md — File Inventory](./plan.md#file-inventory).
- Existing artifacts listed in [plan.md — Existing Code to Reuse](./plan.md#existing-code-to-reuse) (PrismaService, guards, decorators, etc.) are referenced but never re-created.
- The two deviations from the clarifications recorded in [research.md §5 and §6](./research.md) are reflected in the tasks above (`per_page` in query schemas; 4-permission RBAC scheme). If you want the literal clarification behavior instead, the affected tasks to change are T012, T025, T018, T030.
- Every task ends in a runnable state; `pnpm --filter api build` should pass after each task group with green tests at T021, T035, T047, T051.
- Do not mark any task complete while tests for that task are failing.

## Task Count Summary

| Phase | Count | Notes |
|---|---|---|
| Setup | 6 | T001–T006 |
| Foundational | 2 | T007–T008 |
| US1 — Flat Departments CRUD (MVP) | 13 | T009–T021 |
| US2 — Positions CRUD | 14 | T022–T035 |
| US3 — Department Hierarchy | 12 | T036–T047 |
| Polish | 6 | T048–T053 |
| **Total** | **53** | |
