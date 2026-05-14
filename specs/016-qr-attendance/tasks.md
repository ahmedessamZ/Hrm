# Tasks: M16 — QR Attendance API

**Input**: Design documents from `/specs/016-qr-attendance/`
**Prerequisites**: plan.md ✓, spec.md ✓, research.md ✓, data-model.md ✓, contracts/ ✓, quickstart.md ✓

**Test coverage**: Service-layer unit tests are **mandatory** (Constitution Principle V). All 21 test cases from `plan.md §Task-Ready Test Coverage` are included. Controller-level e2e tests are deferred to M32; two light-touch controller specs (guard + throttler assertion) are added in the Polish phase per plan §Notes.

**User Stories mapped**:
- **US1** — Admin QR Code Management (generate, list, view, deactivate)
- **US2** — Employee QR Check-In (scan → delegate to M06)

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Parallelizable — different file from other [P] tasks in the same phase, no blocking dependency on incomplete work
- **[Story]**: US1 or US2 (user story phases only; setup/foundational/polish phases have no story label)
- All file paths are **absolute from repo root** (`apps/api/…`, `packages/…`)

---

## Phase 1: Setup — Shared Types & DTOs

**Purpose**: Create all shared artifacts (Prisma schema, DTOs, types) that the rest of the module depends on. All tasks in this phase touch different files and can be done in parallel after the schema task starts.

**⚠️ IMPORTANT**: T001 must be run before T008 (migration). T002–T005 can run simultaneously with T001.

- [X] T001 [P] Add `model QrCode { … }` block and `qrCodes QrCode[]` inverse relation on `model Admin` in `apps/api/prisma/schema.prisma` — follow the Prisma excerpt in `data-model.md §Prisma Schema Excerpt` exactly (fields: `id`, `code @unique @db.VarChar(64)`, `generatedBy`, `expiresAt @db.Timestamptz`, `isActive @default(true)`, `createdAt @default(now()) @db.Timestamptz`; relation to `Admin`; `@@index([isActive, expiresAt])`; `@@map("qr_codes")`)
- [X] T002 [P] Create `GenerateQrCodeSchema` Zod schema in `packages/dto/src/qr-code/generate-qr-code.schema.ts` — `expires_in_hours: z.number().int().min(1).max(24).default(10).optional()`; export both schema and `GenerateQrCodeDto` inferred type
- [X] T003 [P] Create `QrCheckInSchema` Zod schema in `packages/dto/src/qr-code/qr-check-in.schema.ts` — `code: z.string().max(64)` (required); export schema and `QrCheckInDto` type
- [X] T004 [P] Create `QueryQrCodeSchema` Zod schema in `packages/dto/src/qr-code/query-qr-code.schema.ts` — fields: `is_active: z.coerce.boolean().optional()`, `is_expired: z.coerce.boolean().optional()`, `sort_by: z.enum(['created_at','expires_at']).default('created_at')`, `sort_order: z.enum(['asc','desc']).default('desc')`, `page: z.coerce.number().int().min(1).default(1)`, `limit: z.coerce.number().int().min(1).max(100).default(15)`; export schema and `QueryQrCodeDto` type. Also add a co-located schema unit test block (inline `describe` at the bottom of the file, or a sibling `query-qr-code.schema.spec.ts`) that asserts: (a) `QueryQrCodeSchema.parse({ limit: 101 })` throws a `ZodError`; (b) `QueryQrCodeSchema.parse({ expires_in_hours: 0 })` is accepted (field unknown — no error); (c) `GenerateQrCodeSchema.parse({ expires_in_hours: 25 })` throws (covers plan §Task-Ready Test Coverage item 8 — "limit=200 Zod rejects with 422")
- [X] T005 [P] Create shared response types in `packages/types/src/qr-code.ts` — `QrGeneratorSummary { id: string; name: string }`, `QrCodeResource { id, code, generated_by: QrGeneratorSummary, expires_at, is_active, is_expired, created_at }` (all strings/booleans as shown in `data-model.md §API Resource Shapes`)
- [X] T006 Add `export * from './qr-code';` to `packages/types/src/index.ts` under a `// M16 — QR Codes` comment (run after T005)
- [X] T007 Add three `export * from './qr-code/...'` lines to `packages/dto/src/index.ts` under a `// M16 — QR Codes` comment — one for each file created in T002, T003, T004 (run after T002–T004)

---

## Phase 2: Foundational — Migration & Module Skeleton

**Purpose**: Apply the DB migration, create the serializer, and wire the module into `AppModule`. **Must complete before any user story implementation begins.**

**⚠️ CRITICAL**: T008 requires T001 to be saved. T009–T010 can run in parallel once their dependencies (T005, T001 for Prisma types) are satisfied. T011–T012 must follow T008.

- [X] T008 Run `pnpm --filter api prisma migrate dev --name m16_qr_codes` from repo root — verify the `qr_codes` table and indexes are created (run `\d qr_codes` in psql); confirm Prisma client is regenerated (the `QrCode` type must appear in `@prisma/client`)
- [X] T009 [P] Create `toQrCodeResource(row, admin)` serializer function in `apps/api/src/qr-code/serializers/qr-code.serializer.ts` — maps a Prisma `QrCode & { generator: { id, name } }` row to `QrCodeResource`; computes `is_expired = row.expiresAt.getTime() < Date.now()`; imports `QrCodeResource` from `@hrm/types`
- [X] T010 [P] Create internal query interface `QrCodeListQuery` in `apps/api/src/qr-code/interfaces/qr-code-query.interface.ts` — mirrors `QueryQrCodeDto` fields plus any internal-only fields (none currently); used as the parameter type for `QrCodeService.findAll`
- [X] T011 Create `QrCodeModule` in `apps/api/src/qr-code/qr-code.module.ts` — declare `controllers: [QrCodeController, QrAttendanceController]`, `providers: [QrCodeService]`, `imports: [AttendanceModule]` (which already exports `AttendanceService`); no `exports` needed; import `PrismaModule` is not required (global)
- [X] T012 Register `QrCodeModule` in `apps/api/src/app.module.ts` — add `import { QrCodeModule }` and add to `imports` array (after `DocumentModule`, before `RecruitmentModule` alphabetically or at end — be consistent with existing ordering)

**Checkpoint**: Migration applied, module wired, serializer ready → user story implementation can now begin.

---

## Phase 3: User Story 1 — Admin QR Code Management (Priority: P1) 🎯 MVP

**Goal**: HR admins can generate time-limited QR codes (default 10 h, max 24 h), list them with filter/pagination, view a single code's detail, and deactivate (revoke) any code. Multiple active codes are permitted simultaneously (Clarification Q1).

**Independent Test**: Run quickstart §5–§7 — generate a code, list it with filters, view its detail, deactivate it, and confirm idempotent second deactivation. All four admin endpoints return the correct shapes and status codes without requiring any employee action.

### Service implementation (US1)

- [X] T013 [US1] Implement `QrCodeService` in `apps/api/src/qr-code/qr-code.service.ts` with the following four methods (inject `PrismaService` and `AttendanceService` via constructor):
  - `generate(adminId: string, dto: GenerateQrCodeDto): Promise<QrCodeResource>` — generate 32-char hex code with `crypto.randomBytes(16).toString('hex')`, compute `expiresAt = new Date(Date.now() + (dto.expires_in_hours ?? 10) * 3_600_000)`, call `prisma.qrCode.create(…)`; catch Prisma `P2002` unique violation and retry up to 3 times with a fresh code; include `generator: true` in the Prisma select, then serialize with `toQrCodeResource`
  - `findAll(query: QrCodeListQuery): Promise<{ data: QrCodeResource[]; meta }>` — build `where` clause from `query.is_active` (if defined) and `query.is_expired` (if `true` → `expiresAt: { lt: new Date() }`; if `false` → `expiresAt: { gte: new Date() }`); paginate with `skip / take` from `page` / `limit`; `include: { generator: true }` in select; serialize each row; return with `PaginationMeta` (`page, limit, total, totalPages`)
  - `findById(id: string): Promise<QrCodeResource>` — `prisma.qrCode.findUnique({ where: { id }, include: { generator: true } })`; throw `NotFoundException('QR code not found')` if null; serialize
  - `deactivate(id: string): Promise<QrCodeResource>` — `prisma.qrCode.findUnique({ where: { id } })`; throw `NotFoundException` if absent; if `isActive` is already `false`, skip the update (idempotent) and serialize the current row; otherwise `prisma.qrCode.update({ where: { id }, data: { isActive: false } })`; serialize and return (include `generator` in both selects)

### Controller implementation (US1)

- [X] T014 [US1] Implement `QrCodeController` in `apps/api/src/qr-code/qr-code.controller.ts`:
  - `@Controller('admin/qr-codes')` + `@UseGuards(AdminGuard)` (JwtAuthGuard is global — no explicit `@UseGuards(JwtAuthGuard)` needed)
  - `GET /` → `findAll` — `@Query(new ZodValidationPipe(QueryQrCodeSchema)) query: QueryQrCodeDto`; call `qrCodeService.findAll(query)`; return `{ message: 'QR codes retrieved', data, meta }`
  - `POST /` → `generate` — `@HttpCode(HttpStatus.CREATED)` + `@Body(new ZodValidationPipe(GenerateQrCodeSchema)) dto`; call `qrCodeService.generate(user.id, dto)`; return `{ message: 'QR code generated', data }`; inject `@CurrentUser() user: AuthUser` to get `user.id`
  - `GET /:id` → `findById` — `@Param('id', ParseUUIDPipe) id: string`; call `qrCodeService.findById(id)`; return `{ message: 'QR code retrieved', data }`
  - `PATCH /:id/deactivate` → `deactivate` — `@HttpCode(HttpStatus.OK)` + `@Param('id', ParseUUIDPipe) id`; call `qrCodeService.deactivate(id)`; return `{ message: 'QR code deactivated', data }`

### Unit tests (US1)

- [X] T015 [US1] Write `QrCodeService` unit tests for admin methods in `apps/api/src/qr-code/tests/qr-code.service.spec.ts` — create a Jest `TestingModule` with `QrCodeService`, mock `PrismaService` via `jest.fn()`, mock `AttendanceService` with `{ checkIn: jest.fn() }`; cover the following 13 test cases (matching plan §Task-Ready Test Coverage items 1–13, 20–21):
  - **generate**: (1) default TTL → `expiresAt ≈ now + 10h`; (2) custom TTL 24h → `expiresAt ≈ now + 24h`; (3) two consecutive calls both succeed with `isActive = true`; (4) Prisma raises `P2002` → service retries with a new code (assert `prisma.qrCode.create` called twice, second returns success)
  - **findAll**: (5) `is_active=true & is_expired=false` → `where` includes `isActive: true, expiresAt: { gte: expect.any(Date) }`; (6) `is_expired=true` → `where` includes `expiresAt: { lt: expect.any(Date) }`; (7) `sort_by=expires_at&sort_order=asc` → `orderBy: { expiresAt: 'asc' }`
  - **findById**: (9) row found → returns serialized resource; (10) row absent → throws `NotFoundException`
  - **deactivate**: (11) `isActive = true` → calls `update` and returns `isActive: false`; (12) already `isActive = false` → no update call, returns current resource (idempotent); (13) row absent → throws `NotFoundException`
  - **serializer**: (20) row with `expiresAt` in the past → `is_expired === true`; (21) row with `expiresAt` in the future → `is_expired === false`

**Checkpoint**: All four admin endpoints functional. `pnpm --filter api test --testPathPattern=qr-code.service` passes all 13 admin test cases. Run quickstart §5–§7 manually.

---

## Phase 4: User Story 2 — Employee QR Check-In (Priority: P2)

**Goal**: An authenticated employee POSTs a scanned `code` string; the service validates QR existence, active state, and expiry, then delegates to `AttendanceService.checkIn(employeeId)` from M06. Returns the same `CheckInResponse` shape as the M06 direct check-in. Per-IP throttling at 5 req/min via `@Throttle` decorator (see research.md §R4 for per-IP rationale).

**Independent Test**: Run quickstart §8–§9 — scan the code from step 5, verify attendance record created; retry to get 400 "Already checked in today"; scan a deactivated code to get 410; scan an expired code to get 410; scan a nonexistent code to get 404. All five error paths return the exact messages from the spec.

### Service method (US2)

- [X] T016 [US2] Add `validateAndCheckIn(employeeId: string, code: string): Promise<CheckInResponse>` to `QrCodeService` in `apps/api/src/qr-code/qr-code.service.ts` (extends T013's file):
  - `const qr = await this.prisma.qrCode.findUnique({ where: { code } })`
  - If `!qr` → throw `NotFoundException('QR code not found')`
  - If `!qr.isActive` → throw `new GoneException('QR code has been deactivated')`
  - If `qr.expiresAt.getTime() < Date.now()` → throw `new GoneException('QR code has expired')`
  - Return `this.attendanceService.checkIn(employeeId)` — do **not** modify the QR row; let M06 exceptions (`BadRequestException`) bubble up unchanged
  - Import `GoneException` from `@nestjs/common` and `CheckInResponse` from `@hrm/types`

### Controller (US2)

- [X] T017 [US2] Implement `QrAttendanceController` in `apps/api/src/qr-code/qr-attendance.controller.ts`:
  - `@Controller('employee/attendance')` + `@UseGuards(EmployeeGuard)`
  - Single method: `POST /qr-check-in` → `@HttpCode(HttpStatus.CREATED)` + `@Throttle({ default: { limit: 5, ttl: 60_000 } })` + `@Body(new ZodValidationPipe(QrCheckInSchema)) dto: QrCheckInDto` + `@CurrentUser() user: AuthUser`
  - Call `qrCodeService.validateAndCheckIn(user.id, dto.code)`
  - Return `{ message: 'Checked in successfully via QR code', data }` (the `CheckInResponse` passthrough)
  - Import `Throttle` from `@nestjs/throttler`

### Unit tests (US2)

- [X] T018 [US2] Add `validateAndCheckIn` test cases to `apps/api/src/qr-code/tests/qr-code.service.spec.ts` (same `describe` block as T015 — extend the existing file, do NOT create a new one); cover test cases 14–19 from plan §Task-Ready Test Coverage:
  - (14) Code not found → throws `NotFoundException` with message "QR code not found"; `attendanceService.checkIn` NOT called
  - (15) `isActive = false` → throws `GoneException("QR code has been deactivated")`; checkIn NOT called
  - (16) `expiresAt < now()` → throws `GoneException("QR code has expired")`; checkIn NOT called
  - (17) All checks pass → calls `attendanceService.checkIn(employeeId)` exactly once; returns its result
  - (18) All checks pass; `attendanceService.checkIn` throws `BadRequestException("Already checked in today")` → exception bubbles unchanged (→ 400)
  - (19) All checks pass; `attendanceService.checkIn` throws `BadRequestException("No work plan assigned")` → exception bubbles unchanged (→ 400)

**Checkpoint**: Full QR check-in flow functional. `pnpm --filter api test --testPathPattern=qr-code.service` passes all 19 test cases (13 admin + 6 employee). Run quickstart §8–§9 manually.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Light-touch controller specs, follow-up clarification recording, package builds, and final validation.

- [X] T019 [P] Create light-touch `QrCodeController` spec in `apps/api/src/qr-code/tests/qr-code.controller.spec.ts` — assert (via `Reflect.getMetadata`) that: `AdminGuard` is in the guards metadata on the controller class; `ParseUUIDPipe` is wired on the `:id` param of `findById` and `deactivate`. No HTTP simulation; no Supertest.
- [X] T020 [P] Create light-touch `QrAttendanceController` spec in `apps/api/src/qr-code/tests/qr-attendance.controller.spec.ts` — assert (via `Reflect.getMetadata` / checking `@Throttle` token) that: `EmployeeGuard` is registered on the controller class; the `checkIn` method carries the `@Throttle({ default: { limit: 5, ttl: 60_000 } })` decorator metadata (key `THROTTLER_OPTIONS`).
- [X] T021 Record follow-up clarification in `specs/016-qr-attendance/spec.md` §Clarifications under `### Session 2026-04-27` — add bullet: `- Q (follow-up, research.md §R4): Per Q2, rate limiting was specified as "per-employee." After reviewing the APP_GUARD execution order, ThrottlerGuard runs before JwtAuthGuard, so req.user is unavailable to the default tracker. → A: Use per-IP throttling (5 req/min via existing default tracker, @Throttle({ default: { limit: 5, ttl: 60_000 } })). Same behaviour for employees on one device. Matches the pattern on AttendanceEmployeeController.duration.`
- [X] T022 Build shared packages and run full API test suite: `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build && pnpm --filter api test` — all tests must pass; no TypeScript errors
- [X] T023 Run quickstart §4–§11 manual verification against a locally running API — confirm all success paths, all error paths (400, 401, 403, 404, 410, 422, 429), idempotent deactivation, and the pre-PR CLAUDE.md diff check from quickstart §11

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Requires Setup complete (T001 for migration, T002–T005 for types in serializer)
- **US1 Admin (Phase 3)**: Requires Foundational complete — can overlap with Phase 4 if working in parallel
- **US2 Employee (Phase 4)**: Requires Foundational complete + US1 service methods (T013) because `validateAndCheckIn` is in the same service file; the controller (T017) can be done in parallel with the admin controller (T014)
- **Polish (Phase 5)**: Requires US1 and US2 complete

### User Story Dependencies

- **US1 (Admin)**: No dependency on US2
- **US2 (Employee)**: Depends on US1 being in place only for the `QrCodeService` file to exist (T016 extends T013's file)

### Within Each Phase

```
Phase 1: T001 ─┐
               ├─ can all run simultaneously ─► T007 (needs T002–T004 done)
         T002 ─┤
         T003 ─┤  T006 (needs T005 done)
         T004 ─┤
         T005 ─┘

Phase 2: T008 (needs T001) ─► T011 ─► T012
         T009 (needs T005) ─┬─ simultaneous with T010
         T010 ──────────────┘

Phase 3: T013 ─► T014 (can start once T013 exists)
                 T015 [P] ─ can start alongside T014

Phase 4: T016 (extends T013 file) ─► T017
                                      T018 [P] ─ alongside T017

Phase 5: T019 [P] ─┬─ simultaneous
         T020 [P] ─┘
         T021 ─ any order
         T022 ─ after all code tasks
         T023 ─ after T022
```

### Parallel Opportunities per Story

**US1 — Admin:**

```
# After T013 completes:
Agent A: T014  (QrCodeController admin)
Agent B: T015  (unit tests admin methods)
```

**US2 — Employee:**

```
# After T016 completes:
Agent A: T017  (QrAttendanceController)
Agent B: T018  (unit tests validateAndCheckIn)
```

**Polish:**

```
Agent A: T019  (controller spec QrCodeController)
Agent B: T020  (controller spec QrAttendanceController)
# Then T021 → T022 → T023 sequentially
```

---

## Implementation Strategy

### MVP First (US1 only — Admin QR Code Management)

1. Complete Phase 1 (Setup)
2. Complete Phase 2 (Foundational)
3. Complete Phase 3 US1 (admin endpoints + admin service tests)
4. **STOP and VALIDATE** — quickstart §5–§7 passes, all 13 admin unit tests pass
5. Admin-facing QR generation + management is fully usable

### Full Delivery

1. Setup + Foundational → ready
2. US1 → admin endpoints live, unit tested
3. US2 → employee check-in live, unit tested end-to-end via M06 delegation
4. Polish → controller specs, clarification recorded, package builds clean

### Single Developer (sequential)

T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008 → T009 → T010 → T011 → T012 → T013 → T014 → T015 → T016 → T017 → T018 → T019 → T020 → T021 → T022 → T023

---

## Notes

- **[P] tasks** = different files with no blocking dependency; safe to run in parallel
- **Tests** are mandatory (Constitution Principle V) — service-layer unit tests for all branching logic; controller specs are light-touch (decorator metadata assertions only)
- **`GoneException`** (HTTP 410) is a built-in NestJS exception from `@nestjs/common` — no filter changes needed
- **Do NOT run `update-agent-context.sh`** — per Constitution Principle I; the script edits `CLAUDE.md`. Diff against `origin/main` and revert if accidentally triggered (see quickstart §11)
- **No e2e tests at module level** — M32 owns those; the acceptance criteria requiring 4xx responses are validated by the service unit tests which exercise the same exception-throw paths
- **T013 and T016 edit the same file** (`qr-code.service.ts`) — complete T013 before starting T016; they are sequential by design
- **Commit after each checkpoint** (after Phase 2, after Phase 3, after Phase 4, after Phase 5) to keep the branch clean for PR review
