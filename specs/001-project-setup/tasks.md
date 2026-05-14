# Tasks: M01 — Project Setup & Monorepo Foundation

**Input**: `specs/001-project-setup/` (plan.md, spec.md, research.md, data-model.md, contracts/api.md)  
**Prerequisites**: None — greenfield

**Tests**: E2E test for health endpoint included (acceptance criteria requires it).

**Organization**: Tasks grouped into 4 independently testable user story increments after shared setup.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Parallelizable — different files, no incomplete dependencies
- **[US#]**: User story label for traceability

---

## User Stories (derived from spec acceptance criteria)

| ID | Goal | Independent Test |
|----|------|-----------------|
| US1 | Monorepo + shared packages boot | `pnpm install` and `pnpm build` complete with zero errors |
| US2 | NestJS common infrastructure | Response interceptor, logging, exception filter, Zod pipe all wired and responding correctly |
| US3 | Runnable NestJS API + health endpoint | `GET /api/v1/health` returns `{ status: true, message: "OK", data: { uptime, timestamp } }` |
| US4 | Next.js placeholder | `http://localhost:3000` renders a page |

---

## Phase 1: Setup (Root Monorepo Files)

**Purpose**: Create the workspace skeleton. Nothing can be installed or run without these.

- [X] T001 Create `turbo.json` with task pipeline (dev, build, lint, test, db:migrate, db:seed) per research.md §1
- [X] T002 Create `pnpm-workspace.yaml` with `apps/*` and `packages/*` globs
- [X] T003 Create root `package.json` with scripts (`dev`, `build`, `lint`, `test`, `db:migrate`, `db:seed`, `db:studio`) and `devDependencies` (turbo, typescript)
- [X] T004 [P] Create `.env.example` documenting all env vars (NODE_ENV, API_PORT, API_PREFIX, DATABASE_URL, REDIS_HOST, REDIS_PORT, plus commented JWT/storage vars)
- [X] T005 [P] Create `.gitignore` (node_modules, .env, dist, .next, coverage, prisma/generated)
- [X] T006 [P] Verify local PostgreSQL 16 is running on port 5432 and reachable via `DATABASE_URL` in `apps/api/.env`

**Checkpoint**: Root workspace files present. `pnpm-workspace.yaml` and `turbo.json` are syntactically valid.

---

## Phase 2: Foundational (Shared Packages)

**Purpose**: `@hrm/config` must exist before apps can extend its tsconfig. `@hrm/types` and `@hrm/dto` must exist before apps can import them.

**⚠️ CRITICAL**: No app (api or web) work can begin until this phase is complete.

- [X] T007 Create `packages/config/package.json` with name `@hrm/config` and `exports` for eslint, tsconfig, prettier paths
- [X] T008 Create `packages/config/tsconfig/base.json` (strict mode, ES2022, no emit, path aliases)
- [X] T009 [P] Create `packages/config/tsconfig/nestjs.json` extending base — adds `emitDecoratorMetadata: true`, `experimentalDecorators: true`
- [X] T010 [P] Create `packages/config/tsconfig/nextjs.json` extending base — adds Next.js-compatible settings
- [X] T011 [P] Create `packages/config/eslint/index.js` (shared ESLint config for TypeScript projects)
- [X] T012 [P] Create `packages/config/prettier/index.js` (shared Prettier config: single quotes, trailing commas, 2 spaces)
- [X] T013 Create `packages/types/package.json` with name `@hrm/types`, `main: "src/index.ts"`, and tsconfig extending `@hrm/config`
- [X] T014 [P] Create `packages/types/tsconfig.json` extending `@hrm/config/tsconfig/base`
- [X] T015 [P] Create `packages/types/src/api-response.ts` exporting `ApiResponse<T>`, `PaginationMeta` (`{ page, limit, total, totalPages }`), and `ApiErrorResponse` interfaces
- [X] T016 [P] Create `packages/types/src/index.ts` re-exporting from `./api-response`
- [X] T017 Create `packages/dto/package.json` with name `@hrm/dto`, `main: "src/index.ts"`, and `zod` as dependency
- [X] T018 [P] Create `packages/dto/tsconfig.json` extending `@hrm/config/tsconfig/base`
- [X] T019 [P] Create `packages/dto/src/index.ts` (empty barrel — modules add exports here)

**Checkpoint**: Run `pnpm install` — all workspace packages link without errors. `@hrm/types`, `@hrm/dto`, `@hrm/config` are resolvable.

---

## Phase 3: US1 — NestJS API Skeleton

**Goal**: NestJS app scaffolded with TypeScript config, environment validation, and Prisma connected to PostgreSQL.

**Independent Test**: `pnpm db:migrate` succeeds with local PostgreSQL running. API starts without crashing (`pnpm --filter @hrm/api dev`).

- [X] T020 [US1] Create `apps/api/package.json` with name `@hrm/api`, NestJS 10 dependencies (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/config`), Prisma, Zod, `cookie-parser`, and `workspace:*` refs to `@hrm/types`, `@hrm/dto`, `@hrm/config`
- [X] T021 [P] [US1] Create `apps/api/nest-cli.json` (sourceRoot: `src`, compiler: `tsc`)
- [X] T022 [P] [US1] Create `apps/api/tsconfig.json` extending `@hrm/config/tsconfig/nestjs` (no `paths` — workspace packages resolve via node_modules symlinks)
- [X] T023 [P] [US1] Create `apps/api/tsconfig.build.json` excluding `node_modules`, `test`, `dist`
- [X] T024 [US1] Create `apps/api/src/config/env.validation.ts` — Zod schema validating `NODE_ENV`, `API_PORT`, `API_PREFIX`, `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`; app must crash on missing `DATABASE_URL`
- [X] T025 [US1] Create `apps/api/src/config/config.module.ts` — `ConfigModule.forRoot()` using the Zod env schema from T024; export `ConfigService`
- [X] T026 [US1] Create `apps/api/src/prisma/prisma.service.ts` — extends `PrismaClient`, implements `OnModuleInit` (`$connect`) and `OnModuleDestroy` (`$disconnect`) per research.md §3
- [X] T027 [US1] Create `apps/api/src/prisma/prisma.module.ts` — `@Global()` module exporting `PrismaService`
- [X] T028 [P] [US1] Create `apps/api/prisma/schema.prisma` — generator (`prisma-client-js`), datasource (`postgresql`, `env("DATABASE_URL")`), conventions comment (UUID PKs, snake_case mapping, timestamps)

**Checkpoint**: `pnpm --filter @hrm/api exec prisma migrate dev --name init` runs without error with local PostgreSQL running. API imports `PrismaService` successfully.

---

## Phase 4: US2 — NestJS Common Infrastructure

**Goal**: `ResponseInterceptor`, `LoggingInterceptor`, `HttpExceptionFilter`, `ZodValidationPipe`, and supporting interfaces wired into a `CommonModule`.

**Independent Test**: Hitting any endpoint returns `{ status, message, data }` shape. Sending invalid input returns 422 with `{ status: false, message, errors: { field: [msg] } }`. Request logs appear in console.

- [X] T029 [P] [US2] Create `apps/api/src/common/interfaces/api-response.interface.ts` — re-export only: `export type { ApiResponse, PaginationMeta, ApiErrorResponse } from '@hrm/types'`. Do NOT redefine — `@hrm/types` is the single source of truth
- [X] T030 [P] [US2] Create `apps/api/src/common/interceptors/response.interceptor.ts` — wraps controller return in `{ status: true, message, data }`. If controller returns object with `message` field, use it; otherwise default to `"Operation successful"`. If return has `meta`, include at top level
- [X] T031 [P] [US2] Create `apps/api/src/common/interceptors/logging.interceptor.ts` — uses `tap()`, logs `METHOD PATH STATUS DURATIONms` via NestJS `Logger`. Error path logs with `logger.error()`. Never logs request body or headers (per research.md §4)
- [X] T032 [P] [US2] Create `apps/api/src/common/filters/http-exception.filter.ts` — catches `HttpException` and unhandled errors. Returns `{ status: false, message, errors? }`. 422 errors include `errors: Record<string, string[]>`. In production, unknown errors return generic message and log real error
- [X] T033 [P] [US2] Create `apps/api/src/common/pipes/zod-validation.pipe.ts` — `PipeTransform` accepting a `ZodSchema`. Uses `safeParse()`, maps errors to `Record<string, string[]>`, throws `UnprocessableEntityException` per research.md §2
- [X] T034 [P] [US2] Create `apps/api/src/common/decorators/api-response.decorator.ts` — `@ApiResponse()` metadata decorator (placeholder for Swagger integration in later modules)
- [X] T035 [US2] Create `apps/api/src/common/common.module.ts` — imports and provides `ResponseInterceptor`, `LoggingInterceptor`, `HttpExceptionFilter`; exports all

**Checkpoint**: Import `CommonModule` in a test module, make a request, verify response shape and console log. Send malformed body, verify 422 with field errors.

---

## Phase 5: US3 — App Bootstrap + Health Endpoint

**Goal**: Runnable NestJS app with global middleware, `GET /api/v1/health` returning correct shape, and an e2e test validating it.

**Independent Test**: `curl http://localhost:3001/api/v1/health` returns `{ "status": true, "message": "OK", "data": { "uptime": <number>, "timestamp": "<iso-string>" } }`.

- [X] T036 [US3] Create `apps/api/src/health/health.controller.ts` — `@Controller('health')`, `@Get()`, `@Public()`, returns `{ uptime: process.uptime(), timestamp: new Date().toISOString() }`. No DB queries.
- [X] T036b [US3] Create `apps/api/src/health/health.module.ts` — `@Module({ controllers: [HealthController] })` exported as `HealthModule`
- [X] T037 [US3] Create `apps/api/src/app.module.ts` — imports `ConfigModule`, `CommonModule`, `HealthModule` (PrismaModule deferred to M02 — no models in M01)
- [X] T038 [US3] Create `apps/api/src/main.ts` — bootstrap: `const configService = app.get(ConfigService)`, `setGlobalPrefix(configService.get('API_PREFIX'))`, `useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor())` (LoggingInterceptor first), `useGlobalFilters(new HttpExceptionFilter())`, `enableCors({ origin: true, credentials: true })`, `use(cookieParser())`, `listen(configService.get('API_PORT'))`. **No** `useGlobalPipes` — `ZodValidationPipe` is per-route only
- [X] T039 [P] [US3] Create `apps/api/test/jest-e2e.json` (moduleFileExtensions, transform, testRegex for e2e)
- [X] T040 [US3] Create `apps/api/test/app.e2e-spec.ts` — e2e test: bootstrap app, `GET /api/v1/health`, assert 200, assert `body.status === true`, assert `body.data.uptime` is a number, assert `body.data.timestamp` is an ISO string

**Checkpoint**: `pnpm --filter @hrm/api dev` starts on :3001. `curl http://localhost:3001/api/v1/health` returns expected JSON. `pnpm --filter @hrm/api test:e2e` passes.

---

## Phase 6: US4 — Next.js Placeholder

**Goal**: Next.js 15 app with App Router skeleton renders at `http://localhost:3000`. Importable from `@hrm/types` and `@hrm/dto`.

**Independent Test**: `pnpm --filter @hrm/web dev` starts on :3000. Browser shows a page. No TypeScript errors.

- [X] T041 [P] [US4] Create `apps/web/package.json` with name `@hrm/web`, `next@15`, `react@19`, `typescript`, `workspace:*` refs to `@hrm/types`, `@hrm/dto`, `@hrm/config`
- [X] T042 [P] [US4] Create `apps/web/tsconfig.json` extending `@hrm/config/tsconfig/nextjs`
- [X] T043 [P] [US4] Create `apps/web/next.config.ts` (minimal — `transpilePackages: ['@hrm/types', '@hrm/dto']`)
- [X] T044 [P] [US4] Create `apps/web/app/layout.tsx` — root layout with `<html>` and `<body>` tags, no locale yet (M18 adds i18n)
- [X] T045 [P] [US4] Create `apps/web/app/page.tsx` — minimal placeholder page ("HRM Platform — Coming Soon")

**Checkpoint**: `pnpm --filter @hrm/web dev` runs on :3000 with no errors. `import type { ApiResponse } from '@hrm/types'` resolves in web app.

---

## Phase 7: Polish & Validation

**Purpose**: Full monorepo validation against all acceptance criteria.

- [X] T046 Run `pnpm install` from root — verify zero errors and `pnpm-lock.yaml` generated
- [X] T047 [P] Run `pnpm build` — verify all packages and apps compile without TypeScript errors
- [X] T048 [P] Run `pnpm lint` — verify ESLint passes across all apps and packages
- [X] T049 Start local PostgreSQL then run `pnpm db:migrate` — verify Prisma connects and migration succeeds
- [X] T050 Run `pnpm db:studio` — verify Prisma Studio opens at :5555
- [X] T051 [P] Verify `@hrm/types` import resolves in both `apps/api` and `apps/web` (add test import, remove after)
- [X] T052 [P] Verify `@hrm/dto` import resolves in both `apps/api` and `apps/web`
- [X] T053 Run `pnpm dev` — verify both API (:3001) and web (:3000) start concurrently via Turborepo
- [X] T054 Verify `GET /api/v1/health` response shape matches contract in `contracts/api.md` exactly
- [X] T055 Update `docs/STATUS.md` — mark M01 as `complete` with today's date

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup)         → no dependencies — start immediately
Phase 2 (Foundational)  → depends on Phase 1 — BLOCKS Phase 3, 4, 5, 6
Phase 3 (US1)           → depends on Phase 2
Phase 4 (US2)           → depends on Phase 2 (parallel with Phase 3 possible)
Phase 5 (US3)           → depends on Phase 3 + Phase 4
Phase 6 (US4)           → depends on Phase 2 (fully parallel with Phase 3–5)
Phase 7 (Polish)        → depends on all prior phases
```

### Within Each Phase

- All `[P]` tasks within a phase can run in parallel
- Non-`[P]` tasks run sequentially per listed order

---

## Parallel Execution Examples

### Phase 2 — Shared Packages (after T007, T013, T017 create package.json files)

```
Launch in parallel:
  T008  packages/config/tsconfig/base.json
  T011  packages/config/eslint/index.js
  T012  packages/config/prettier/index.js
  — then —
  T009  packages/config/tsconfig/nestjs.json   (needs T008)
  T010  packages/config/tsconfig/nextjs.json   (needs T008)
  T014  packages/types/tsconfig.json
  T015  packages/types/src/api-response.ts
  T016  packages/types/src/index.ts
  T018  packages/dto/tsconfig.json
  T019  packages/dto/src/index.ts
```

### Phase 4 — Common Infrastructure (all parallel)

```
Launch all together:
  T029  api-response.interface.ts
  T030  response.interceptor.ts
  T031  logging.interceptor.ts
  T032  http-exception.filter.ts
  T033  zod-validation.pipe.ts
  T034  api-response.decorator.ts
  — then —
  T035  common.module.ts  (imports all above)
```

### Phase 6 — Next.js Placeholder (all parallel)

```
Launch all together:
  T041  apps/web/package.json
  T042  apps/web/tsconfig.json
  T043  apps/web/next.config.ts
  T044  apps/web/app/layout.tsx
  T045  apps/web/app/page.tsx
```

---

## Implementation Strategy

### MVP (US3 = minimal runnable API)

1. Complete Phase 1 (Setup) — 6 tasks
2. Complete Phase 2 (Foundational) — 13 tasks
3. Complete Phase 3 (US1: NestJS skeleton) — 9 tasks
4. Complete Phase 4 (US2: Common infrastructure) — 7 tasks
5. Complete Phase 5 (US3: Bootstrap + health) — 5 tasks
6. **STOP and VALIDATE**: `curl http://localhost:3001/api/v1/health` ✓

At this point all backend modules (M02–M17) can begin. US4 (Next.js) is only needed before M18.

### Incremental Delivery

- After Phase 5: Backend foundation complete → unblocks M02 (Auth)
- After Phase 6: Frontend foundation complete → unblocks M18 (Next.js Setup)
- After Phase 7: M01 officially complete → update `docs/STATUS.md`

---

## Notes

- `[P]` = different files, no dependency on incomplete tasks in same phase
- `workspace:*` must be used for all `@hrm/*` package references
- No `class-validator` or `class-transformer` — Zod only
- `PaginationMeta` uses `{ page, limit, total, totalPages }` — not `perPage`/`lastPage`
- `LoggingInterceptor` must be registered BEFORE `ResponseInterceptor` in `useGlobalInterceptors()`
- Do NOT log request body or headers in `LoggingInterceptor`
- `PrismaModule` must be `@Global()` so all future feature modules can inject `PrismaService`
