# Tasks: M032 — Testing & Security

**Input**: Design documents from `/specs/032-testing-security/`
**Branch**: `032-testing-security`

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to
- `[X]` = complete · `[ ]` = pending

---

## Phase 1: Setup

**Purpose**: Install missing packages, create test environment config, update Jest E2E config.

- [X] T001 Install `helmet` package — run `pnpm --filter api add helmet` in `apps/api/`
- [X] T002 [P] Create `apps/api/.env.test` — `DATABASE_URL` pointing to `hrm_test`, `JWT_SECRET`, `NODE_ENV=test`, `ALLOWED_ORIGINS=`, all required vars with defaults
- [X] T003 [P] Update `apps/api/test/jest-e2e.json` — add `"globalSetup": "./setup.ts"`, `"globalTeardown": "./teardown.ts"`, `"testTimeout": 30000`; preserve existing `moduleNameMapper` and `transform`

---

## Phase 2: Foundational — Shared Test Helpers

**Purpose**: Shared infrastructure all test specs depend on. MUST complete before any spec file is written.

**⚠️ CRITICAL**: All E2E spec files import from these helpers. Complete this phase entirely before Phase 3+.

- [X] T004 Create `apps/api/test/helpers/seeds.ts` — export `SEEDS` constant with hardcoded UUIDs: `admin: { id: 'aaaaaaaa-0000-0000-0000-000000000001', email, password }`, `employee`, `department`, `position`, `asset`
- [X] T005 [P] Create `apps/api/test/helpers/shape.helper.ts` — export `assertSuccessShape(body)` (expects `{ status: true, message, data: defined }`) and `assertErrorShape(body, expectErrors?)` (expects `{ status: false, message }`, optionally asserts `errors` object present)
- [X] T006 [P] Create `apps/api/test/jest-setup.ts` — export `async function createTestApp(): Promise<{ app: INestApplication; prisma: PrismaService }>` that bootstraps `AppModule` with global prefix, interceptors, filter, and `cookieParser`
- [X] T007 Create `apps/api/test/helpers/auth.helper.ts` — export `loginAsAdmin(app)`, `loginAsEmployee(app)`, `loginAsAdminWithPermissions(app, prisma, permissionKeys[])` (creates temp Role + Permission links + Admin, returns `{ cookies, adminId, roleId }`), and `cleanupTempAdmin(prisma, adminId, roleId)`
- [X] T008 Create `apps/api/test/helpers/factory.helper.ts` — export `seedMinimalFixtures(prisma)` that upserts SEEDS admin/dept/position/employee using `bcrypt.hash`; export `createTestAttendance`, `createTestAsset`, `createTestFolder`, `createTestDocument`, `createTestHoliday`, `createTestMedicalRecord`, `createTestNotification`
- [X] T009 Create `apps/api/test/helpers/cleanup.helper.ts` — export `truncateAllTables(prisma)` that deletes in FK-safe order (refresh_tokens → attendance → requests → assets → documents → files → employees → etc.), preserving Permission/system Role rows; export `reseedFixtures(prisma)` calling `seedMinimalFixtures`
- [X] T010 Create `apps/api/test/setup.ts` — global Jest setup; loads `.env.test` via `dotenv.config`; runs `prisma migrate deploy` via `child_process.execSync`; seeds `DEFAULT_PERMISSIONS` via `permission.upsert`; calls `seedMinimalFixtures`; disconnects `PrismaClient`
- [X] T011 Create `apps/api/test/teardown.ts` — global Jest teardown; creates `PrismaClient`, calls `truncateAllTables`, disconnects

**Checkpoint**: Run `pnpm --filter api test:e2e -- --testPathPattern="app"` against the existing health spec — must still pass before proceeding.

---

## Phase 3: User Story 1 — Security Hardening + Security Tests (Priority: P1)

**Goal**: All security config (CORS, Helmet, Throttler) is in place and verified by `security.e2e-spec.ts`.

**Independent Test**: `pnpm --filter api test:e2e -- --testPathPattern="security"` — all CORS, header, and rate-limit assertions pass.

- [X] T012 [US1] Update `apps/api/src/config/env.validation.ts` — add `ALLOWED_ORIGINS: z.string().default('')` to `envSchema` and `EnvConfig` type
- [X] T013 [US1] Update `apps/api/src/app.module.ts` — replace single-tier `ThrottlerModule.forRoot` with named tiers: `[{ name: 'global', ttl: 60_000, limit: 100 }, { name: 'auth', ttl: 60_000, limit: 5 }]`
- [X] T014 [US1] Update `apps/api/src/main.ts` — add `import helmet from 'helmet'` with strict CSP/HSTS/referrer config; replace `app.enableCors({ origin: true })` with origin callback that reads `ALLOWED_ORIGINS` env var (empty = allow all, non-empty = enforce list); add `allowedHeaders` array
- [X] T015 [US1] Update `@Throttle` decorators in `apps/api/src/auth/controllers/admin-auth.controller.ts` and `employee-auth.controller.ts` — change `{ default: { ... } }` to `{ auth: { limit: 5, ttl: 60_000 } }` on login, forgot-password, reset-password; also update `auth.controller.ts` (refresh) and other controllers using `default` tier to `global`
- [X] T016 [US1] Create `apps/api/test/security.e2e-spec.ts` — tests: (1) Helmet headers on GET /health — `x-content-type-options: nosniff`, `strict-transport-security`, `referrer-policy`, no `x-powered-by`; (2) CORS — any-origin allowed when `ALLOWED_ORIGINS` is empty; (3) Rate limiting — 6 POSTs to admin login returns 429; (4) SQL injection — malicious `search='; DROP TABLE employees; --` returns 200

---

## Phase 4: User Story 2 — Auth E2E Tests (Priority: P2)

**Goal**: All 14 auth test cases pass. Bilingual assertions (en + ar) on login success and invalid-credentials paths.

**Independent Test**: `pnpm --filter api test:e2e -- --testPathPattern="auth.e2e"` — all auth tests green.

- [X] T017 [US2] Create `apps/api/test/auth.e2e-spec.ts` — implement all 14 test cases: admin login success (cookies set + shape), admin login wrong password (401), admin login non-existent email (401), employee login success, suspended employee login (403), token refresh success (new cookies), token refresh invalid (401), logout clears cookies, no-token → 401, tampered JWT → 401, forgot-password valid email (201), reset-password valid token (201), reset-password expired token (422), login throttle after 5 attempts (429); plus bilingual round-trips reading `apps/api/src/i18n/{en,ar}/auth.json`

---

## Phase 5: User Story 3 — RBAC Tests (Priority: P3)

**Goal**: One `it()` per `PERMISSIONS.*` constant (allow + deny) plus guard tests.

**Independent Test**: `pnpm --filter api test:e2e -- --testPathPattern="rbac"` — all permission + guard tests pass.

- [X] T018 [US3] Create `apps/api/test/rbac.e2e-spec.ts` — **section (a)** iterate `Object.entries(PERMISSIONS)`, for each: create temp admin with permission → assert endpoint NOT 403/401; create temp admin with no permissions → assert GET endpoint returns 403; cleanup in `afterEach`; **section (b) Guard Tests**: AdminGuard (employee JWT → 403, no token → 401), EmployeeGuard (admin JWT → 403, no token → 401), JwtAuthGuard (tampered signature → 401)

---

## Phase 6: User Story 4 — Module CRUD E2E Tests (Priority: P4)

**Goal**: All 10 module spec files pass covering CRUD, validation (422 with `errors`), and one Arabic round-trip per module.

**Independent Test**: Each file runs independently. All 10 must pass.

**All tasks in this phase can run in parallel (different files).**

- [X] T019 [P] [US4] Create `apps/api/test/employees.e2e-spec.ts` — list/search (200), Arabic `list_retrieved` message, detail (200), not-found Arabic `not_found` (404), create valid (201), create missing fields (422 + errors), duplicate email (422), update (200), soft delete (200), employee own profile (200), employee update allowed fields (200)
- [X] T020 [P] [US4] Create `apps/api/test/attendance.e2e-spec.ts` — admin list (200 + Arabic message), create manual (201), check-in (201), double check-in (400), check-out (200), check-out no session (400), get duration (200), get monthly stats (200)
- [X] T021 [P] [US4] Create `apps/api/test/requests.e2e-spec.ts` — seed `VacationType` in `beforeAll`; list vacation types (200), submit vacation (201 + Arabic `request_submitted`), submit missing fields (422 + errors), list own requests (200), admin list requests (200), get balance (200 + Arabic `balance_retrieved`), cancel non-existent → 404
- [X] T022 [P] [US4] Create `apps/api/test/assets.e2e-spec.ts` — list (200 + Arabic `list_retrieved`), create (201), duplicate serial (422), assign (200), delete available (200), employee own assets (200)
- [X] T023 [P] [US4] Create `apps/api/test/documents.e2e-spec.ts` — create folder (201), create nested folder (201), get folders (200), delete empty folder (204), employee own docs (200 + Arabic message)
- [X] T024 [P] [US4] Create `apps/api/test/holidays.e2e-spec.ts` — create (201), list by year (200 + Arabic `list_retrieved`), update (200), delete (200), employee upcoming (200)
- [X] T025 [P] [US4] Create `apps/api/test/medical-records.e2e-spec.ts` — create (201 + Arabic `created`), duplicate → 422, update (200), delete (200)
- [X] T026 [P] [US4] Create `apps/api/test/notifications.e2e-spec.ts` — broadcast all (201), broadcast department (201), employee list (200 + Arabic `list_retrieved`), unread count (200), mark all read (200)
- [X] T027 [P] [US4] Create `apps/api/test/analytics-new.e2e-spec.ts` — admin overview (200 + expected fields), Arabic `overview_retrieved` message, zero-data defaults (200), employee dashboard (200)
- [X] T028 [P] [US4] Create `apps/api/test/settings.e2e-spec.ts` — get all settings (200 + Arabic `retrieved`), update company name (200 + assert change), restore name (200), public settings endpoint (200, no auth)

---

## Phase 7: User Story 5 — i18n Parity Tests (Priority: P5)

**Goal**: `pnpm --filter api test` and `pnpm --filter web test` both fail with descriptive messages when any key is missing from either language file; pass when key sets are identical.

**Independent Test**: `pnpm --filter api test -- --testPathPattern="i18n-parity"` → passes for all 20 namespaces. `pnpm --filter web test` → parity test passes.

- [X] T029 [US5] Create `apps/api/src/i18n/i18n-parity.spec.ts` — Jest unit spec; `getKeys(obj, prefix)` deep-flattener; `describe('i18n key parity (en vs ar)')` with `test.each(namespaces)` reading `en/*.json` vs `ar/*.json`; on mismatch throws `Error('MISSING in ar/<ns>.json: [list]')` or `Error('EXTRA in ar/<ns>.json: [list]')`; namespace list auto-derived from `fs.readdirSync(path.join(I18N_DIR, 'en'))`
- [X] T030 [P] [US5] Create `apps/web/lib/i18n-parity.test.ts` — Node built-in test runner (`import { describe, it } from 'node:test'; import assert from 'node:assert/strict'`); reads `messages/en.json` and `messages/ar.json`; same `getKeys` deep-flattener; `assert.fail('MISSING in ar.json: [list]')` on mismatch

---

## Phase 8: Polish

- [X] T031 Update `docs/STATUS.md` — change M032 from `not-started` to `complete`, set date 2026-05-12

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (T001–T003):  Setup — independent, run first
Phase 2 (T004–T011):  Foundational helpers — depends on Phase 1; ALL spec files depend on Phase 2
Phase 3 (T012–T016):  US1 Security — depends on Phase 1 (helmet installed, .env.test exists)
Phase 4 (T017):       US2 Auth — depends on Phase 2 (helpers)
Phase 5 (T018):       US3 RBAC — depends on Phase 2 (helpers, PERMISSIONS import)
Phase 6 (T019–T028):  US4 Modules — depends on Phase 2 (helpers)
Phase 7 (T029–T030):  US5 i18n parity — independent of Phase 2 (no app bootstrap)
Phase 8 (T031):       Polish — after all above
```

### Within Phase 2 (strict order)

```
T004 (seeds.ts)  →  T005 (shape.helper.ts) [parallel]
                 →  T006 (jest-setup.ts)    [parallel]
T004             →  T007 (auth.helper.ts)
T004             →  T008 (factory.helper.ts)
T004 + T008      →  T009 (cleanup.helper.ts)
T009             →  T010 (setup.ts)
                     T011 (teardown.ts)      [parallel with T010]
```

### Within Phase 3 (strict order)

```
T012 (env ALLOWED_ORIGINS) → T014 (main.ts CORS update reads ALLOWED_ORIGINS)
T013 (Throttler named tiers) → T015 (@Throttle decorators on auth endpoints)
T014 + T015 → T016 (security.e2e-spec.ts verifies both)
```

### Parallel Opportunities

```
# Phase 1 — run all together:
T001  install helmet
T002  .env.test
T003  jest-e2e.json

# Phase 2 — partial parallel:
T005  shape.helper.ts  \
T006  jest-setup.ts     > parallel after T004
T007  auth.helper.ts   /

# Phase 3:
T012  env.validation.ts  \
T013  app.module.ts       > parallel
T014  main.ts (depends on T012 for ALLOWED_ORIGINS type) — after T012

# Phase 6 — all 10 spec files are fully parallel:
T019–T028  all independent files, no shared state
```

---

## Implementation Strategy

### MVP (minimum to unblock PR)
1. Phase 1 (T001–T003) — environment
2. Phase 2 (T004–T011) — helpers
3. Phase 3 (T012–T016) — security hardening (needed for production readiness)
4. Phase 4 (T017) — auth tests (highest-risk flows)

### Full Delivery
5. Phase 5 (T018) — RBAC
6. Phase 6 (T019–T028) — module CRUD tests (all parallel)
7. Phase 7 (T029–T030) — i18n parity
8. Phase 8 (T031) — status update

### Validation Checkpoints

After Phase 2: `pnpm --filter api test:e2e -- --testPathPattern="app"` — existing health test still passes.
After Phase 3: `pnpm --filter api test:e2e -- --testPathPattern="security"` — all security assertions pass.
After Phase 4: `pnpm --filter api test:e2e -- --testPathPattern="auth.e2e"` — 14 auth tests pass.
After Phase 5: `pnpm --filter api test:e2e -- --testPathPattern="rbac"` — all permission + guard tests pass.
After Phase 6: `pnpm --filter api test:e2e` — all 10 module specs + existing 4 specs pass.
After Phase 7: `pnpm --filter api test -- --testPathPattern="i18n-parity"` and `pnpm --filter web test` — both parity tests pass.
