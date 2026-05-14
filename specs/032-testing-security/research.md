# Research: M032 — Testing & Security

## Decision Log

### D1 — Existing E2E specs are kept as-is
**Decision:** Do not modify the 4 existing E2E specs (`app.e2e-spec.ts`, `employee.e2e-spec.ts`, `analytics.e2e-spec.ts`, `profile.e2e-spec.ts`).
**Rationale:** They pass, cover real endpoints, and their cleanup approach (per-file setup/teardown with ephemeral data) is orthogonal to the new shared-helper approach. Modifying them adds risk with no feature benefit.
**Alternatives considered:** Merge all test files into new shared-helper style — rejected because it would break 4 working tests unnecessarily.

### D2 — No second ValidationPipe
**Decision:** Do not add `app.useGlobalPipes(new ValidationPipe({ whitelist: true, ... }))`. Use existing `ZodValidationPipe` which is already registered globally via `APP_PIPE` in `CommonModule`.
**Rationale:** The codebase uses Zod schemas from `@hrm/dto` for all input validation. Zod strips unknown fields by default, coerces types, and reports errors via the global filter. Adding NestJS's class-validator-based `ValidationPipe` would create two competing validation layers — one Zod-based and one decorator-based — on the same requests.
**Alternatives considered:** Replace Zod with class-validator DTOs — rejected (would require rewriting all DTOs in `packages/dto`).

### D3 — Web i18n parity: Node test runner, not Jest
**Decision:** Place web parity spec at `apps/web/lib/i18n-parity.test.ts`. Use `node:test` and `node:assert/strict` (Node 18+ built-in).
**Rationale:** `apps/web/package.json` test script is `find lib -name '*.test.ts' -print0 | xargs -0 node --import tsx --test`. There is no Jest configuration for the web app. The `src/` directory named in the spec does not exist in the Next.js App Router project layout.
**Alternatives considered:** Install Jest for web — rejected (adds toolchain complexity for one spec file; Node's built-in test runner is sufficient for a pure I/O parity check).

### D4 — ALLOWED_ORIGINS default: empty = allow all in development
**Decision:** `ALLOWED_ORIGINS` defaults to `''`. CORS callback: if `allowedOrigins.length === 0`, allow all origins (`cb(null, true)`). If non-empty, enforce the list.
**Rationale:** This preserves the current development experience (Postman, browser localhost) without breaking anything. In production, the env var must be set explicitly, and CI should lint for it.
**Alternatives considered:** Default to `http://localhost:3000` — rejected (breaks other ports, server-to-server calls, and different development setups).

### D5 — Helmet: install `helmet` npm package
**Decision:** `pnpm --filter api add helmet`.
**Rationale:** `helmet` is not in `apps/api/package.json`. It's the standard Express/NestJS security middleware for HTTP headers. No alternatives considered — the spec explicitly names it.

### D6 — Named Throttler tiers
**Decision:** Update `ThrottlerModule.forRoot` to use named tiers: `global` (100 req/min) and `auth` (5 req/min).
**Rationale:** The existing single-tier config `[{ ttl: 60_000, limit: 100 }]` becomes the `global` tier. Adding a named `auth` tier allows `@Throttle({ auth: { limit: 5, ttl: 60_000 } })` to override only on auth endpoints. NestJS Throttler v6 supports named guards natively.
**Alternatives considered:** Custom per-IP middleware — rejected (over-engineering; Throttler handles this correctly).

### D7 — RBAC test: temp admin per permission pair
**Decision:** For each PERMISSIONS constant, create a temporary Admin + Role in `beforeEach`, delete in `afterEach`. Use `IdGeneratorService` via direct import of `generateId()` (same pattern as seed scripts).
**Rationale:** 59 permissions × 2 (allow + deny) = 118 test cases. Each test needs an isolated admin to avoid permission bleed between tests. Using `beforeEach`/`afterEach` ensures clean state.
**Alternatives considered:** Create all 59 admins in `beforeAll` — rejected (harder to reason about, cleanup is more complex, order-dependent failures become possible).

### D8 — Hardcoded SEEDS UUIDs
**Decision:** `xxxxxxxx-0000-0000-0000-00000000000N` pattern per spec. The `globalSetup` seeds these into the test DB at the start of the run. `truncateAllTables` preserves them (or re-seeds after truncation if needed).
**Rationale:** Eliminates ID lookup round-trips between test cases. Pattern is instantly recognisable as test fixture data in DB queries.
**Alternatives considered:** Auto-generated IDs per test — rejected (leads to order-dependent tests; `SEEDS.employee.id` in assertions breaks when another test creates the employee first).

### D9 — `globalSetup` scope
**Decision:** `globalSetup` in `test/setup.ts` runs `prisma migrate deploy` against `DATABASE_URL` from `.env.test`, then calls `seedMinimalData(prisma)` once. Individual test files call `truncateAllTables` in `beforeEach` and re-seed their own data.
**Rationale:** Migrations only need to run once. Seeding minimal data (admin, dept, position with SEEDS IDs) in global setup ensures every spec can log in and reference known IDs immediately.
**Alternatives considered:** Each spec file runs migrations — rejected (slow, ~10s per file).
