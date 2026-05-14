# Phase 0 — Research: M14 Settings & Branding API

All Technical Context unknowns are resolved below. Items marked **(Clarification)** were ratified in `spec.md` Session 2026-04-27 and are restated here for traceability.

---

## R1. HTTP method for bulk update — **(Clarification)**

- **Decision:** `PATCH /api/v1/admin/settings`.
- **Rationale:** Partial-update semantics matches the spec's "only provided keys are changed" rule and is consistent with PATCH usage elsewhere in the codebase (`asset`, `document`, `recruitment`).
- **Alternatives considered:** `PUT` (replace) rejected because clients would have to resend every key on every change; mixed `PUT`+`PATCH` rejected as needless surface area.

## R2. Logo replacement order & failure semantics — **(Clarification)**

- **Decision:** (1) Upload new file via `StorageService.upload(...)`; (2) update setting value to new file UUID via Prisma; (3) delete old file via `StorageService.delete(oldFileId)` (best-effort, log warning on failure).
- **Rationale:** Guarantees the existing logo is never lost on partial failure. If step 1 or 2 throws, the new (just-uploaded) file is cleaned up in a `catch`. Step 3 failure leaves a recoverable orphan, not a broken-branding state.
- **Alternatives considered:**
  - *Delete-old → upload-new → DB:* rejected — risks losing the existing logo.
  - *DB transaction with file-rollback compensating actions:* rejected — overkill for a non-critical asset; significantly more code for marginal gain.
  - *Never delete (keep history):* rejected — would steadily bloat storage with unused files.

## R3. Logo dimension / aspect-ratio validation — **(Clarification)**

- **Decision:** No dimension or aspect-ratio constraints. Validation limited to `size <= 2 MB` and MIME type ∈ {`image/jpeg`, `image/png`, `image/svg+xml`}.
- **Rationale:** Frontend sizes logos via CSS; aspect rules would cause friction without strong upside. Matches typical headless-CMS branding endpoints.
- **Alternatives considered:** Min/max pixels (rejected — fragile across light/dark variants); aspect bounds (rejected — same).

## R4. Caching & throttling for the public endpoint — **(Clarification)**

- **Decision:** Set HTTP `Cache-Control: public, max-age=60` on `GET /api/v1/settings/public`. No server-side cache. Use the existing global `@nestjs/throttler` (60s window, 100 req — already in `AppModule`); no dedicated `@Throttle()`.
- **Implementation hint:** NestJS `@Header('Cache-Control', 'public, max-age=60')` decorator on the controller method. The global `ThrottlerGuard` is already wired as `APP_GUARD`; nothing more required.
- **Alternatives considered:** Server-side in-memory cache (rejected — invalidation complexity not worth it); stricter custom throttle (rejected — public payload is small and static).

## R5. Storage `collection` value for uploaded logos — **(Clarification)**

- **Decision:** Use `collection = 'branding'`.
- **Rationale:** Broad enough to absorb future branding assets (favicon, email header, login background) without rework; specific enough to filter from other application files in the `files` table.
- **Alternatives considered:** `'logos'` (too narrow), `'settings'` (too generic), `'branding/logos'` (no nested-category convention exists yet in the codebase).

---

## R6. IANA timezone validation approach

- **Decision:** Use Node 20 native `Intl.supportedValuesOf('timeZone')` (Node 18.0+) to build a `Set` of valid IANA zone IDs once at module load; the Zod schema's `.refine()` checks membership. Fall back to `try { new Intl.DateTimeFormat('en-US', { timeZone: tz }) } catch {}` only if `Intl.supportedValuesOf` is unavailable in the runtime.
- **Rationale:** Native, zero-dependency, exhaustive list of zones the underlying ICU recognizes. Avoids pulling in `moment-timezone` or `@js-joda/core` for a single-use validator.
- **Alternatives considered:**
  - `moment-timezone` — large bundle, deprecated for new code.
  - `@js-joda/core` — overkill for ID validation.
  - Hardcoded allowlist — drifts from real IANA data.

## R7. Settings storage shape (string-only `value`)

- **Decision:** `Setting.value` is `String?`. Predefined keys all have string-natured values (`company_name`, `primary_color`, `timezone`, `first_day_of_week`, `date_format` are textual; `logo_light` / `logo_dark` store the file UUID as a string). No JSON serialization needed; no per-key type column.
- **Rationale:** All current keys serialize cleanly as strings. Adding a `value_type` column or `Json` value column is premature without a key requiring it.
- **Alternatives considered:** `Json` column (rejected — adds complexity without current need); per-key dedicated columns (rejected — defeats the key-value design).

## R8. Resolving logo file IDs to `FileResource` on read

- **Decision:** In `SettingService.getAll()` and `SettingService.getPublic()`, after reading the settings rows, perform a single `prisma.file.findMany({ where: { id: { in: [logoLightId, logoDarkId].filter(Boolean) } } })` and map results to `FileResource` via `StorageService.toFileResource(file)`. Missing UUIDs (e.g. file deleted out-of-band) resolve to `null`.
- **Rationale:** One extra query, batched. Clean separation between settings-as-strings and file-resource resolution.
- **Alternatives considered:** Storing logo URL directly in `value` (rejected — URL drifts when storage driver changes; UUID is durable); JOIN via Prisma relations (rejected — Settings is intentionally schemaless).

## R9. Multer wiring for logo upload

- **Decision:** Use `@UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))` on the `POST /admin/settings/logo` handler. MIME validation runs in the service after parsing (consistent with `document.controller.ts`). The 2 MB limit also enforced at multer level for early rejection.
- **Rationale:** Existing pattern reused (`document.controller.ts`, `employee.controller.ts`). Multer-level `fileSize` returns 413 fast for oversized requests; the post-parse MIME check returns a 422 with the standard error envelope.
- **Alternatives considered:** Pre-parse MIME via header sniffing (rejected — magic-byte detection is what multer + downstream already give us).

## R10. Variant parameter — body field vs route param vs query

- **Decision:** Pass `variant` as a multipart **form field** alongside the file in `POST /admin/settings/logo`. Validate via Zod inline (`z.enum(['light', 'dark'])`).
- **Rationale:** Multipart form is already the request shape; adding the variant in the same body avoids parallel routes (`/logo/light`, `/logo/dark`) and matches the spec's single endpoint contract.
- **Alternatives considered:** Route-param variant on POST (rejected — spec table lists a single POST endpoint); query string (rejected — uncommon for state-changing requests).

## R11. Seed idempotency

- **Decision:** Add `seedSettings()` to existing `apps/api/prisma/seed.ts`. Use `prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } })` per predefined key — `update: {}` ensures re-running the seed never overwrites admin-customized values.
- **Rationale:** Mirrors the existing `seedPermissions` / `seedRoles` pattern in the file; safe to re-run on every deploy.
- **Alternatives considered:** Migration-time `INSERT ... ON CONFLICT DO NOTHING` (rejected — migrations are for schema, not data, by convention here); separate `prisma/seed/settings.seed.ts` (rejected — diverges from the file's existing structure; recorded as a deliberate plan-level deviation).

## R12. Global guard composition for the public endpoint

- **Decision:** `JwtAuthGuard` is already an `APP_GUARD` (global). The public controller method uses `@Public()` (existing decorator) to opt out. `AdminGuard` is **not** applied on the public controller.
- **Rationale:** Standard pattern in this codebase; documented in `CLAUDE.md` (`@Public() — No auth required`).
- **Alternatives considered:** Excluding the route in `main.ts` (rejected — `@Public()` is the established mechanism).

## R13. ETag / conditional GET for public endpoint

- **Decision:** Out of scope. `Cache-Control: public, max-age=60` covers the staleness window without needing ETag round-trips. Express's default `etag: true` will still emit weak ETags for free if the server proxy chain wants them.
- **Rationale:** Simplicity. Login pages refetch infrequently; 60s freshness is fine.
- **Alternatives considered:** Strong ETag + 304 (rejected — extra request still hits Node; cache header alone short-circuits at the browser).

## R14. Test isolation — mocked vs real Prisma in service tests

- **Decision:** Use mocked `PrismaService` (`jest.fn()` for `setting.upsert`, `findMany`, `findUnique`) and a stubbed `StorageService` interface in `setting.service.spec.ts`. Constitution Principle V mandates service-level coverage; e2e tests are M32's responsibility.
- **Rationale:** Matches existing module test patterns (`asset`, `notification`). Fast, deterministic.
- **Alternatives considered:** `prisma-mock` library (rejected — current modules don't use it).

---

## Open items deferred to `tasks.md` / implementation

- Exact migration timestamp folder name (Prisma decides at `migrate dev` time; placeholder `20260427_m14_settings/` used in plan).
- Concrete `expect(...)` assertions per service unit test — owned by `/speckit-tasks`.
