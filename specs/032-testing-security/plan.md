# Implementation Plan: M032 — Testing & Security

**Branch**: `032-testing-security` | **Date**: 2026-05-12 | **Spec**: `specs/032-testing-security/spec.md`
**Input**: Feature specification from `/specs/032-testing-security/spec.md`

---

## Summary

Adds comprehensive E2E test infrastructure plus security hardening. Backend: shared test helpers (auth, factory, cleanup, seeds, shape), test specs for all 12 resource modules + auth + RBAC + security, i18n key-parity unit spec, Helmet headers, `ALLOWED_ORIGINS`-driven CORS, auth-tier Throttler rate limits. No new database tables, no new API endpoints.

---

## Technical Context

**Language/Version**: TypeScript 5, Node.js 20 LTS
**Primary Dependencies**: Jest 29 + ts-jest, Supertest, `@nestjs/throttler` v6.5 (already installed), `helmet` (needs install), Prisma 5
**Storage**: Separate `hrm_test` PostgreSQL database via `.env.test`
**Testing**: Jest E2E (`test/jest-e2e.json` already exists), Jest unit (`jest` default config in `apps/api/`)
**Target Platform**: Linux/macOS (CI + local), Node.js process
**Project Type**: platform/cross-cutting — no new modules, pure test + security config
**Performance Goals**: Full test suite must complete under 5 minutes for CI
**Constraints**: Must not break the 4 existing E2E specs (`app.e2e-spec.ts`, `employee.e2e-spec.ts`, `analytics.e2e-spec.ts`, `profile.e2e-spec.ts`)

---

## Constitution Check

| Principle | Status | Notes |
|---|---|---|
| I — CLAUDE.md Integrity | ✅ Pass | No CLAUDE.md edits |
| II — Spec-Driven Development | ✅ Pass | Full speckit workflow followed |
| III — Module Scope Discipline | ✅ Pass | No new DB tables. `main.ts` edits are within M032's declared scope |
| IV — Architectural Conventions | ✅ Pass | Existing guards, pipes, interceptors, filters reused |
| V — Service-Layer Test Coverage | ✅ Satisfies | This module IS the test coverage layer |
| VI — Bilingual Platform | ✅ Pass | i18n round-trip tests + key-parity spec are explicit deliverables |

No violations — no Complexity Tracking entries required.

---

## Project Structure

```text
apps/api/
├── test/
│   ├── setup.ts                     # [NEW] global setup — runs prisma migrate deploy
│   ├── teardown.ts                  # [NEW] global teardown — disconnect prisma
│   ├── jest-setup.ts                # [NEW] per-file setup — app bootstrap utility
│   ├── helpers/
│   │   ├── seeds.ts                 # [NEW] hardcoded UUIDs (SEEDS.*)
│   │   ├── auth.helper.ts           # [NEW] loginAsAdmin / loginAsEmployee / loginAsAdminWithPermissions
│   │   ├── factory.helper.ts        # [NEW] createTest* using SEEDS IDs
│   │   ├── cleanup.helper.ts        # [NEW] truncateAllTables / seedMinimalData
│   │   └── shape.helper.ts          # [NEW] assertSuccessShape / assertErrorShape
│   ├── auth.e2e-spec.ts             # [NEW]
│   ├── rbac.e2e-spec.ts             # [NEW]
│   ├── employees.e2e-spec.ts        # [NEW]
│   ├── attendance.e2e-spec.ts       # [NEW]
│   ├── requests.e2e-spec.ts         # [NEW]
│   ├── assets.e2e-spec.ts           # [NEW]
│   ├── documents.e2e-spec.ts        # [NEW]
│   ├── holidays.e2e-spec.ts         # [NEW]
│   ├── medical-records.e2e-spec.ts  # [NEW]
│   ├── notifications.e2e-spec.ts    # [NEW]
│   ├── analytics.e2e-spec.ts        # [NEW — separate from existing analytics.e2e-spec.ts, renamed below]
│   ├── settings.e2e-spec.ts         # [NEW]
│   └── security.e2e-spec.ts         # [NEW] CORS, Helmet headers, rate limit, injection
│
├── src/
│   ├── i18n/
│   │   └── i18n-parity.spec.ts      # [NEW] unit spec — en vs ar key-set equality
│   ├── main.ts                      # [MODIFY] ALLOWED_ORIGINS CORS, Helmet, ValidationPipe note
│   └── config/
│       └── env.validation.ts        # [MODIFY] add ALLOWED_ORIGINS (optional, comma-separated)
│
└── .env.test                         # [NEW]

apps/api/  (package.json scripts)     # [MODIFY] add `test:e2e:full` script with globalSetup

apps/web/
└── lib/
    └── i18n-parity.test.ts           # [NEW] web message key-parity (runs under Node test runner)
```

---

## Research Findings

### R1 — Existing test infrastructure (gap analysis)

Four E2E specs already exist in `apps/api/test/`:
- `app.e2e-spec.ts` — health endpoint
- `employee.e2e-spec.ts` — employee CRUD (partial)
- `analytics.e2e-spec.ts` — analytics endpoints
- `profile.e2e-spec.ts` — employee profile endpoints

**Pattern in existing specs**: each file bootstraps its own `INestApplication` in `beforeAll`, creates test data with `randomUUID()`, cleans up in `afterAll`. No shared helpers. No SEEDS pattern. No `assertSuccessShape` assertions.

**Decision**: Do NOT modify the 4 existing specs (they test correctly, breaking them is wasteful). The new spec-required files are separate new files. Name them with a `_m032` suffix is unnecessary — they live alongside the existing ones. The new test files follow the SEEDS pattern and use shared helpers.

**Note**: The existing `analytics.e2e-spec.ts` covers analytics broadly; the new M032 analytics spec focuses on i18n round-trips and shape assertions not present in the existing spec. Both can coexist since Jest runs all `.e2e-spec.ts` files.

### R2 — Security gap analysis

| Item | Current State | M032 Action |
|---|---|---|
| CORS | `origin: true` (allows all) | Change to `ALLOWED_ORIGINS` env-driven |
| Helmet | Not installed | `pnpm add helmet` + configure in `main.ts` |
| Throttler | Installed, global `{ ttl: 60_000, limit: 100 }` | Add named `auth` tier `{ ttl: 60_000, limit: 5 }`, apply `@Throttle({ auth: ... })` on login, forgot-password, reset-password |
| ValidationPipe | Zod (`ZodValidationPipe`) already handles validation globally | Zod `.strip()` (default) handles `whitelist`, `transform`. No second ValidationPipe needed |
| SQL injection | Prisma parameterized queries — safe by default | Verify with test payloads in `security.e2e-spec.ts` |

### R3 — ALLOWED_ORIGINS

Add to `env.validation.ts`:
```ts
ALLOWED_ORIGINS: z.string().default(''),  // comma-separated; empty = block all non-null origins in prod
```

`main.ts` CORS callback: split on comma, trim, filter empty. In development (`NODE_ENV !== 'production'`), allow all origins if `ALLOWED_ORIGINS` is empty. In production, block if empty.

### R4 — Web i18n parity test location

Web `package.json` test script: `find lib -name '*.test.ts' -print0 | xargs -0 node --import tsx --test`

Spec says `apps/web/src/i18n-parity.spec.ts` — but web has no `src/` directory (Next.js App Router root layout). File must be `apps/web/lib/i18n-parity.test.ts` to be discovered by the existing test runner.

The file reads `apps/web/messages/en.json` and `apps/web/messages/ar.json` (paths relative to repo root). It uses Node's built-in `node:test` + `node:assert` (no Jest dependency needed — already run via `node --test`).

### R5 — PERMISSIONS constants (RBAC test scope)

59 constants across 15 groups in `apps/api/src/rbac/constants/permissions.ts`. Each RBAC permission test (`it()`) creates a temporary admin with exactly one permission, verifies access (200), then verifies denial (403). This means 59 × 2 = 118 individual assertions in `rbac.e2e-spec.ts`. The test helper `loginAsAdminWithPermissions(app, perms[])` must dynamically create a Role + assign it to a temporary Admin in `beforeEach`, then clean up in `afterEach`.

### R6 — GlobalSetup and test database

The existing `jest-e2e.json` has no `globalSetup`. Adding `globalSetup: './test/setup.ts'` ensures `prisma migrate deploy` runs once before any E2E file. `.env.test` sets `DATABASE_URL` to the test database. The test runner picks up `.env.test` via `dotenv` loaded in `setup.ts`.

The `jest-e2e.json` already configures `moduleNameMapper` for `@hrm/types` and `@hrm/dto` pointing to package sources — no changes needed there.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `AppModule` | `apps/api/src/app.module.ts` | Full NestJS application | All E2E test `beforeAll` bootstraps |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | DB access for test setup/teardown | cleanup.helper, factory.helper |
| `PERMISSIONS` | `apps/api/src/rbac/constants/permissions.ts` | All 59 permission constants | `rbac.e2e-spec.ts` — iterate via `Object.values(PERMISSIONS)` |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Error shape | Every app bootstrap in tests |
| `LoggingInterceptor` + `ResponseInterceptor` | `apps/api/src/common/interceptors/` | Response shape | Every app bootstrap in tests |
| `ThrottlerModule` | `apps/api/src/app.module.ts` | Rate limiting (modify config) | `security.e2e-spec.ts` |
| `jest-e2e.json` | `apps/api/test/jest-e2e.json` | E2E Jest config | Add `globalSetup`/`globalTeardown` |
| `envSchema` | `apps/api/src/config/env.validation.ts` | Env Zod schema | Add `ALLOWED_ORIGINS` |
| `en/ar i18n namespaces` (20 each) | `apps/api/src/i18n/{en,ar}/*.json` | Translation strings for parity test + round-trip assertions | `i18n-parity.spec.ts`, module E2E specs |
| `messages/en.json` + `messages/ar.json` | `apps/web/messages/` | Web translation strings for parity test | `apps/web/lib/i18n-parity.test.ts` |

---

## File Inventory

### Files to Create

```
apps/api/test/setup.ts
apps/api/test/teardown.ts
apps/api/test/jest-setup.ts
apps/api/test/helpers/seeds.ts
apps/api/test/helpers/auth.helper.ts
apps/api/test/helpers/factory.helper.ts
apps/api/test/helpers/cleanup.helper.ts
apps/api/test/helpers/shape.helper.ts
apps/api/test/auth.e2e-spec.ts
apps/api/test/rbac.e2e-spec.ts
apps/api/test/employees.e2e-spec.ts
apps/api/test/attendance.e2e-spec.ts
apps/api/test/requests.e2e-spec.ts
apps/api/test/assets.e2e-spec.ts
apps/api/test/documents.e2e-spec.ts
apps/api/test/holidays.e2e-spec.ts
apps/api/test/medical-records.e2e-spec.ts
apps/api/test/notifications.e2e-spec.ts
apps/api/test/settings.e2e-spec.ts
apps/api/test/security.e2e-spec.ts
apps/api/src/i18n/i18n-parity.spec.ts
apps/api/.env.test
apps/web/lib/i18n-parity.test.ts
```

### Files to Modify

```
apps/api/test/jest-e2e.json           — add globalSetup/globalTeardown pointing to setup.ts/teardown.ts
apps/api/src/main.ts                  — ALLOWED_ORIGINS CORS, Helmet
apps/api/src/config/env.validation.ts — add ALLOWED_ORIGINS field
apps/api/src/app.module.ts            — update ThrottlerModule config to add named 'auth' tier
apps/api/src/auth/controllers/        — add @Throttle({ auth: { limit: 5, ttl: 60000 } }) on login, forgot-password, reset-password endpoints
```

### Files to Delete

_(none)_

### Packages to Install

```
pnpm --filter api add helmet
```

---

## Key Implementation Notes

### AppBootstrap Helper (avoids boilerplate in every spec)

Each existing spec repeats 10+ lines of bootstrap code. The new spec provides a `createTestApp()` helper in `jest-setup.ts`:

```ts
// test/jest-setup.ts
export async function createTestApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.use(cookieParser());
  await app.init();
  const prisma = app.get(PrismaService);
  return { app, prisma };
}
```

### RBAC `loginAsAdminWithPermissions`

```ts
// test/helpers/auth.helper.ts
export async function loginAsAdminWithPermissions(
  app: INestApplication,
  prisma: PrismaService,
  permissions: string[],
): Promise<{ cookies: string[]; adminId: string; roleId: string }> {
  const adminId = generateId('uuid');
  const roleId = generateId('uuid');
  // create role → assign permissions → create admin → assign role
  // return { cookies, adminId, roleId } for cleanup in afterEach
}
```

### Throttler — named tiers

```ts
// app.module.ts — update ThrottlerModule config:
ThrottlerModule.forRoot([
  { name: 'global', ttl: 60_000, limit: 100 },
  { name: 'auth',   ttl: 60_000, limit: 5 },
])
```

Auth controller methods get `@Throttle({ auth: { limit: 5, ttl: 60_000 } })`.

### CORS

```ts
// main.ts — replace app.enableCors({ origin: true, ... }) with:
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',').map(s => s.trim()).filter(Boolean);

app.enableCors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      cb(null, true);
    } else {
      cb(new Error(`Origin ${origin} not allowed`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Lang'],
});
```

In `.env.test`, `ALLOWED_ORIGINS` is left empty (allows all) so E2E tests work without CORS rejection.

### Helmet

```ts
// main.ts — add after cookieParser:
import helmet from 'helmet';
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc:  ["'none'"],
      objectSrc:  ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: { maxAge: 63072000, includeSubDomains: true, preload: true },
}));
```

### Web i18n parity (Node test runner)

```ts
// apps/web/lib/i18n-parity.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';

const MESSAGES_DIR = path.resolve(process.cwd(), 'messages');
// Uses getKeys() — same deep-flatten as API parity spec
// Asserts en.json and ar.json have identical top-level key paths
```

---

## Clarifications

| # | Question | Decision |
|---|---|---|
| 1 | Spec says add `app.useGlobalPipes(new ValidationPipe({ whitelist: true, ... }))`. The codebase uses Zod + `ZodValidationPipe` globally. Do we add a second pipe? | No. Zod schemas in `@hrm/dto` already enforce whitelist and type coercion. Adding NestJS's class-validator-based `ValidationPipe` alongside Zod would create two competing validation layers. The `security.e2e-spec.ts` unknown-field rejection tests will be written against the Zod pipe. |
| 2 | The spec's existing analytics/employee E2E files overlap with new M032 spec files. | New spec files (`employees.e2e-spec.ts`, `analytics.e2e-spec.ts` etc.) are additive. Existing files are left unchanged. All files are discovered by `jest --config ./test/jest-e2e.json`. |
| 3 | Spec places web parity spec at `apps/web/src/i18n-parity.spec.ts`. Web has no `src/` dir and uses Node test runner (not Jest). | File placed at `apps/web/lib/i18n-parity.test.ts`. Uses `node:test` + `node:assert` (no Jest). Runs under `pnpm --filter web test`. |
| 4 | `ALLOWED_ORIGINS` is not yet in `env.validation.ts`. Should it be required or optional? | Optional, defaults to `''`. In production, an empty value means no cross-origin browser requests are allowed (server-to-server requests without Origin header still pass). This is the safe production default. Development uses `.env` with `ALLOWED_ORIGINS=http://localhost:3000`. |
