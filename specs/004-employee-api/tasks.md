# Tasks: M04 — Employee API

**Input**: Design documents from `/specs/004-employee-api/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included — spec acceptance criteria require unit + e2e tests.

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- All paths relative to monorepo root

## User Story Map

| Story | Title | Priority | Endpoints |
|-------|-------|----------|-----------|
| US1 | Admin Employee CRUD | P1 (MVP) | GET/POST/GET/:id/PUT/:id/DELETE/:id `/admin/employees` |
| US2 | Employee Self-Service Profile & Avatar | P2 | GET/PUT `/employee/profile`, POST `/employee/profile/avatar` |
| US3 | Admin Bulk Import | P3 | POST `/admin/employees/import` |
| US4 | Admin Attendance/Requests Stubs | P3 | GET `/admin/employees/:id/attendance`, GET `/admin/employees/:id/requests` |

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Install dependencies, create shared types and Zod DTOs consumed by all stories.

- [x] T001 Install new dependencies: `pnpm --filter api add exceljs papaparse @aws-sdk/client-s3 uuid` and `pnpm --filter api add -D @types/papaparse @types/uuid` in `apps/api/`
- [x] T002 [P] Create shared employee types and enums (`Gender`, `MaritalStatus`, `ContractType`, `EmployeeLevel`, `EmployeeStatus`, `SocialInsuranceStatus`, `EmployeeResource`, `EmployeeListResource`) in `packages/types/src/employee.ts`
- [x] T003 [P] Create shared file type (`FileResource`) in `packages/types/src/file.ts`
- [x] T004 [P] Create shared pagination helper type (`PaginatedResponse<T>`) in `packages/types/src/pagination.ts` — re-export `PaginationMeta` from `api-response.ts`
- [x] T005 Update barrel exports in `packages/types/src/index.ts` — uncomment/add `export * from './employee'`, add `export * from './file'`, `export * from './pagination'`
- [x] T006 [P] Create Zod `CreateEmployeeSchema` in `packages/dto/src/employee/create-employee.schema.ts` — all fields per spec validation rules (name, email, password, phone, department_id, position_id, gender, level, contract_type, company_date_of_joining required; rest optional)
- [x] T007 [P] Create Zod `UpdateEmployeeSchema` in `packages/dto/src/employee/update-employee.schema.ts` — partial version of create schema (all fields optional)
- [x] T008 [P] Create Zod `UpdateProfileSchema` in `packages/dto/src/employee/update-profile.schema.ts` — only 5 whitelisted fields: personal_email, phone, address, emergency_contact_name, emergency_contact_phone
- [x] T009 [P] Create Zod `EmployeeQuerySchema` in `packages/dto/src/employee/employee-query.schema.ts` — search, department_id, position_id, status, level, contract_type, sort_by, sort_order, page, per_page
- [x] T010 [P] Create Zod `ImportEmployeeRowSchema` in `packages/dto/src/employee/import-employees.schema.ts` — per-row validation schema for parsed import data
- [x] T011 Create barrel `packages/dto/src/employee/index.ts` and update `packages/dto/src/index.ts` — uncomment `export * from './employee'`

**Checkpoint**: Shared packages build successfully — `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema, storage abstraction, mail stub, env config — MUST complete before any user story.

**CRITICAL**: No user story work can begin until this phase is complete.

### Database & Schema

- [ ] T012 Update `apps/api/prisma/schema.prisma` — add 6 enums (`Gender`, `MaritalStatus`, `ContractType`, `EmployeeLevel`, `EmployeeStatus`, `SocialInsuranceStatus`), add `Department` stub model (id, name unique, is_active, timestamps, employees/positions relations), add `Position` stub model (id, name, department_id FK, is_active, timestamps, unique on [name, departmentId]), add `File` model (id, original_name, mime_type, size, disk, path, collection, metadata JSONB nullable, timestamps), extend `Employee` stub from 6 to 29 columns with all relations per data-model.md, add indexes on departmentId, positionId, status, deletedAt, companyDateOfJoining
- [ ] T013 Run `cd apps/api && pnpm prisma migrate dev --name m04_employee_and_storage` to generate and apply the migration
- [ ] T014 Update `apps/api/prisma/seed.ts` — add idempotent upsert for a demo `Engineering` department and `Backend Developer` position; link existing seed employee to them if applicable

### Environment & Config

- [ ] T015 [P] Update `apps/api/.env.example` — add `STORAGE_DRIVER=local`, `STORAGE_LOCAL_ROOT=./uploads`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL_BASE`, `APP_URL=http://localhost:3001`
- [ ] T016 [P] Update `apps/api/src/config/env.validation.ts` — extend `envSchema` with `STORAGE_DRIVER` (enum: local/s3, default local), `STORAGE_LOCAL_ROOT` (string, default ./uploads), `APP_URL` (string url), and optional S3 fields; extend `EnvConfig` type

### Storage Module

- [ ] T017 [P] Create storage driver interface in `apps/api/src/storage/drivers/storage-driver.interface.ts` — `put(buf, opts) → { disk, path }`, `remove(disk, path)`, `url(disk, path)`
- [ ] T018 [P] Create storage config interface in `apps/api/src/storage/interfaces/storage-config.interface.ts` — typed shape for `STORAGE_*` env vars
- [ ] T019 [P] Create collections constant in `apps/api/src/storage/constants/collections.ts` — `Collection` union type: `'avatars' | 'documents' | 'logos' | 'assets' | 'imports'`
- [ ] T020 Create `LocalStorageDriver` in `apps/api/src/storage/drivers/local.driver.ts` — implements `StorageDriver`; writes to `{STORAGE_LOCAL_ROOT}/{collection}/{uuid}.{ext}` via `fs/promises`; URL from `APP_URL + '/uploads/' + collection + '/' + filename`
- [ ] T021 Create `S3StorageDriver` in `apps/api/src/storage/drivers/s3.driver.ts` — implements `StorageDriver`; AWS SDK v3 `PutObjectCommand`/`DeleteObjectCommand`; URL via `getSignedUrl` or `S3_PUBLIC_URL_BASE + key`
- [ ] T022 Create `FilesService` in `apps/api/src/storage/files.service.ts` — pure Prisma CRUD for `files` table: `create(data)`, `findById(id)`, `delete(id)`
- [ ] T023 Create `StorageService` in `apps/api/src/storage/storage.service.ts` — facade: `upload(buffer, mime, collection, originalName)` → writes via active driver + creates File row; `delete(fileId)` → removes blob + DB row; `getUrl(fileId)` → resolves URL
- [ ] T024 Create `StorageModule` in `apps/api/src/storage/storage.module.ts` — `@Global()` module; reads `STORAGE_DRIVER` from `ConfigService` to select driver; provides/exports `StorageService`, `FilesService`

### Mail Stub

- [ ] T025 [P] Create `MailService` in `apps/api/src/mail/mail.service.ts` — `sendWelcomeEmail(to: string, tempPassword: string)` logs `{ to, tempPassword, subject: 'Welcome' }` via NestJS `Logger`
- [ ] T026 [P] Create `MailModule` in `apps/api/src/mail/mail.module.ts` — `@Global()` module, provides/exports `MailService`

### Wire Up

- [ ] T027 Update `apps/api/src/main.ts` — conditionally register `app.useStaticAssets(STORAGE_LOCAL_ROOT, { prefix: '/uploads' })` when `STORAGE_DRIVER === 'local'`
- [ ] T028 Update `apps/api/src/app.module.ts` — import `StorageModule`, `MailModule`

**Checkpoint**: `pnpm dev:api` starts without errors. `prisma generate` has new types. Storage and mail services injectable. Static `/uploads` serves files locally.

---

## Phase 3: User Story 1 — Admin Employee CRUD (Priority: P1) MVP

**Goal**: Admin can list (paginated + filtered + sorted), create, view, update, and soft-delete employees. Employee ID auto-generated as `EMP-NNNN`. Email uniqueness enforced across soft-deleted rows.

**Independent Test**: POST create employee → GET list (shows new employee) → GET detail → PUT update → DELETE → GET list (employee gone)

### Implementation for User Story 1

- [ ] T029 [P] [US1] Create `employee.serializer.ts` in `apps/api/src/employee/serializers/employee.serializer.ts` — transforms Prisma Employee (with department, position, manager, avatar includes) into full 29-field `EmployeeResource` (no password, includes nested department/position/manager/avatar objects)
- [ ] T030 [P] [US1] Create `employee-list.serializer.ts` in `apps/api/src/employee/serializers/employee-list.serializer.ts` — slim `EmployeeListResource` (id, employee_id, name, email, phone, department, position, level, status, avatar, company_date_of_joining)
- [ ] T031 [P] [US1] Create `employee-profile.serializer.ts` in `apps/api/src/employee/serializers/employee-profile.serializer.ts` — full profile minus `password_set_at` and `password`
- [ ] T032 [P] [US1] Create employee query interface in `apps/api/src/employee/interfaces/employee-query.interface.ts` — typed shape for parsed query params
- [ ] T033 [US1] Create `EmployeeIdService` in `apps/api/src/employee/employee-id.service.ts` — `generate()` method: acquires Postgres advisory lock via `pg_advisory_xact_lock(hashtext('empid:EMP'))`, SELECT max employee_id, parse numeric suffix, increment, return `EMP-NNNN` zero-padded. Uses `prisma.$queryRaw` inside `$transaction`
- [ ] T034 [US1] Create `EmployeeService` in `apps/api/src/employee/employee.service.ts` — inject `PrismaService`, `EmployeeIdService`, `MailService`. Methods: `findAll(query)` — paginated list with search (name/email/employee_id via `OR` + `contains`), filters (department_id, position_id, status, level, contract_type), sort, `WHERE deletedAt: null`; `create(dto)` — check email unique (including soft-deleted), hash password with bcrypt, generate EMP-NNNN ID, create employee, log welcome email; `findById(id)` — include department/position/manager/avatar, throw 404 if not found or soft-deleted; `update(id, dto)` — check employee exists + not deleted, check email unique if changed, validate reporting_to cycle via recursive CTE, update; `softDelete(id)` — set deletedAt, throw 404 if already deleted
- [ ] T035 [US1] Create `EmployeeController` in `apps/api/src/employee/employee.controller.ts` — route prefix `admin/employees`, `@UseGuards(AdminGuard, PermissionsGuard)`. 5 endpoints: `GET /` (list) `@Permissions(PERMISSIONS.EMPLOYEES_VIEW)` with `@Query(new ZodValidationPipe(EmployeeQuerySchema))`; `POST /` (create) `@Permissions(PERMISSIONS.EMPLOYEES_CREATE)`; `GET /:id` (detail) `@Permissions(PERMISSIONS.EMPLOYEES_VIEW)` with `@Param('id', ParseUUIDPipe)`; `PUT /:id` (update) `@Permissions(PERMISSIONS.EMPLOYEES_UPDATE)`; `DELETE /:id` (soft-delete) `@Permissions(PERMISSIONS.EMPLOYEES_DELETE)`
- [ ] T036 [US1] Create `EmployeeModule` in `apps/api/src/employee/employee.module.ts` — imports `StorageModule`, `MailModule`; controllers: `EmployeeController`; providers: `EmployeeService`, `EmployeeIdService`
- [ ] T037 [US1] Update `apps/api/src/app.module.ts` — add `EmployeeModule` to imports

**Checkpoint**: Admin CRUD works end-to-end. Create returns `EMP-0001`. Duplicate email returns 409. Soft-delete hides from list. Reporting-to cycle rejected with 400.

---

## Phase 4: User Story 2 — Employee Self-Service Profile & Avatar (Priority: P2)

**Goal**: Authenticated employee can view their own full profile, update 5 whitelisted personal fields (extra fields silently ignored), and upload/replace a profile avatar.

**Independent Test**: Login as employee → GET profile → PUT update phone + address + try to change status (silently ignored) → POST avatar upload → GET profile (avatar present) → POST avatar again (old file deleted)

### Implementation for User Story 2

- [ ] T038 [US2] Create `ProfileService` in `apps/api/src/profile/profile.service.ts` — inject `PrismaService`, `StorageService`. Methods: `findMe(userId)` — find employee by id with includes (department, position, manager, avatar), throw 404; `updateMe(userId, dto)` — build Prisma update payload from only the 5 validated fields in `UpdateProfileSchema`, return updated employee; `replaceAvatar(userId, file: Express.Multer.File)` — upload via `StorageService.upload(buffer, mime, 'avatars', originalName)`, if employee already has avatarId delete old file via `StorageService.delete(oldAvatarId)`, update `employee.avatarId`, return FileResource
- [ ] T039 [US2] Create `ProfileController` in `apps/api/src/profile/profile.controller.ts` — route prefix `employee/profile`, `@UseGuards(EmployeeGuard)`. 3 endpoints: `GET /` — `@CurrentUser()` → `profileService.findMe(user.id)` → serialize with employee-profile serializer; `PUT /` — `@Body(new ZodValidationPipe(UpdateProfileSchema))` → `profileService.updateMe(user.id, dto)`; `POST /avatar` — `@UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2*1024*1024 }, fileFilter: image mime check }))` → `profileService.replaceAvatar(user.id, file)`
- [ ] T040 [US2] Create `ProfileModule` in `apps/api/src/profile/profile.module.ts` — imports `StorageModule`; controllers: `ProfileController`; providers: `ProfileService`
- [ ] T041 [US2] Update `apps/api/src/app.module.ts` — add `ProfileModule` to imports

**Checkpoint**: Employee profile view/update works. Avatar upload stores file, returns FileResource. Replacing avatar deletes old file. Restricted fields silently ignored on update. Non-employee requests return 403.

---

## Phase 5: User Story 3 — Admin Bulk Import (Priority: P3)

**Goal**: Admin can upload an Excel (.xlsx) or CSV file, system parses rows, validates independently, auto-generates EMP-NNNN IDs and passwords, imports valid rows, skips failed rows, and returns a summary with per-row errors.

**Independent Test**: Upload CSV with 3 rows (2 valid, 1 bad email) → response shows `imported: 2, failed: 1` with error details. Verify created employees have auto-generated IDs and hashed passwords.

### Implementation for User Story 3

- [ ] T042 [US3] Create `EmployeeImportService` in `apps/api/src/employee/employee-import.service.ts` — inject `PrismaService`, `EmployeeIdService`, `MailService`. Method: `importFromFile(file: Express.Multer.File)` — detect mime type (xlsx vs csv); parse with `exceljs` (xlsx) or `papaparse` (csv, `header: true`, `dynamicTyping: false`); for each row: smart date parsing (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, Excel serials, text months), smart national ID parsing (handle scientific notation via `cell.text`), validate against `ImportEmployeeRowSchema`, resolve department_id/position_id by name lookup; collect valid rows + error rows; for valid rows: generate password (`crypto.randomBytes(9).toString('base64url')` + uppercase + symbol), hash with bcrypt, generate EMP-NNNN ID; batch insert valid rows via `prisma.$transaction` (chunks of 500); log welcome email for each; return `{ imported, failed, errors: [{ row, field, message }] }`
- [ ] T043 [US3] Add import endpoint to `EmployeeController` in `apps/api/src/employee/employee.controller.ts` — `POST /import` with `@Permissions(PERMISSIONS.EMPLOYEES_IMPORT)`, `@Throttle({ default: { limit: 5, ttl: 60000 } })`, `@UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10*1024*1024 }, fileFilter: xlsx/csv mime check }))`, calls `employeeImportService.importFromFile(file)`
- [ ] T044 [US3] Update `EmployeeModule` in `apps/api/src/employee/employee.module.ts` — add `EmployeeImportService` to providers

**Checkpoint**: CSV/Excel import works end-to-end. Partial success: valid rows created, invalid rows reported. Employee IDs continue global sequence. Passwords auto-generated and hashed.

---

## Phase 6: User Story 4 — Admin Attendance/Requests Stubs (Priority: P3)

**Goal**: Admin can query an employee's attendance history and leave/attendance requests. Returns empty paginated results until M06/M07 implement the real data.

**Independent Test**: GET `/admin/employees/:id/attendance` and `/admin/employees/:id/requests` both return `{ data: [], meta: { page: 1, limit: 15, total: 0, totalPages: 0 } }`.

### Implementation for User Story 4

- [ ] T045 [US4] Add stub methods to `EmployeeService` in `apps/api/src/employee/employee.service.ts` — `listAttendance(employeeId, query)` and `listRequests(employeeId, query)`: verify employee exists (throw 404 if not), return `{ data: [], meta: { page, limit, total: 0, totalPages: 0 } }`
- [ ] T046 [US4] Add stub endpoints to `EmployeeController` in `apps/api/src/employee/employee.controller.ts` — `GET /:id/attendance` with `@Permissions(PERMISSIONS.ATTENDANCE_VIEW)` and `GET /:id/requests` with `@Permissions(PERMISSIONS.LEAVE_VIEW)`, both accept pagination + filter query params, delegate to service stubs

**Checkpoint**: Both endpoints return empty paginated response. 404 for non-existent employee. 403 for non-admin.

---

## Phase 7: Testing

**Purpose**: Unit tests (mocked Prisma) and e2e tests (real Postgres via Supertest) per acceptance criteria.

### Unit Tests

- [ ] T047 [P] Create unit tests for `EmployeeService` in `apps/api/src/employee/tests/employee.service.spec.ts` — test create (hash password, generate ID, email uniqueness check), update (partial update, email conflict, reporting-to cycle detection), softDelete (sets deletedAt, 404 for already deleted), findAll (filters, pagination, soft-delete exclusion), findById (404 for deleted/missing)
- [ ] T048 [P] Create unit tests for `EmployeeIdService` in `apps/api/src/employee/tests/employee-id.service.spec.ts` — test sequential generation (EMP-0001, EMP-0002...), test from empty table (starts at 0001), mock `$queryRaw` for advisory lock
- [ ] T049 [P] Create unit tests for `EmployeeImportService` in `apps/api/src/employee/tests/employee-import.service.spec.ts` — test CSV parsing, xlsx parsing, smart date parsing (multiple formats), scientific notation handling for national IDs, partial success (valid + invalid rows), password generation, per-row error collection
- [ ] T050 [P] Create unit tests for `ProfileService` in `apps/api/src/profile/tests/profile.service.spec.ts` — test findMe (404 for missing), updateMe (only whitelisted fields applied), replaceAvatar (old avatar deleted, new uploaded)
- [ ] T051 [P] Create unit tests for `FilesService` and `LocalStorageDriver` in `apps/api/src/storage/tests/files.service.spec.ts` and `apps/api/src/storage/tests/local.driver.spec.ts`

### E2E Tests

- [ ] T052 Create e2e tests for admin employee endpoints in `apps/api/src/employee/tests/employee.e2e-spec.ts` — test all 8 admin endpoints: successful CRUD flow, 401 (no auth), 403 (employee token on admin route), 404 (non-existent/deleted), 409 (duplicate email), 422 (validation errors), import with partial success, attendance/requests stubs return empty
- [ ] T053 Create e2e tests for employee profile endpoints in `apps/api/src/profile/tests/profile.e2e-spec.ts` — test GET profile (own data), PUT profile (whitelisted fields only, restricted fields ignored), POST avatar (upload + replace), 401 (no auth), 403 (admin token on employee route)

**Checkpoint**: All tests pass — `pnpm --filter api test` and `pnpm --filter api test:e2e`

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Final validation, cleanup, documentation.

- [ ] T054 Run quickstart.md end-to-end validation — follow all 13 steps in `specs/004-employee-api/quickstart.md` against a fresh DB (`prisma migrate reset`)
- [ ] T055 Verify TypeScript strict mode — `pnpm --filter api build` completes with zero errors, no `any` types in new files
- [ ] T056 Verify response format consistency — all endpoints return `{ status, message, data }` or `{ status, message, data, meta }` per CLAUDE.md conventions
- [ ] T057 Update `docs/STATUS.md` — flip M04 to `complete` with date and summary

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 (shared types/DTOs must exist before Prisma schema references them)
- **US1 (Phase 3)**: Depends on Phase 2 — needs Prisma models, StorageModule, MailModule
- **US2 (Phase 4)**: Depends on Phase 2 + serializers from US1 (T031 employee-profile.serializer.ts)
- **US3 (Phase 5)**: Depends on Phase 2 + EmployeeIdService from US1 (T033)
- **US4 (Phase 6)**: Depends on US1 (adds endpoints to existing controller/service)
- **Testing (Phase 7)**: Depends on all user stories being complete
- **Polish (Phase 8)**: Depends on Phase 7

### User Story Dependencies

- **US1 (P1)**: Can start after Foundational — no dependency on other stories. **MVP target.**
- **US2 (P2)**: Can start after Foundational — reuses employee-profile serializer from US1 (create it in Phase 3 or move to Phase 2 if parallelizing)
- **US3 (P3)**: Can start after Foundational — reuses EmployeeIdService from US1
- **US4 (P3)**: Must follow US1 — adds to same controller/service files

### Within Each User Story

- Serializers + interfaces before services
- Services before controllers
- Controllers before modules
- Module registration last

### Parallel Opportunities

**Phase 1** (max parallelism):
- T002, T003, T004 (types) — all parallel
- T006, T007, T008, T009, T010 (DTOs) — all parallel

**Phase 2** (after Phase 1):
- T015, T016 (env config) — parallel
- T017, T018, T019 (storage interfaces/constants) — parallel
- T025, T026 (mail stub) — parallel with storage work

**Phase 3** (after Phase 2):
- T029, T030, T031, T032 (serializers + interface) — all parallel

**Phase 7** (after all stories):
- T047, T048, T049, T050, T051 (unit tests) — all parallel

---

## Parallel Example: Phase 1 Setup

```
# Launch all type files together:
T002: Create packages/types/src/employee.ts
T003: Create packages/types/src/file.ts
T004: Create packages/types/src/pagination.ts

# Launch all DTO schemas together:
T006: Create packages/dto/src/employee/create-employee.schema.ts
T007: Create packages/dto/src/employee/update-employee.schema.ts
T008: Create packages/dto/src/employee/update-profile.schema.ts
T009: Create packages/dto/src/employee/employee-query.schema.ts
T010: Create packages/dto/src/employee/import-employees.schema.ts
```

## Parallel Example: Phase 3 Serializers

```
# Launch all serializer files together:
T029: Create employee.serializer.ts
T030: Create employee-list.serializer.ts
T031: Create employee-profile.serializer.ts
T032: Create employee-query.interface.ts
```

---

## Implementation Strategy

### MVP First (US1 Only)

1. Complete Phase 1: Setup (shared types + DTOs)
2. Complete Phase 2: Foundational (Prisma + storage + mail + config)
3. Complete Phase 3: US1 — Admin Employee CRUD
4. **STOP and VALIDATE**: Create/list/view/update/delete works with correct response shapes
5. Deploy/demo if ready — this unblocks M06, M07, M10, M11, M12, M13, M15, M20, M31

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. US1 → Admin CRUD works → **MVP deployed**
3. US2 → Employee self-service works → Deploy
4. US3 → Bulk import works → Deploy
5. US4 → Stubs complete → Deploy
6. Tests + Polish → Full M04 complete

### Single Developer Strategy (Recommended)

Phase 1 → Phase 2 → Phase 3 (US1) → Phase 4 (US2) → Phase 5 (US3) → Phase 6 (US4) → Phase 7 → Phase 8

### Parallel Team Strategy (2 Developers)

1. Both complete Phase 1 + Phase 2 together
2. Developer A: US1 (Phase 3) → US4 (Phase 6, adds to same files)
3. Developer B: US2 (Phase 4) → US3 (Phase 5)
4. Both: Phase 7 (split unit tests) → Phase 8

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps each task to its user story for traceability
- Use existing guards, decorators, pipes from `apps/api/src/common/` — do NOT recreate
- Use existing `PERMISSIONS` constants from `apps/api/src/rbac/constants/permissions.ts`
- Employee ID format is `EMP-NNNN` (fixed prefix, global sequence) — NOT department-prefixed
- No thumbnail generation — store original avatar only
- Email stub only logs — no SMTP transport
- Bulk import uses partial success strategy — import valid rows, skip/report failures
- All Prisma queries filter `WHERE deletedAt: null` by default
- Commit after each task or logical group
