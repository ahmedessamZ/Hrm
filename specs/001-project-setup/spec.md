# M01 — Project Setup & Monorepo Foundation

**Status:** `complete`
**Layer:** infrastructure
**Depends on:** --
**Required by:** All other modules

---

## Spec Summary

Bootstrap the Turborepo monorepo with pnpm workspaces. Set up the NestJS API application, Next.js web placeholder, shared packages, Prisma ORM with PostgreSQL, and common NestJS infrastructure (response interceptor, exception filter, validation pipe). This module produces no business logic — it is pure scaffolding that every subsequent module builds on.

---

## Scope

### In scope

- Turborepo monorepo with pnpm workspaces (`turbo.json`, `pnpm-workspace.yaml`)
- `apps/api/` -- NestJS 10+ application with TypeScript strict mode
- `apps/web/` -- Next.js 15 placeholder (empty app with App Router skeleton; actual pages built in M18+)
- `packages/types/` -- shared TypeScript interfaces published as `@hrm/types`
- `packages/dto/` -- shared Zod validation schemas published as `@hrm/dto`
- `packages/config/` -- shared ESLint, TSConfig, Prettier configs published as `@hrm/config`
- Prisma setup in `apps/api/prisma/` targeting PostgreSQL (UUID default for all IDs)
- Base NestJS structure: `main.ts`, `app.module.ts`, `prisma.module.ts`, `prisma.service.ts`
- Common module: `ResponseInterceptor`, `HttpExceptionFilter`, per-route `ZodValidationPipe`
- Environment configuration (`.env.example`, `ConfigModule` with validation)
- PostgreSQL 16 + Redis 7 (local dev environment)
- Base `package.json` scripts: `dev`, `build`, `lint`, `test`, `db:migrate`, `db:seed`, `db:studio`

### Out of scope

- Business logic, domain models, or API endpoints (M02+)
- CI/CD pipeline or production deployment (deferred — no dedicated module)
- Next.js pages, layouts, or components (M18+)
- Authentication or authorization (M02, M03)

---

## Monorepo Structure

```
hrm/
├── turbo.json
├── pnpm-workspace.yaml
├── package.json                     # root scripts, devDependencies
├── .env.example
├── apps/
│   ├── api/                         # NestJS 10+
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/
│   │   │   │   ├── common.module.ts
│   │   │   │   ├── interceptors/
│   │   │   │   │   ├── response.interceptor.ts
│   │   │   │   │   └── logging.interceptor.ts
│   │   │   │   ├── filters/
│   │   │   │   │   └── http-exception.filter.ts
│   │   │   │   ├── pipes/
│   │   │   │   │   └── zod-validation.pipe.ts
│   │   │   │   ├── decorators/
│   │   │   │   │   └── api-response.decorator.ts
│   │   │   │   └── interfaces/
│   │   │   │       └── api-response.interface.ts
│   │   │   ├── prisma/
│   │   │   │   ├── prisma.module.ts
│   │   │   │   └── prisma.service.ts
│   │   │   └── config/
│   │   │       ├── config.module.ts
│   │   │       └── env.validation.ts
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   ├── test/
│   │   │   ├── app.e2e-spec.ts
│   │   │   └── jest-e2e.json
│   │   ├── nest-cli.json
│   │   ├── tsconfig.json
│   │   ├── tsconfig.build.json
│   │   └── package.json
│   └── web/                         # Next.js 15 placeholder
│       ├── app/
│       │   ├── layout.tsx
│       │   └── page.tsx
│       ├── next.config.ts
│       ├── tsconfig.json
│       └── package.json
└── packages/
    ├── types/                       # @hrm/types
    │   ├── src/
    │   │   └── index.ts
    │   ├── tsconfig.json
    │   └── package.json
    ├── dto/                         # @hrm/dto
    │   ├── src/
    │   │   └── index.ts
    │   ├── tsconfig.json
    │   └── package.json
    └── config/                      # @hrm/config
        ├── eslint/
        │   └── index.js
        ├── tsconfig/
        │   ├── base.json
        │   ├── nestjs.json
        │   └── nextjs.json
        ├── prettier/
        │   └── index.js
        └── package.json
```

---

## Configuration Files

### `turbo.json`

```jsonc
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "dev": {
      "cache": false,
      "persistent": true
    },
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**"]
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"]
    },
    "db:migrate": {
      "cache": false
    },
    "db:seed": {
      "cache": false
    }
  }
}
```

### `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### PostgreSQL (local)

Run PostgreSQL 16 locally on port 5432 using any tool you prefer. See `quickstart.md` for connection details.

---

## API Response Format

### Success Response

All successful API responses are wrapped by the `ResponseInterceptor`:

```json
{
  "status": true,
  "message": "Operation successful",
  "data": { ... }
}
```

For paginated responses:

```json
{
  "status": true,
  "message": "Operation successful",
  "data": [ ... ],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 20,
    "totalPages": 5
  }
}
```

### Error Response

All errors are caught by the `HttpExceptionFilter`:

```json
{
  "status": false,
  "message": "Validation failed",
  "errors": {
    "email": ["email must be a valid email address"],
    "password": ["password is required"]
  }
}
```

For non-validation errors, `errors` is omitted:

```json
{
  "status": false,
  "message": "Resource not found"
}
```

### HTTP Status Code Mapping

| Exception / Scenario       | HTTP Status |
|---------------------------|-------------|
| Validation error (Zod)    | 422         |
| Unauthorized              | 401         |
| Forbidden                 | 403         |
| Not found                 | 404         |
| Conflict                  | 409         |
| Rate limited              | 429         |
| Bad request (domain)      | 400         |
| Internal server error     | 500         |

---

## API Response Interface

```typescript
// apps/api/src/common/interfaces/api-response.interface.ts
// Re-exports from @hrm/types — single source of truth. Do NOT redefine here.

export type { ApiResponse, PaginationMeta, ApiErrorResponse } from '@hrm/types';
```

The canonical definitions live in `packages/types/src/api-response.ts`:

```typescript
export interface ApiResponse<T = any> {
  status: boolean;
  message: string;
  data: T | null;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiErrorResponse {
  status: boolean;
  message: string;
  errors?: Record<string, string[]>;
}
```

---

## Prisma Base Schema

```prisma
// apps/api/prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// Models will be added by subsequent modules.
// All models use UUID primary keys:
//   id String @id @db.Uuid
// All models include:
//   createdAt DateTime @default(now()) @map("created_at")
//   updatedAt DateTime @updatedAt @map("updated_at")
// Table names use snake_case via @@map("table_name")
```

---

## Environment Variables

```bash
# .env.example

# App
NODE_ENV=development
API_PORT=3001
API_PREFIX=api/v1

# Database
DATABASE_URL=postgresql://YOUR_PG_USER@127.0.0.1:5432/postgres

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT (added by M02)
# JWT_SECRET=
# JWT_ACCESS_EXPIRATION=15m
# JWT_REFRESH_EXPIRATION=7d

# File Storage (added by later modules)
# STORAGE_DRIVER=local
# S3_BUCKET=
# S3_REGION=
# S3_ACCESS_KEY=
# S3_SECRET_KEY=
```

> **Important**: The env file lives at `apps/api/.env` (not the monorepo root). Prisma and NestJS both read from the app directory. The root `.env` is not used.

### Env Validation (`apps/api/src/config/env.validation.ts`)

Uses `zod` to validate required environment variables at startup. The app must crash on boot if required vars are missing.

```typescript
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_PORT: z.coerce.number().default(3001),
  API_PREFIX: z.string().default('api/v1'),
  DATABASE_URL: z.string().url(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
});

export type EnvConfig = z.infer<typeof envSchema>;
```

---

## NestJS Main Entry Point

```typescript
// apps/api/src/main.ts

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Retrieve config from DI context (required in standalone bootstrap)
  const configService = app.get(ConfigService);

  // Global prefix: /api/v1
  app.setGlobalPrefix(configService.get('API_PREFIX'));

  // Global interceptors (LoggingInterceptor first — wraps outermost Observable)
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // CORS
  app.enableCors({ origin: true, credentials: true });

  // Cookie parser (needed for JWT cookies in M02)
  app.use(cookieParser());

  await app.listen(configService.get('API_PORT'));
}
// Note: ZodValidationPipe is NOT registered globally — it is injected per-route
// with a specific Zod schema: @Body(new ZodValidationPipe(mySchema))
```

---

## Common Module Files

### `ResponseInterceptor` (`apps/api/src/common/interceptors/response.interceptor.ts`)

Wraps all controller return values in `{ status: true, message, data }`. If the controller returns an object with a `message` property, use it; otherwise default to `"Operation successful"`. If the return value has a `meta` property (pagination), include it at the top level.

### `LoggingInterceptor` (`apps/api/src/common/interceptors/logging.interceptor.ts`)

Logs every incoming request and its response. Captures HTTP method, path, response status code, and request duration (ms). Logs at `INFO` level in development and production. No sensitive data (request body, headers, tokens) is logged.

### `HttpExceptionFilter` (`apps/api/src/common/filters/http-exception.filter.ts`)

Catches all `HttpException` instances and unhandled errors. Formats output as `{ status: false, message, errors? }`. For `422` validation errors, `errors` is a record of field names to arrays of error messages. For unknown errors in production, return a generic `"Internal server error"` message and log the real error.

### `ZodValidationPipe` (`apps/api/src/common/pipes/zod-validation.pipe.ts`)

Accepts a Zod schema. If validation fails, throws `UnprocessableEntityException` with field-level error messages formatted for the `HttpExceptionFilter`.

### `PrismaService` (`apps/api/src/prisma/prisma.service.ts`)

Extends `PrismaClient`, implements `OnModuleInit` and `OnModuleDestroy`. Calls `$connect()` on init and `$disconnect()` on destroy. Exported from `PrismaModule` as a global module.

---

## Shared Packages

### `@hrm/types` (`packages/types/`)

Exports TypeScript interfaces matching API response shapes. Starts empty; each module adds its types here.

```typescript
// packages/types/src/index.ts
export * from './api-response';
// Future: export * from './employee';
```

### `@hrm/dto` (`packages/dto/`)

Exports Zod schemas for request validation. Shared between frontend (form validation) and backend (pipe validation).

```typescript
// packages/dto/src/index.ts
// Future: export * from './auth';
```

### `@hrm/config` (`packages/config/`)

Shared ESLint, TSConfig, and Prettier configurations consumed by all apps and packages.

---

## Files to Create

```
# Root
turbo.json
pnpm-workspace.yaml
package.json
.env.example
.gitignore

# NestJS API
apps/api/package.json
apps/api/nest-cli.json
apps/api/tsconfig.json
apps/api/tsconfig.build.json
apps/api/src/main.ts
apps/api/src/app.module.ts
apps/api/src/common/common.module.ts
apps/api/src/common/interceptors/response.interceptor.ts
apps/api/src/common/interceptors/logging.interceptor.ts
apps/api/src/common/filters/http-exception.filter.ts
apps/api/src/common/pipes/zod-validation.pipe.ts
apps/api/src/common/decorators/api-response.decorator.ts
apps/api/src/common/interfaces/api-response.interface.ts
apps/api/src/prisma/prisma.module.ts
apps/api/src/prisma/prisma.service.ts
apps/api/src/config/config.module.ts
apps/api/src/config/env.validation.ts
apps/api/src/health/health.module.ts
apps/api/src/health/health.controller.ts
apps/api/prisma/schema.prisma
apps/api/test/app.e2e-spec.ts
apps/api/test/jest-e2e.json

# Next.js Placeholder
apps/web/package.json
apps/web/next.config.ts
apps/web/tsconfig.json
apps/web/app/layout.tsx
apps/web/app/page.tsx

# Shared Packages
packages/types/package.json
packages/types/tsconfig.json
packages/types/src/index.ts
packages/types/src/api-response.ts
packages/dto/package.json
packages/dto/tsconfig.json
packages/dto/src/index.ts
packages/config/package.json
packages/config/eslint/index.js
packages/config/tsconfig/base.json
packages/config/tsconfig/nestjs.json
packages/config/tsconfig/nextjs.json
packages/config/prettier/index.js
```

---

## Old Code Reference

The legacy project at `old-code/filament-hrm/` is a Laravel monolith. There is no equivalent module in the old code -- this is a brand-new monorepo setup. The old code is useful only for understanding the domain models and business logic in future modules.

---

## Acceptance Criteria

- [ ] `pnpm install` completes successfully from the monorepo root with zero errors
- [ ] `pnpm dev` starts both the NestJS API (port 3001) and Next.js app (port 3000) concurrently via Turborepo
- [ ] `pnpm build` compiles both apps and all packages without TypeScript errors
- [ ] `pnpm lint` runs ESLint across all apps and packages using shared config
- [ ] PostgreSQL is reachable on port 5432 and `pnpm db:migrate` runs without error
- [ ] `pnpm db:studio` opens Prisma Studio for database inspection
- [ ] `GET /api/v1/health` returns `{ status: true, message: "OK", data: { uptime: ..., timestamp: ... } }`
- [ ] The `LoggingInterceptor` logs method, path, status code, and duration for every request
- [ ] The `ResponseInterceptor` wraps all controller responses in `{ status, message, data }` format
- [ ] The `HttpExceptionFilter` catches all exceptions and returns `{ status: false, message, errors? }` format
- [ ] The `ZodValidationPipe` rejects invalid input and returns 422 with field-level errors
- [ ] The `PrismaService` connects on module init and disconnects on module destroy
- [ ] Environment variables are validated at startup; missing required vars cause a crash with a clear error
- [ ] `@hrm/types` is importable from both `apps/api` and `apps/web`
- [ ] `@hrm/dto` is importable from both `apps/api` and `apps/web`
- [ ] `@hrm/config` ESLint and TSConfig extend correctly in both apps
- [ ] TypeScript strict mode is enabled in all `tsconfig.json` files
- [ ] The `.env.example` file documents all required and optional environment variables
- [ ] The Next.js placeholder app renders a basic page at `http://localhost:3000`
- [ ] All Prisma models use UUID primary keys (`String @id @db.Uuid`)
- [ ] The NestJS app uses cookie-parser middleware (required for M02 JWT cookies)
- [ ] CORS is configured to allow credentials (`credentials: true`)

---

## Implementation Notes

- Use `pnpm` (not npm or yarn) as the package manager. Lock file is `pnpm-lock.yaml`.
- Turborepo handles task orchestration. Use `turbo dev` for parallel dev servers.
- The NestJS app runs on port 3001; Next.js on port 3000. No reverse proxy needed in dev.
- Prisma schema uses `@@map("snake_case")` for table names and `@map("snake_case")` for column names to follow PostgreSQL naming conventions while keeping TypeScript models in camelCase.
- The `ZodValidationPipe` is a custom pipe, not `class-validator`. Zod schemas from `@hrm/dto` are reused on both frontend and backend.
- Redis is provisioned now but not actively used until caching modules. It is available for session storage, queue jobs, or caching in future modules.

---

## Clarifications

### Session 2026-04-09

- Q: Pagination meta field names — spec `{ total, page, limit, totalPages }` vs CLAUDE.md `{ page, perPage, total, lastPage }` → A: Spec wins — use `{ page, limit, total, totalPages }`. CLAUDE.md updated to match.
- Q: Validation strategy — Zod `ZodValidationPipe` vs `class-validator` → A: Zod everywhere. Schemas from `@hrm/dto` shared between backend pipes and frontend forms. CLAUDE.md purged of all `class-validator`/`class-transformer` references.
- Q: Logging interceptor scope — include in M01 or defer? → A: Include in M01. Logs method, path, status code, and duration for every request.

### Analysis Remediations 2026-04-09

- I1: Removed `useGlobalPipes(new ZodValidationPipe())` from `main.ts` — `ZodValidationPipe` requires a ZodSchema constructor arg and is per-route only. Added explanatory note.
- I2: Added `health.module.ts` to Files to Create, source tree, plan.md inventory, and tasks.md (T036b).
- D1: `api-response.interface.ts` now re-exports from `@hrm/types` instead of redefining — single source of truth.
- I3: Added `const configService = app.get(ConfigService)` to `main.ts` snippet — DI context not available in standalone bootstrap.

---

## Log

| Date | Event | Notes |
|------|-------|-------|
| 2026-04-09 | Dev environment | Local PostgreSQL on port 5432. `apps/api/.env` is the env file (not repo root). DATABASE_URL uses `postgres` user + `postgres` database. |
| 2026-04-09 | turbo.json | No `globalDependencies` — env file is app-level, not root-level. |
