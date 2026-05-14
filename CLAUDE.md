# Claude Instructions — HRM PaaS Platform

This is a **PaaS HRM platform** — each client gets their own deployment (separate DB, container, server). There is no multi-tenancy in the application. A future separate project will handle client management and subscriptions.

---

> **🌐 BILINGUAL PLATFORM — read this before writing any code.**
>
> This product ships in **English (`en`) AND Arabic (`ar`)** from day one — Arabic is a first-class language, not a translation afterthought. Constitution Principle VI (NON-NEGOTIABLE) governs this:
>
> - **Never write a hardcoded English string** in a controller, service, component, or test that will reach a user. Use `messageKey` on the API and `useTranslations()` on the web — see "i18n (Arabic + English)" below.
> - **Never use physical CSS** (`ml-`, `mr-`, `pl-`, `pr-`) — only logical (`ms-`, `me-`, `ps-`, `pe-`). Arabic is RTL.
> - **Every new module MUST add BOTH `apps/api/src/i18n/en/<module>.json` AND `apps/api/src/i18n/ar/<module>.json` in the same PR.** Same key set. CI rejects missing keys.
> - **Every spec touching user-facing text MUST include an acceptance criterion that asserts the response in `Accept-Language: ar` is Arabic.** Not optional.
>
> If you forget this, `/speckit-analyze` will (and should) flag it CRITICAL.

---

## Monorepo Layout

```
hrm-platform/
├── apps/
│   ├── api/          ← NestJS + Prisma + PostgreSQL (backend API)
│   └── web/          ← Next.js 15 App Router (HR Dashboard + Employee Portal)
├── packages/
│   ├── types/        ← Shared TypeScript types (API shapes)
│   ├── dto/          ← Shared Zod validation schemas
│   └── config/       ← Shared ESLint, TSConfig, Prettier
├── old-code/         ← READ-ONLY reference (legacy Filament HRM app)
├── specs/            ← Speckit module specifications (001-033)
└── docs/             ← Architecture, database, status documentation
```

### Tooling

- **Turborepo** for monorepo orchestration
- **pnpm** workspaces for package management
- **TypeScript** strict mode everywhere

### `old-code/` — Reference Only

The `old-code/filament-hrm/` directory contains the previous Laravel + Filament implementation. It is the **single source of truth** for feature logic, user flows, and domain knowledge when implementing new modules. **Never modify or delete it.**

---

## Backend Conventions (NestJS)

### Architecture: Controller → DTO → Service → Prisma

- **Controllers**: thin — validate via DTO pipes, call service, return response. No business logic.
- **DTOs**: Zod schemas from `@hrm/dto` for input validation. Separate Create/Update schemas per entity.
- **Services**: `@Injectable()` — orchestrate use cases, call Prisma, use transactions for multi-write.
- **Prisma**: Direct Prisma Client usage in services. No repository layer — Prisma IS the data access layer.
- **Response**: Global interceptor wraps all responses in `{ status: true, message, data }`.
- **Errors**: Global exception filter maps exceptions to `{ status: false, message, errors }`.

### Module Structure (each feature)

Every feature module lives at the **top level** of `apps/api/src/<feature>/` — there is no `src/modules/` wrapper. Subfolders are created on demand, not by mandate:

```
src/<feature>/
├── <feature>.module.ts                 # NestJS module definition
├── <feature>.controller.ts             # Admin routes (or single-controller modules)
├── <feature>-employee.controller.ts    # Only when the module has employee endpoints
├── <feature>.service.ts                # Business logic + Prisma queries
├── serializers/                        # Hand-written Prisma camelCase → API snake_case
├── tests/                              # *.spec.ts
├── interfaces/                         # Module-local TS interfaces (only if needed)
├── entities/                           # Response shapes (only if not in @hrm/types)
├── controllers/                        # Use plural folder ONLY when count > 2 (auth, recruitment, leave)
└── services/                           # Same rule — plural folder only when count > 2
```

**DTO rule**: import Zod schemas directly from `@hrm/dto` — do NOT create local `dto/` re-export files. The only legit reason to have a local `dto/` folder is a module-specific schema that does not belong in the shared package (e.g. `setting/dto/upload-logo.dto.ts`).

### Common Module (`src/common/`)

```
common/
├── guards/
│   ├── jwt-auth.guard.ts        # APP_GUARD — runs on every route; opt out with @Public()
│   ├── admin.guard.ts           # Requires admin user type
│   ├── employee.guard.ts        # Requires employee user type
│   ├── roles.guard.ts           # Dynamic role checking via @Roles()
│   └── permissions.guard.ts     # Permission checking via @Permissions(PERMISSIONS.X)
├── interceptors/
│   ├── response.interceptor.ts  # Wraps all responses: { status, message, data }
│   └── logging.interceptor.ts   # Request/response logging
├── filters/
│   └── http-exception.filter.ts # Maps exceptions to error response shape
├── decorators/
│   ├── current-user.decorator.ts   # @CurrentUser() parameter decorator
│   ├── roles.decorator.ts          # @Roles('hr_manager') method decorator
│   ├── permissions.decorator.ts    # @Permissions(PERMISSIONS.SETTINGS_UPDATE)
│   └── public.decorator.ts         # @Public() skips auth guard
├── pipes/
│   └── zod-validation.pipe.ts
├── id/
│   ├── id.module.ts             # @Global() — provides IdGeneratorService app-wide
│   ├── id-generator.service.ts  # Strategy-driven PK generation (uuid | ulid)
│   └── generate-id.ts           # Pure helper, also used by prisma/seed.ts
├── time/
│   ├── time.module.ts           # @Global() — provides TimeService
│   └── time.service.ts          # dayjs + TZ env var, all date math
└── utils/
    └── encryption.util.ts       # AES-256-GCM for sensitive settings (Jira token)
```

### No Multi-Tenancy (CRITICAL)

- There is **no `tenant_id`** column anywhere. Each deployment is one company.
- There are **no global scopes**, no `TenantManager`, no tenant middleware.
- There are **no feature flags** or plan tiers. All features are available in every deployment.
- Identity (company name, logo, colors) is customizable via the Settings module.

### API Versioning

- All endpoints live under `/api/v1/`.
- Admin endpoints: `/api/v1/admin/*`
- Employee endpoints: `/api/v1/employee/*`
- Auth endpoints: `/api/v1/auth/*`

### Auth Architecture

```
JWT Access Token  → httpOnly cookie (hrm_access_token), 15 min TTL
JWT Refresh Token → httpOnly cookie (hrm_refresh_token), 7 days TTL, DB-stored
Mobile support    → Also accepts Authorization: Bearer <token> header
```

- Admin and Employee are **separate tables** with **separate login endpoints**.
- Refresh token is single-use, rotated on each refresh.
- On login, tokens are set as httpOnly cookies (web) and also returned in body (mobile).

### Auth Guards

`JwtAuthGuard` is registered as `APP_GUARD` in `app.module.ts` and runs on every route by default — it should **never** appear in `@UseGuards()`. To skip auth on a specific route use `@Public()`.

```typescript
@UseGuards(AdminGuard, PermissionsGuard)    // Admin-only + RBAC permissions
@UseGuards(EmployeeGuard)                   // Employee-only endpoints
@UseGuards(AdminGuard, RolesGuard)          // + @Roles('hr_manager') for role gates
@Public()                                   // Opt out of auth entirely (e.g. login)
```

Per-route permissions: `@Permissions(PERMISSIONS.SETTINGS_VIEW)` (paired with `PermissionsGuard`).

### API Response Format

```typescript
// Success
{ status: true, message: "Employees retrieved", data: { ... } }

// Error
{ status: false, message: "Validation failed", errors: { email: ["Email is required"] } }

// Paginated
{ status: true, message: "Employees retrieved", data: [...], meta: { page, limit, total, totalPages } }
```

The `message` field above is **already translated** — see "i18n" below.

### i18n (Arabic + English)

The API supports `en` (default) and `ar` via [`nestjs-i18n`](https://nestjs-i18n.com). Locale resolves in this order: `?lang=ar` query → `x-lang: ar` header → `Accept-Language: ar` → fallback `en`. Translation files live in `apps/api/src/i18n/{en,ar}/<namespace>.json` (one namespace per module: `auth`, `employee`, `department`, ..., plus `common` and `validation`).

**Controllers and services NEVER write English message strings.** They emit translation keys; the global `ResponseInterceptor` and `HttpExceptionFilter` resolve the key to the user's locale before the response leaves the server.

```typescript
// ✅ DO — emit a key, let the interceptor translate
return { messageKey: 'employee.created', data: serializeEmployee(employee) };

// ✅ DO — same for errors
throw new NotFoundException({ messageKey: 'employee.not_found' });

// ✅ DO — pass interpolation args via messageArgs
return {
  messageKey: 'leave.insufficient_balance',
  messageArgs: { requested: 5, available: 3 },
  data: null,
};

// ❌ DON'T — hardcode English (it bypasses i18n)
return { message: 'Employee created', data: ... };
throw new NotFoundException('Employee not found');
```

**Zod validation** translates automatically via `ZodValidationPipe`: common Zod issue codes (`invalid_string.email`, `too_small`, `invalid_enum_value`, etc.) map to keys in `validation.json`. Schemas can opt into a specific key with `{ message: 'i18n:validation.passwords_dont_match' }`.

When you add a new feature module, create `apps/api/src/i18n/en/<module>.json` and the matching `apps/api/src/i18n/ar/<module>.json`. Both files MUST have the same key set — keep them in lockstep. Translation files are bundled into `dist/` automatically (configured in `nest-cli.json`).

The frontend reads `Accept-Language` from the user's locale (`next-intl`) and sends it on every API call, so admin/employee toasts/banners are localized end-to-end.

### Error Mapping

| Exception | HTTP |
|---|---|
| `UnauthorizedException` | 401 |
| `ForbiddenException` | 403 |
| `NotFoundException` | 404 |
| `BadRequestException` | 400 |
| `ConflictException` | 409 |
| Validation errors | 422 |
| `ThrottlerException` | 429 |
| Other `Error` | 500 |

### ORM: Prisma

- Schema-first: `prisma/schema.prisma` is the single source of truth for the database.
- All primary keys: `String @id @db.Uuid` — **no `@default(uuid())`**. IDs are injected at insert time by `IdGeneratorService` (see Identity below).
- **No polymorphic relations** — use explicit nullable foreign keys.
- **Soft deletes** via `deleted_at DateTime?` where needed.
- **Timestamps** on every table: `created_at DateTime @default(now())`, `updated_at DateTime @updatedAt`.
- Migrations via `prisma migrate dev` / `prisma migrate deploy`.

### Identity (primary keys)

PKs are configurable per deployment via the `ID_STRATEGY` env var:

- `uuid` (default) — RFC 4122 v4 via `crypto.randomUUID()`.
- `ulid` — 26-char Crockford base32, time-sortable.

Mechanics:
- The schema declares `id String @id @db.Uuid` — no Prisma default. Switching the column type would break tooling, so the column stays UUID-shaped even when ULIDs are stored (both fit in a `text`/`uuid`-shaped string).
- `IdGeneratorService` (in `src/common/id/`, registered as a global module) is injected into every service that calls `prisma.X.create()`. Each `create` / `createMany` / `upsert.create` block must include `id: this.idGen.generate()`.
- The seed script (`prisma/seed.ts`) cannot use Nest DI, so it imports `generateId(strategy)` from `src/common/id/generate-id.ts` directly.

**When you write a new service**: inject `IdGeneratorService` and pass `id: this.idGen.generate()` on every Prisma create. CI / code review should reject any `.create({ data: {` that does not name `id:`.

### File Storage

Driver-based abstraction: `STORAGE_DRIVER=local|s3`
- **Local**: stores in `uploads/` directory (development)
- **S3**: any S3-compatible service (production)
- DB `files` table tracks metadata: `original_name, path, mime_type, size, disk, collection`

### TypeScript Style

- Strict mode, no `any`.
- Zod schemas from `@hrm/dto` for all input validation (shared frontend/backend).
- Prisma-generated types for database models.
- Shared types in `packages/types/` — both API and web import from `@hrm/types`.

---

## Frontend Conventions (Next.js)

### Tech Stack

- **Next.js 15** App Router + TypeScript (strict mode)
- **shadcn/ui** + Tailwind CSS
- **TanStack Query v5** for server state
- **TanStack Table** for data grids
- **React Hook Form** + **Zod** for forms
- **next-intl** for Arabic/English i18n
- **Recharts** for analytics charts

### RTL / i18n (CRITICAL)

- Both apps support Arabic (`ar`) and English (`en`) from day one.
- Use **logical CSS properties** only: `ms-`, `me-`, `ps-`, `pe-` — never `ml-`, `mr-`, `pl-`, `pr-`.
- `dir` attribute set on `<html>` based on locale.
- All shadcn/ui components are RTL-compatible.

### Route Group Structure

```
app/[locale]/
├── (auth)/login/           ← HR admin login   (cookie: hrm_access_token)
├── (dashboard)/            ← HR admin routes
│   ├── layout.tsx          ← Sidebar + top nav (desktop shell)
│   └── ...
└── portal/
    ├── (auth)/login/       ← Employee login   (cookie: hrm_access_token)
    └── (portal)/           ← Employee routes
        ├── layout.tsx      ← Bottom nav (mobile shell)
        └── ...
```

### Middleware Auth Logic

```typescript
// middleware.ts — path-based auth guard
const isPortal = pathname.startsWith(`/${locale}/portal`)
const token = request.cookies.get('hrm_access_token')
const loginPath = isPortal ? `/${locale}/portal/login` : `/${locale}/login`
// Redirect to login if no token
```

### Folder Structure (`apps/web`)

```
src/
├── app/[locale]/
│   ├── (auth)/login/
│   ├── (dashboard)/
│   └── portal/
├── components/
│   ├── ui/             ← shadcn/ui primitives (shared)
│   ├── shared/         ← DataTable, StatusBadge, ConfirmDialog, etc.
│   ├── dashboard/      ← HR admin-specific components
│   └── portal/         ← Employee portal-specific components
├── lib/
│   ├── api/
│   │   ├── client.ts       ← Base fetch wrapper (forwards cookies)
│   │   ├── dashboard/      ← HR admin API calls (/api/v1/admin/*)
│   │   └── portal/         ← Employee API calls (/api/v1/employee/*)
│   └── hooks/
│       ├── dashboard/
│       └── portal/
├── i18n/
│   ├── request.ts
│   ├── routing.ts
│   └── navigation.ts   ← createNavigation(routing) — always import Link/useRouter/usePathname from here
├── stores/
│   ├── auth.ts         ← current admin user (hydrated by DashboardShellClient)
│   └── ui.ts           ← toast queue (bridges to sonner)
└── messages/
    ├── en.json
    └── ar.json
```

### Shared Types (`packages/types`)

All API response shapes are mirrored as TypeScript types in `packages/types/src/`. Both `apps/api` and `apps/web` import from `@hrm/types`. When an API response shape changes, update the type here first.

---

## Module Workflow (Speckit)

The project uses **Speckit** for spec-driven development. 33 modules live in `specs/NNN-feature-name/`, each with:
- `spec.md` — what to build (already written)
- `plan.md` — how to build it (generated by `/speckit-plan`)
- `tasks.md` — step-by-step tasks (generated by `/speckit-tasks`)

Track progress in `docs/STATUS.md`.

### To implement a module:

1. Read `specs/NNN-feature-name/spec.md` fully before writing any code.
2. Check Prerequisites — all `Depends on` modules must be `complete` in `docs/STATUS.md`.
3. Run `/speckit-plan` — generates `plan.md` from the spec.
4. Run `/speckit-tasks` — generates `tasks.md` from the plan.
5. Run `/speckit-implement` — executes each task, writes actual code.
6. When done: update `docs/STATUS.md`, mark module complete.

### Migration Scope Rule (CRITICAL)

**Each feature creates ONLY the Prisma models and migrations it owns.** Never create another feature's tables to solve a migration error. If a migration fails because a table doesn't exist, the fix is to check which feature owns that table.

---

## Git Workflow

- **`development`** branch as the base branch.
- Each feature gets its own branch (e.g., `feat/m04-employee-api`).
- Merges are **manual** — engineers handle all git operations.
- **Don't run git commands** — the user manages git.

---

## Do / Don't

**Do**
- Use Prisma for all database access.
- Use Zod schemas from `@hrm/dto` for all input validation.
- Use NestJS guards for auth and role checks.
- Use enums for all fixed value sets.
- Use logical CSS properties in Tailwind (`ms-`, `me-`, `ps-`, `pe-`).
- Reference `old-code/` when stuck on feature logic or user flows.
- Use `@hrm/types` for shared TypeScript types between API and web.
- **Add BOTH `apps/api/src/i18n/en/<module>.json` AND `apps/api/src/i18n/ar/<module>.json` for every new module.** Same key set in both. Constitution Principle VI.
- **Emit `messageKey` (and `messageArgs` if interpolating) from every controller/service.** The interceptor and filter handle the translation.
- **Send `Accept-Language` from the web client** matching the active `next-intl` locale on every API call.

**Don't**
- Don't add `tenant_id` anywhere — this is not multi-tenant.
- Don't add feature flags or plan tiers.
- Don't put business logic in controllers.
- Don't use `localStorage` for auth tokens — httpOnly cookies only.
- Don't use `ml-`/`mr-`/`pl-`/`pr-` CSS — use `ms-`/`me-`/`ps-`/`pe-` instead. Arabic is RTL.
- **Don't hardcode English strings in controllers, services, components, or tests.** Use translation keys. Hardcoded English text in user-facing code is a CRITICAL violation under Constitution Principle VI.
- **Don't ship a feature with only `en` translations.** Every new key in `en/<ns>.json` requires the matching key in `ar/<ns>.json` in the same PR.
- Don't run git commands — the user manages git.
- Don't modify `old-code/` — it's read-only reference.

## Dev Environment

- **PostgreSQL**: Run locally on port 5432 (DBngin, Postgres.app, Homebrew, or any PostgreSQL install).
- **Database GUI**: TablePlus, Postico, or any PostgreSQL-compatible client.
- **Environment file**: Lives at `apps/api/.env` (not the monorepo root). Prisma and NestJS both read from the app directory.

```bash
# Daily workflow
# 1. Start local PostgreSQL
# 2. pnpm dev
```

---

## Active Technologies
- Node.js 20 LTS + NestJS 10 + TypeScript 5 strict mode
- Prisma 5 ORM + PostgreSQL 15
- JWT authentication (access + refresh tokens, httpOnly cookies)
- Custom RBAC (roles, permissions tables — custom NestJS guards)
- File storage abstraction (local/S3 via `StorageService`)
- Configurable PK strategy: UUID (default) or ULID via `IdGeneratorService`
- `@nestjs/event-emitter`, `@nestjs/platform-express` (multer), `@nestjs/throttler`, `@nestjs/schedule`
- Next.js 15 + shadcn/ui + Tailwind CSS + TanStack Query v5
- next-intl (Arabic/English RTL support)
- Zustand ^5 (client state — `stores/auth.ts`, `stores/ui.ts`)
- sonner (toast notifications — accessed only through `useUIStore.pushToast()`, never directly)
- Turborepo + pnpm workspaces

## Env Vars (apps/api/.env)
- `DATABASE_URL` — PostgreSQL connection string.
- `API_PORT` — defaults to `3001`.
- `API_PREFIX` — defaults to `api/v1`. Controllers use **relative** paths; the prefix is added globally by `app.setGlobalPrefix(...)`. Never hardcode `api/v1/` in `@Controller(...)`.
- `TZ` — deployment timezone (e.g. `Africa/Cairo`, `UTC`). All `today` / `now` math runs in this zone.
- `JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` — auth (M02).
- `STORAGE_DRIVER` (`local`|`s3`), `STORAGE_LOCAL_ROOT`, `S3_*` — storage (M04).
- `ENCRYPTION_KEY` — AES-256-GCM key for sensitive settings (M17 Jira token). 32 bytes as base64 or hex.
- `ID_STRATEGY` (`uuid`|`ulid`) — PK generation strategy. Default `uuid`. Set per deployment.
- `THROTTLER_GLOBAL_LIMIT` — requests/min per IP on the global pool. Default `1000`. Binding limit for normal authenticated traffic.
- `THROTTLER_AUTH_DEFAULT_LIMIT` — default requests/min for the `auth` named pool (applies to every route — named throttlers run on all routes). Default `100000` (effectively unlimited). The strict 5/min limit on login/forgot/reset comes from `@Throttle({ auth: { limit: 5 } })` decorators on those controllers, which override this default for those routes only.
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SMTP_*`, `FRONTEND_URL` — auth/seed/mail.

## Recent Changes
- **2026-04-28 — i18n (en + ar).** Installed `nestjs-i18n`. Translation files at `apps/api/src/i18n/{en,ar}/<namespace>.json` (16 namespaces: common, validation, auth, employee, profile, department, position, attendance, work_plan, leave, holiday, recruitment, asset, document, medical_record, notification, setting, analytics, qr_code, jira). `ResponseInterceptor` and `HttpExceptionFilter` translate `messageKey` → user's locale based on `Accept-Language` (or `?lang=` / `x-lang:` overrides). `ZodValidationPipe` auto-maps issue codes to keys in `validation.json`. Migrated 99 success-message literals + 97 exception throws across 49 service/controller files. Test assertions updated.
- **2026-04-28 — API consistency refactor (Phases 1–5).** All M09 + M12–M17 modules moved from `src/modules/<feature>/` to `src/<feature>/` (top-level). M07 leave: routing bug fix (`@Controller('api/v1/admin')` → `@Controller('admin')`), controllers renamed to `LeaveController` / `LeaveEmployeeController` / `LeaveManagerController`, manual `schema.parse()` replaced with `CreateLeaveRequestSchema = z.union(...)` discriminated by `type`. M11 document + M13 notification: removed redundant `JwtAuthGuard` from `@UseGuards()`. M14 setting: now under `PermissionsGuard` + `@Permissions(SETTINGS_VIEW | SETTINGS_UPDATE)`. M04 ProfileModule: explicit `PrismaModule` + `StorageModule` imports. New `src/common/id/` with `IdGeneratorService` + `IdModule` + `ID_STRATEGY` env var; Prisma schema dropped `@default(uuid())` from all PKs; every `create` / `createMany` / `upsert.create` now passes an explicit `id`. Migration `20260428130318_configurable_id_strategy` applied.
