# Implementation Plan: M14 — Settings & Branding API

**Branch**: `feature/014-Settings-and-Branding` | **Date**: 2026-04-27 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/014-settings-branding/spec.md`

## Summary

Backend-only NestJS module for application settings and branding. Admins read/update a flat key-value settings object (company_name, primary_color, timezone, first_day_of_week, date_format) and upload/delete light/dark logo files. A `@Public()` endpoint exposes branding-only fields (no auth) for the login page, served with a short `Cache-Control: public, max-age=60` header. Logo files use the existing `StorageService` under the `branding` collection. The settings table stores values as nullable text strings; the API resolves the `logo_light` / `logo_dark` UUIDs into `FileResource` payloads on read.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS  
**Primary Dependencies**: NestJS 10, Prisma 5, `@nestjs/platform-express` (multer, already present), `@nestjs/throttler` (already in `AppModule`), `@hrm/dto` (Zod), `@hrm/types`  
**Storage**: PostgreSQL 15 via Prisma (new `settings` table); local/S3 file storage via existing `StorageService`  
**Testing**: Jest 29 + ts-jest — service unit tests with mocked `PrismaService` + mocked `StorageService`  
**Target Platform**: Linux server (single-tenant-per-deployment PaaS)  
**Project Type**: Web service (backend module within `apps/api`)  
**Performance Goals**: Public branding endpoint p95 < 50 ms (small static payload + browser cache); admin settings reads are low-frequency  
**Constraints**: 2 MB logo upload cap; allowed mimes `image/jpeg`, `image/png`, `image/svg+xml`; no dimension/aspect-ratio validation; logo replacement order Upload → DB update → delete old (orphan-tolerant); `Cache-Control: public, max-age=60` on public endpoint; global `@nestjs/throttler` only (no dedicated throttle)  
**Scale/Scope**: Settings table holds at most ~10 rows (one per predefined key); single deployment per client

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. CLAUDE.md Integrity (NON-NEGOTIABLE) | ✅ Pass | Plan does NOT touch `CLAUDE.md`. Phase 1 step 3 (`update-agent-context.sh`) is intentionally **skipped** because that script writes to `CLAUDE.md` (deferred TODO in `.specify/memory/constitution.md`). |
| II. Spec-Driven Development | ✅ Pass | Following Speckit workflow. `spec.md` has a complete `## Clarifications` section (Session 2026-04-27) and all 5 clarifications are reflected in this plan. |
| III. Module Scope Discipline | ✅ Pass | Owns only the new `Setting` model + its migration + a `setting` Nest module + new shared DTO/types subfolders. No edits to other modules' tables or services. |
| IV. Architectural Conventions Are Normative | ✅ Pass | Controller → DTO → Service → Prisma. Zod schemas from `@hrm/dto`. Guards (`JwtAuthGuard` global, `AdminGuard`) reused from `common/`. UUID PK, snake_case via `@map`, `created_at`/`updated_at`. No `tenant_id`. |
| V. Service-Layer Test Coverage | ✅ Pass | Every branching method in `SettingService` ships with a Jest unit test (mocked `PrismaService` + mocked `StorageService`). Test list itemized in `tasks.md` after `/speckit-tasks` runs. **Note:** Full HTTP e2e for 401/403 paths is deferred to M32 — recorded in `spec.md` Clarifications Q6 (Session 2026-04-27). |

No violations → no Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/014-settings-branding/
├── spec.md                # Already authored (with Clarifications session)
├── plan.md                # This file
├── research.md            # Phase 0 — decisions captured below
├── data-model.md          # Phase 1 — Setting entity, predefined keys table
├── quickstart.md          # Phase 1 — local-dev / curl walkthrough
└── contracts/             # Phase 1 — endpoint contracts (markdown)
    ├── admin-get-settings.md
    ├── admin-patch-settings.md
    ├── admin-post-logo.md
    ├── admin-delete-logo.md
    └── public-get-settings.md
```

### Source Code (repository root)

```text
apps/api/
├── prisma/
│   ├── schema.prisma                                     # MODIFY — add Setting model
│   ├── seed.ts                                           # MODIFY — add seedSettings()
│   └── migrations/
│       └── 20260427_m14_settings/                        # CREATE — Prisma-generated migration
│           └── migration.sql
└── src/
    ├── app.module.ts                                     # MODIFY — register SettingModule
    └── modules/setting/                                  # CREATE
        ├── setting.module.ts
        ├── setting.controller.ts                         # /admin/settings + /admin/settings/logo
        ├── setting-public.controller.ts                  # /settings/public
        ├── setting.service.ts
        ├── dto/
        │   └── upload-logo.dto.ts                        # variant enum (light|dark) — request-shape helper
        ├── entities/
        │   └── setting.entity.ts                         # Internal types if needed beyond @hrm/types
        └── tests/
            ├── setting.service.spec.ts                   # Unit tests (mocked Prisma + StorageService)
            ├── setting.controller.spec.ts                # Controller routing/wiring sanity
            └── setting-public.controller.spec.ts        # @Public() + Cache-Control header

packages/
├── dto/src/setting/                                      # CREATE
│   ├── update-settings.schema.ts                         # Zod schema with timezone, hex, enum validators
│   └── index.ts
├── dto/src/index.ts                                      # MODIFY — re-export ./setting
├── types/src/setting.ts                                  # CREATE — SettingsResource, PublicSettingsResource
└── types/src/index.ts                                    # MODIFY — re-export ./setting
```

**Structure Decision**: Module lives at `apps/api/src/setting/` (matches the recent convention used by `recruitment`, `medical-record`, `notification`). Older modules at `apps/api/src/<feature>/` (asset, attendance, etc.) are not refactored — out of scope per Principle III.

**Deviation from spec literal text:** Spec line 217 lists `prisma/seed/settings.seed.ts`. The existing codebase uses a single `prisma/seed.ts` with module-specific functions (`seedAdmin`, `seedPermissions`, …). To stay consistent with the codebase, settings seeding is added as a new `seedSettings()` function inside `prisma/seed.ts`. This is a structural placement choice, not a semantic change; recording here per Principle IV (deviations recorded in `plan.md`).

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | Global auth gate (already `APP_GUARD` in `AppModule`) | All admin endpoints (no extra `@UseGuards` needed for JWT — global) |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | Admin-only enforcement | `SettingController` admin endpoints |
| `PermissionsGuard` | `apps/api/src/common/guards/permissions.guard.ts` | Per-route permission check (`@Permissions(SETTINGS_VIEW \| SETTINGS_UPDATE)`) | `SettingController` admin endpoints |
| `@Public()` decorator | `apps/api/src/common/decorators/public.decorator.ts` | Bypass global `JwtAuthGuard` | `SettingPublicController.getPublic()` |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Validates body/query against a Zod schema | `PATCH /admin/settings` body |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` | All endpoints (global) |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | Maps exceptions to `{ status:false, message, errors }` | All endpoints (global) |
| `StorageService` | `apps/api/src/storage/storage.service.ts` | `upload(buffer, mime, collection, originalName)`, `delete(fileId)`, `toFileResource(file)` | Logo upload/delete/get |
| `FilesService` | `apps/api/src/storage/files.service.ts` | Direct file row CRUD if needed for resolution | Resolving `logo_light`/`logo_dark` UUIDs to `File` rows |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` | Database client | `SettingService` |
| `FileResource` type | `packages/types/src/file.ts` | `{ id, url, original_name, mime_type, size }` | Settings response payload for logos |
| `FileInterceptor` | `@nestjs/platform-express` | Multer-based single-file parser | `POST /admin/settings/logo` (`@UseInterceptors(FileInterceptor('file'))`) |
| Throttler (`ThrottlerGuard` as `APP_GUARD`) | Configured in `AppModule` | Global rate limiting (60s window, 100 req) | Public endpoint protection (no dedicated `@Throttle()` per Clarification 4) |

## File Inventory

### Files to Create

**Backend module (`apps/api/src/setting/`)**
- `apps/api/src/setting/setting.module.ts` — declares controller(s) + service; imports `StorageModule` and `PrismaModule`
- `apps/api/src/setting/setting.controller.ts` — admin endpoints (GET, PATCH, POST logo, DELETE logo)
- `apps/api/src/setting/setting-public.controller.ts` — public endpoint (`@Public()` + `@Header('Cache-Control', 'public, max-age=60')`)
- `apps/api/src/setting/setting.service.ts` — getAll, bulkUpdate, uploadLogo, deleteLogo, getPublic
- `apps/api/src/setting/dto/upload-logo.dto.ts` — `variant` enum helper (parsed from form field)
- `apps/api/src/setting/entities/setting.entity.ts` — internal helpers if needed (key ↔ value coercion); may be empty if `@hrm/types` covers it
- `apps/api/src/setting/tests/setting.service.spec.ts` — unit tests for all branching paths (mocked Prisma + StorageService)
- `apps/api/src/setting/tests/setting.controller.spec.ts` — controller-wiring tests (admin routing, guard composition)
- `apps/api/src/setting/tests/setting-public.controller.spec.ts` — verifies `@Public()` decorator and `Cache-Control` header

**Database**
- `apps/api/prisma/migrations/20260427_m14_settings/migration.sql` — Prisma-generated; `CREATE TABLE settings`

**Shared packages**
- `packages/dto/src/setting/update-settings.schema.ts` — `UpdateSettingsSchema` (Zod) with `company_name`, `primary_color` (hex regex), `timezone` (IANA refine), `first_day_of_week` (enum), `date_format` (enum)
- `packages/dto/src/setting/index.ts` — barrel
- `packages/types/src/setting.ts` — `SettingsResource`, `PublicSettingsResource`, `LogoUploadResource`

**Spec sibling artifacts**
- `specs/014-settings-branding/research.md`
- `specs/014-settings-branding/data-model.md`
- `specs/014-settings-branding/quickstart.md`
- `specs/014-settings-branding/contracts/{admin-get-settings,admin-patch-settings,admin-post-logo,admin-delete-logo,public-get-settings}.md`

### Files to Modify

- `apps/api/prisma/schema.prisma` — append `model Setting` (UUID PK, unique `key`, nullable `value`, timestamps, `@@map("settings")`)
- `apps/api/prisma/seed.ts` — add `async function seedSettings()` (idempotent `upsert` per predefined key) and call it from `main()`
- `apps/api/src/app.module.ts` — import & register `SettingModule`
- `packages/dto/src/index.ts` — `export * from './setting'`
- `packages/types/src/index.ts` — `export * from './setting'`

### Files to Delete

(none)

## Phase 0: Outline & Research

See [research.md](./research.md) for the resolved decisions. All NEEDS CLARIFICATION items from the Technical Context were resolved either via the spec's `## Clarifications` (Session 2026-04-27) or via the research notes (timezone validation library, multer wiring, public-endpoint header decorator).

## Phase 1: Design & Contracts

- Data model captured in [data-model.md](./data-model.md).
- API contracts (request/response shapes, validation rules, error codes) captured in [contracts/](./contracts/).
- Local-dev walkthrough captured in [quickstart.md](./quickstart.md).
- **Agent context update intentionally skipped** per Constitution Principle I (the helper script mutates `CLAUDE.md`).

## Complexity Tracking

> No constitution violations → table intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| (none) | — | — |
