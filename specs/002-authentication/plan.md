# Implementation Plan: M02 — Authentication System

**Branch**: `002-authentication` | **Date**: 2026-04-09 | **Spec**: `specs/002-authentication/spec.md`
**Input**: Feature specification from `/specs/002-authentication/spec.md`

---

## Summary

JWT-based dual-context authentication (Admin + Employee) using NestJS + Passport. Access tokens (15 min) and refresh tokens (7 days) delivered as httpOnly cookies. Refresh tokens are stored hashed in PostgreSQL, rotated on each use, with replay-attack detection. Employee context includes forgot-password / reset-password flows via nodemailer SMTP. A nightly cron job cleans expired tokens.

---

## Technical Context

**Language/Version**: TypeScript (Node.js 20+), strict mode  
**Primary Dependencies**: NestJS 10+, `@nestjs/passport`, `passport-jwt`, `@nestjs/jwt`, `@nestjs/throttler`, `@nestjs/schedule`, `nodemailer`, `bcryptjs`, Prisma 5+, Zod  
**Storage**: PostgreSQL via Prisma ORM — tables: `refresh_tokens`, `password_reset_tokens`, `admins` (stub), `employees` (stub)  
**Testing**: Jest (unit) + supertest (e2e)  
**Target Platform**: Linux server (Dockerised Node process)  
**Project Type**: REST API (NestJS monorepo app under `apps/api`)  
**Performance Goals**: <200ms p95 on auth endpoints  
**Constraints**: httpOnly cookies only (no JWT in localStorage/response body), bcrypt cost factor = 12, cookie `Secure` flag conditional on `NODE_ENV === 'production'`  
**Scale/Scope**: Single deployment per client (PaaS model, no multi-tenancy)

---

## Constitution Check

*Constitution file (`/.specify/memory/constitution.md`) is still the generic template — no project-specific gates are defined. No gate violations to evaluate. Proceeding.*

---

## Project Structure

### Documentation (this feature)

```text
specs/002-authentication/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── auth-api.md
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code

```text
apps/api/src/
└── auth/
    ├── auth.module.ts
    ├── controllers/
    │   ├── admin-auth.controller.ts    # POST /admin/login
    │   ├── employee-auth.controller.ts # POST /employee/login, forgot-password, reset-password
    │   └── auth.controller.ts          # POST /refresh, POST /logout, GET /me
    ├── services/
    │   ├── auth.service.ts             # login logic, credential validation
    │   ├── token.service.ts            # JWT sign/verify, refresh token CRUD
    │   ├── password-reset.service.ts   # forgot/reset password logic + email
    │   └── token-cleanup.service.ts    # @Cron nightly cleanup
    ├── strategies/
    │   └── jwt.strategy.ts             # Passport JWT — cookie + header extraction
    ├── guards/
    │   └── jwt-auth.guard.ts           # extends AuthGuard('jwt')
    ├── decorators/
    │   ├── current-user.decorator.ts   # @CurrentUser() param decorator
    │   └── public.decorator.ts         # @Public() to skip JwtAuthGuard
    └── interfaces/
        ├── jwt-payload.interface.ts
        └── auth-user.interface.ts

apps/api/prisma/
└── schema.prisma            # Add Admin, Employee, RefreshToken, PasswordResetToken models

apps/api/prisma/migrations/
└── <timestamp>_add_auth_tables/
    └── migration.sql

apps/api/prisma/
└── seed.ts                  # Upsert initial admin from SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD

packages/dto/src/
└── auth/
    ├── admin-login.schema.ts
    ├── employee-login.schema.ts
    ├── forgot-password.schema.ts
    ├── reset-password.schema.ts
    └── index.ts

packages/dto/src/
└── index.ts                  # Add: export * from './auth';

tests/
└── apps/api/
    └── auth/
        ├── admin-auth.e2e-spec.ts
        ├── employee-auth.e2e-spec.ts
        ├── refresh.e2e-spec.ts
        └── password-reset.e2e-spec.ts
```

**Structure Decision**: Single NestJS app under `apps/api`. Auth module follows the structure defined in the spec. Shared Zod schemas live in `packages/dto/src/auth/` and are consumed by the NestJS validation pipe and (in future) by Next.js forms.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Zod schema → NestJS pipe with 422 error shape | All auth controllers for request body validation |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps HttpException + unknown errors to `{ status, message, errors }` shape | Auth error responses (401, 403, 422, 429) handled automatically |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps controller return in `{ status: true, message, data }` | All auth controller responses wrapped automatically |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Typed Prisma client, lifecycle hooks | `TokenService`, `AuthService`, `PasswordResetService`, `TokenCleanupService` |
| `PrismaModule` | `apps/api/src/prisma/prisma.module.ts` | Exports `PrismaService` globally | Must be imported in `AppModule` (M02 first task) |
| `envSchema` | `apps/api/src/config/env.validation.ts` | Zod env validation — extend with JWT/SMTP vars | New env vars (`JWT_SECRET`, `SMTP_*`, etc.) added here |
| `ApiResponse` type | `packages/types/src/api-response.ts` | TypeScript response shape | Controller return type annotations |

---

## File Inventory

### Files to Create

- `apps/api/src/auth/auth.module.ts` — NestJS auth module wiring
- `apps/api/src/auth/controllers/admin-auth.controller.ts` — Admin login
- `apps/api/src/auth/controllers/employee-auth.controller.ts` — Employee login, forgot/reset password
- `apps/api/src/auth/controllers/auth.controller.ts` — Refresh, logout, me
- `apps/api/src/auth/services/auth.service.ts` — Credential validation, login orchestration
- `apps/api/src/auth/services/token.service.ts` — JWT sign/verify, refresh token DB ops
- `apps/api/src/auth/services/password-reset.service.ts` — Reset flow + nodemailer
- `apps/api/src/auth/services/token-cleanup.service.ts` — Nightly cron
- `apps/api/src/auth/strategies/jwt.strategy.ts` — Passport JWT strategy
- `apps/api/src/auth/guards/jwt-auth.guard.ts` — AuthGuard('jwt') extension
- `apps/api/src/auth/decorators/current-user.decorator.ts` — @CurrentUser() param decorator
- `apps/api/src/auth/decorators/public.decorator.ts` — @Public() metadata decorator
- `apps/api/src/auth/interfaces/jwt-payload.interface.ts` — JwtPayload type
- `apps/api/src/auth/interfaces/auth-user.interface.ts` — AuthUser type (req.user shape)
- `packages/dto/src/auth/admin-login.schema.ts` — Zod schema
- `packages/dto/src/auth/employee-login.schema.ts` — Zod schema
- `packages/dto/src/auth/forgot-password.schema.ts` — Zod schema
- `packages/dto/src/auth/reset-password.schema.ts` — Zod schema
- `packages/dto/src/auth/index.ts` — barrel export
- `apps/api/prisma/seed.ts` — Initial admin upsert from env vars
- `apps/api/prisma/migrations/<timestamp>_add_auth_tables/migration.sql` — Generated by Prisma
- `specs/002-authentication/research.md` — Phase 0 research
- `specs/002-authentication/data-model.md` — Phase 1 data model
- `specs/002-authentication/contracts/auth-api.md` — API contracts
- `specs/002-authentication/quickstart.md` — Developer quickstart

### Files to Modify

- `apps/api/src/app.module.ts` — Add `PrismaModule`, `AuthModule`, `ThrottlerModule.forRoot()`, `ScheduleModule.forRoot()`, `APP_GUARD: ThrottlerGuard`
- `apps/api/src/main.ts` — Add `app.use(cookieParser())` — required for `req.cookies` to be populated
- `apps/api/src/config/env.validation.ts` — Add `JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `SMTP_HOST`, `SMTP_PORT` (z.coerce.number), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `FRONTEND_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- `apps/api/prisma/schema.prisma` — Add `Admin`, `Employee`, `RefreshToken` (selector+tokenHash), `PasswordResetToken` (email @unique, tokenHash @unique) models
- `packages/dto/src/index.ts` — Add `export * from './auth';`
- `apps/api/package.json` — Add deps: `@nestjs/passport`, `passport`, `passport-jwt`, `@nestjs/jwt`, `@nestjs/throttler`, `@nestjs/schedule`, `nodemailer`, `bcryptjs`, `nanoid`, `cookie-parser` + types

### Files to Delete

*(none)*

---

## Complexity Tracking

*(No constitution violations — no justification needed)*
