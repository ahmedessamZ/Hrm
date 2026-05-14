# Tasks: M12 — Medical Insurance API

**Input**: `specs/012-medical-insurance/` (spec.md, plan.md, data-model.md, contracts/admin-api.md)
**Branch**: `feat/50315_m12-medical-insurance-api`

**Tests**: Service-layer unit tests are MANDATORY per Constitution Principle V (every service method with branching logic must have a Jest unit test). E2E/controller tests are deferred to M32.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to

## User Stories

- **US1 (P1)** — Admin can create, view, update, and delete individual medical records
- **US2 (P2)** — Admin can list and search records across all employees with pagination and filters
- **US3 (P3)** — Admin can view all records belonging to a specific employee

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Schema, shared packages, and migration — must be done before any NestJS code.

- [ ] T001 Add `InsuranceStatus` and `InsuranceRelation` enums to `apps/api/prisma/schema.prisma`
- [ ] T002 Add `MedicalRecord` model to `apps/api/prisma/schema.prisma` (fields, indexes, Employee relation) and add `medicalRecords MedicalRecord[]` to the `Employee` model
- [ ] T003 Run `npx prisma migrate dev --name m12_medical_records` from `apps/api/` to generate migration and regenerate Prisma Client
- [ ] T004 [P] Create `packages/dto/src/medical-record/create-medical-record.schema.ts` — Zod schema with date cross-validation superRefine
- [ ] T005 [P] Create `packages/dto/src/medical-record/update-medical-record.schema.ts` — all fields optional, same date cross-validation
- [ ] T006 [P] Create `packages/dto/src/medical-record/query-medical-record.schema.ts` — search, filters, sort_by, sort_order, page, limit with coerce and defaults
- [ ] T007 [P] Create `packages/dto/src/medical-record/index.ts` — barrel re-export of all three schemas
- [ ] T008 [P] Create `packages/types/src/medical-record.ts` — `InsuranceStatus`, `InsuranceRelation`, `MedicalRecordResource` interfaces
- [ ] T009 Update `packages/dto/src/index.ts` — add `// M12` section exporting all medical-record schemas
- [ ] T010 Update `packages/types/src/index.ts` — add `export * from './medical-record'; // M12`

**Checkpoint**: Schema migrated, Prisma Client regenerated, shared packages updated. Ready to build NestJS module.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Serializer, module skeleton, and AppModule registration — all user stories depend on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T011 Create `apps/api/src/medical-record/serializers/medical-record.serializer.ts` — `serializeMedicalRecord(record)` function: converts `Decimal` fields via `Number()`, formats `Date` fields as `YYYY-MM-DD`, nests employee as `{ id, name, employee_id }`
- [ ] T012 Create `apps/api/src/medical-record/medical-record.service.ts` — `MedicalRecordService` class with `PrismaService` injected; define all method signatures as stubs (no logic yet)
- [ ] T013 Create `apps/api/src/medical-record/medical-record.module.ts` — import `PrismaModule`, register `MedicalRecordController` and `MedicalRecordService`
- [ ] T014 Create `apps/api/src/medical-record/medical-record.controller.ts` — `@Controller('admin/medical-records')` with `@UseGuards(AdminGuard, PermissionsGuard)`; define all 6 route stubs in the correct order (GET /, POST /, GET /employee/:employeeId, GET /:id, PATCH /:id, DELETE /:id)
- [ ] T015 Update `apps/api/src/app.module.ts` — import `MedicalRecordModule` and add to `imports[]`

**Checkpoint**: `pnpm --filter api build` must pass with no TypeScript errors before proceeding.

---

## Phase 3: US1 — Core CRUD (Priority: P1) 🎯 MVP

**Goal**: Admin can create a new medical record, view its detail, update it, and delete it.

**Independent Test**:
1. `POST /api/v1/admin/medical-records` with valid body → 201 + record returned
2. `GET /api/v1/admin/medical-records/:id` → 200 + full resource
3. `PATCH /api/v1/admin/medical-records/:id` → 200 + updated resource
4. `DELETE /api/v1/admin/medical-records/:id` → 200 + success message
5. All above with non-existent ID → 404
6. `POST` with non-existent `employee_id` → 404
7. `POST` with `deactivation_date` before `activation_date` → 422

### Implementation

- [ ] T016 [US1] Implement `MedicalRecordService.create(dto)` in `apps/api/src/medical-record/medical-record.service.ts` — check employee exists (with `deletedAt: null`), throw 404 if not, call `prisma.medicalRecord.create()`
- [ ] T017 [US1] Implement `MedicalRecordService.findById(id)` in `apps/api/src/medical-record/medical-record.service.ts` — `prisma.medicalRecord.findUnique` with employee include, throw 404 if null
- [ ] T018 [US1] Implement `MedicalRecordService.update(id, dto)` in `apps/api/src/medical-record/medical-record.service.ts` — call `findById` first (throws 404), then `prisma.medicalRecord.update`
- [ ] T019 [US1] Implement `MedicalRecordService.remove(id)` in `apps/api/src/medical-record/medical-record.service.ts` — call `findById` first (throws 404), then `prisma.medicalRecord.delete`
- [ ] T020 [US1] Wire controller routes for US1 in `apps/api/src/medical-record/medical-record.controller.ts`: `POST /` → `create`, `GET /:id` → `findOne`, `PATCH /:id` → `update`, `DELETE /:id` → `remove` — each with correct `@Permissions()` decorator and `ZodValidationPipe`
- [ ] T021 [US1] Write unit tests for US1 service methods in `apps/api/src/medical-record/tests/medical-record.service.spec.ts`:
  - `create`: throws 404 when employee not found; creates successfully
  - `findById`: throws 404 when record not found; returns record
  - `update`: throws 404 when record not found; updates successfully
  - `remove`: throws 404 when record not found; deletes successfully

**Checkpoint**: US1 fully functional. Postman can test all four endpoints.

---

## Phase 4: US2 — List & Search (Priority: P2)

**Goal**: Admin can paginate through all records and filter by employee, status, relation, or search by name.

**Independent Test**:
1. `GET /api/v1/admin/medical-records` → 200 + `{ data: [...], meta: { page, limit, total, totalPages } }`
2. `GET /api/v1/admin/medical-records?search=ahmed` → filtered results
3. `GET /api/v1/admin/medical-records?insurance_status=done` → filtered results
4. `GET /api/v1/admin/medical-records?sort_by=annual_cost&sort_order=asc` → sorted results
5. `GET /api/v1/admin/medical-records?page=2&limit=5` → correct pagination meta

### Implementation

- [ ] T022 [US2] Implement `MedicalRecordService.findAll(query)` in `apps/api/src/medical-record/medical-record.service.ts` — build Prisma `where` clause from optional filters, apply `search` as case-insensitive substring on `employee.name` via `mode: 'insensitive'`, paginate with `skip`/`take`, return `{ data, meta }`
- [ ] T023 [US2] Wire `GET /` in `apps/api/src/medical-record/medical-record.controller.ts` — apply `ZodValidationPipe(QueryMedicalRecordSchema)` on `@Query()`, call `findAll`, return serialized result with meta
- [ ] T024 [US2] Write unit tests for `findAll` in `apps/api/src/medical-record/tests/medical-record.service.spec.ts`:
  - Returns paginated result with correct meta
  - Applies `search` filter when provided
  - Applies `insurance_status` filter when provided
  - Returns all records when no filters provided

**Checkpoint**: US2 fully functional. List endpoint returns paginated, filterable results.

---

## Phase 5: US3 — Employee Lookup (Priority: P3)

**Goal**: Admin can retrieve all insurance records (self + dependents) for a specific employee in one call.

**Independent Test**:
1. `GET /api/v1/admin/medical-records/employee/:employeeId` → 200 + array of records (may be empty)
2. Same with non-existent `employeeId` → 404
3. Employee with 3 records (self + spouse + child) → all 3 returned

### Implementation

- [ ] T025 [US3] Implement `MedicalRecordService.findByEmployee(employeeId)` in `apps/api/src/medical-record/medical-record.service.ts` — verify employee exists (`deletedAt: null`), throw 404 if not, return all records via `prisma.medicalRecord.findMany({ where: { employeeId } })`
- [ ] T026 [US3] Wire `GET /employee/:employeeId` in `apps/api/src/medical-record/medical-record.controller.ts` — ensure this route is declared BEFORE `GET /:id`; use `ParseUUIDPipe` on `employeeId`; return serialized array
- [ ] T027 [US3] Write unit tests for `findByEmployee` in `apps/api/src/medical-record/tests/medical-record.service.spec.ts`:
  - Throws 404 when employee not found
  - Returns empty array when employee exists but has no records
  - Returns all records when employee has multiple

**Checkpoint**: All three user stories fully functional and independently testable.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T028 [P] Run `pnpm --filter @hrm/dto build` and `pnpm --filter @hrm/types build` to ensure shared packages compile cleanly
- [ ] T029 [P] Run `pnpm --filter api test -- --testPathPattern=medical-record` — all unit tests must pass
- [ ] T030 Update `docs/STATUS.md` — mark M12 `complete` with date 2026-04-23

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundational)**: Depends on Phase 1 completion (Prisma Client must be regenerated first)
- **Phase 3 (US1)**: Depends on Phase 2 completion
- **Phase 4 (US2)**: Depends on Phase 2; can run in parallel with US1 if staffed
- **Phase 5 (US3)**: Depends on Phase 2; can run in parallel with US1 and US2 if staffed
- **Phase 6 (Polish)**: Depends on all user stories complete

### User Story Dependencies

- **US1 (P1)**: No dependency on US2/US3 — independently testable
- **US2 (P2)**: No dependency on US1/US3 — independently testable
- **US3 (P3)**: No dependency on US1/US2 — independently testable
- All three depend only on Phase 2 (Foundational) completion

### Within Each User Story

- Service method → Controller route → Unit tests (in that order)
- Tests MUST cover all branching paths (see Principle V)

### Parallel Opportunities

- T004, T005, T006, T007, T008 — all can run simultaneously (different files)
- T016, T017, T018, T019 — can run simultaneously once T012 stub is done
- T022 can run in parallel with T016–T019 (different method)
- T025 can run in parallel with US1 and US2 work

---

## Parallel Example: Phase 1

```
Simultaneously:
  T004 — create-medical-record.schema.ts
  T005 — update-medical-record.schema.ts
  T006 — query-medical-record.schema.ts
  T007 — dto index.ts
  T008 — medical-record.ts (types)

Then sequentially:
  T009 — update dto/src/index.ts
  T010 — update types/src/index.ts
```

---

## Implementation Strategy

### MVP (US1 only)

1. Complete Phase 1 (Setup)
2. Complete Phase 2 (Foundational)
3. Complete Phase 3 (US1 — core CRUD)
4. **STOP and VALIDATE** with Postman
5. Continue to US2 and US3

### Full Delivery

1. Phase 1 → Phase 2 → US1, US2, US3 (parallel if staffed) → Polish

---

## Notes

- **Route order matters**: `GET /employee/:employeeId` MUST be declared before `GET /:id` in the controller (T026 depends on T014 skeleton having correct ordering)
- **Decimal serialization**: Always use `Number(record.annualCost)` — never return the raw Prisma `Decimal` object
- **Date serialization**: `record.activationDate?.toISOString().split('T')[0] ?? null`
- **Employee soft-delete**: Always query with `deletedAt: null` when checking employee existence
- E2E/HTTP tests are deferred to M32 (Testing & Security module) per Constitution Principle V
