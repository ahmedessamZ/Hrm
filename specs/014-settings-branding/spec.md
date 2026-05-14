# M14 — Settings & Branding API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M03
**Required by:** M17, M27
**Plan gate:** all

---

## Spec

Application settings and branding API. Admin users can configure company-level settings (name, timezone, calendar preferences) and branding (logos, primary color). Settings are stored as key-value pairs in the `settings` table. Logo uploads use the storage abstraction (files table). All settings are available in every deployment — no plan gating, no feature flags. Identity must be fully customizable per deployment. This is a PaaS module — no multi-tenancy.

---

## Clarifications

### Session 2026-04-27

- Q: HTTP method for bulk-update settings endpoint (spec contained PUT vs PATCH contradiction) → A: PATCH (partial update semantics; only provided keys are changed)
- Q: Logo replacement order and failure handling → A: Upload new file → update setting in DB → delete old file (old file is orphaned, not removed, if cleanup fails — never delete old before new is durably stored and DB-referenced)
- Q: Logo image dimension / aspect-ratio validation → A: None — only file size (2MB) and MIME type (jpeg/png/svg) are validated; dimensions and aspect ratio are not constrained
- Q: Caching and throttling strategy for unauthenticated `GET /api/v1/settings/public` → A: HTTP `Cache-Control: public, max-age=60` response header; rate limiting via the existing global `@nestjs/throttler` (no dedicated stricter throttle, no server-side cache)
- Q: Storage `collection` value for uploaded logo files → A: `branding` (covers logos and any future branding assets such as favicon, email header, login background)
- Q: How are the e2e acceptance criteria (AC #19 admin 401, AC #20 admin 403, AC #24 "unit and e2e tests covering: success, 401, 403, 422") satisfied at this feature's scope, given Constitution V defers e2e to M32 (test-infrastructure module)? → A: At the M14 feature level, coverage is split as follows — (1) **service-level unit tests** (mandated by Constitution V) cover all branching logic in `SettingService` (success, 422 validation, 404 logo-not-found, partial-failure cleanup); (2) **controller-wiring tests** structurally verify that `@UseGuards(AdminGuard)`, `@Public()`, `@Header('Cache-Control', ...)`, `ZodValidationPipe`, and `FileInterceptor` decorators are present on the correct routes. (3) **Full HTTP e2e coverage of the auth cycle** (real JWT issuance, real guard rejection producing 401/403, real multipart upload through the running server) is **deferred to M32** when the test-infrastructure module ships; AC #19, #20, #24 will be re-verified by M32's e2e suite at that time. No regression test for 401/403 is feasible at the service layer because authentication runs at the guard layer before the service is reached.
- Q: When `PATCH /admin/settings` receives a key not in the predefined list (e.g., `logo_light`, a typo, or a custom key), should the server silently ignore it (spec Business Rule #1) or reject with 422? → A: **Silently ignore** — preserves the original spec semantic. `UpdateSettingsSchema` uses plain `z.object({...})` (no `.strict()`); Zod strips unknown keys from the parsed value. `SettingService.bulkUpdate` additionally filters against `PREDEFINED_KEYS` as defense-in-depth. Trade-off accepted: client typos (e.g., `compay_name` instead of `company_name`) become silent no-ops with no error feedback. Logo keys (`logo_light` / `logo_dark`) included in a PATCH body are stripped silently — they remain settable only via the dedicated upload/delete endpoints.

---

## Scope

### In scope
- GET all settings as flat key-value object
- PATCH bulk update settings (partial update, only provided keys are changed)
- POST logo upload (light and dark variants) via storage abstraction
- DELETE logo (light or dark variant)
- Default settings keys: `company_name`, `logo_light`, `logo_dark`, `primary_color`, `timezone`, `first_day_of_week`, `date_format`
- Settings are seeded with defaults on first deployment

### Out of scope
- Email notification preferences (future module)
- Default role assignments for new employees (M03)
- Settings import/export
- Custom settings keys (only predefined keys supported)
- Settings change audit trail
- Per-user settings (these are global application settings)

---

## Database Tables

### Prisma Schema

```prisma
model Setting {
  id          String   @id @db.Uuid
  key         String   @unique @db.VarChar(255)
  value       String?  @db.Text
  created_at  DateTime @default(now()) @db.Timestamptz
  updated_at  DateTime @updatedAt @db.Timestamptz

  @@index([key])
  @@map("settings")
}
```

Logo files are stored via the storage abstraction (files table). The setting value for `logo_light` and `logo_dark` stores the file UUID reference.

### Predefined Settings Keys

| Key | Type | Default Value | Description |
|---|---|---|---|
| `company_name` | string | `"My Company"` | Company display name |
| `logo_light` | file UUID (nullable) | `null` | Light mode logo file reference |
| `logo_dark` | file UUID (nullable) | `null` | Dark mode logo file reference |
| `primary_color` | string (hex) | `"#3B82F6"` | Brand primary color |
| `timezone` | string | `"UTC"` | Application timezone (IANA format) |
| `first_day_of_week` | string | `"sunday"` | Calendar start day |
| `date_format` | string | `"YYYY-MM-DD"` | Date display format |

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard`, `PermissionsGuard` — `JwtAuthGuard` runs globally as APP_GUARD; `@Permissions(SETTINGS_VIEW)` on GET, `@Permissions(SETTINGS_UPDATE)` on PATCH/POST/DELETE)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/settings` | Get all settings |
| PATCH | `/api/v1/admin/settings` | Bulk update settings |
| POST | `/api/v1/admin/settings/logo` | Upload logo (light or dark variant) |
| DELETE | `/api/v1/admin/settings/logo/:variant` | Remove logo (variant: `light` or `dark`) |

### Public Endpoint (no auth required)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/settings/public` | Get public branding settings (company_name, logos, primary_color) |

---

## Resource Shapes

### SettingsResponse (GET all — admin)

```json
{
  "status": true,
  "message": "Settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "url": "https://storage.example.com/logos/acme-light.png",
      "original_name": "acme-light.png"
    },
    "logo_dark": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "url": "https://storage.example.com/logos/acme-dark.png",
      "original_name": "acme-dark.png"
    },
    "primary_color": "#3B82F6",
    "timezone": "Africa/Cairo",
    "first_day_of_week": "sunday",
    "date_format": "DD/MM/YYYY"
  }
}
```

### Public Settings Response

```json
{
  "status": true,
  "message": "Public settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light_url": "https://storage.example.com/logos/acme-light.png",
    "logo_dark_url": "https://storage.example.com/logos/acme-dark.png",
    "primary_color": "#3B82F6"
  }
}
```

### Logo Upload Response

```json
{
  "status": true,
  "message": "Logo uploaded successfully",
  "data": {
    "variant": "light",
    "file": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "url": "https://storage.example.com/logos/acme-light.png",
      "original_name": "acme-light.png",
      "size": 102400
    }
  }
}
```

---

## Validation Rules

### Bulk Update Settings (`UpdateSettingsDto`)

| Field | Rules |
|---|---|
| `company_name` | optional, string, maxLength: 255, minLength: 1 |
| `primary_color` | optional, string, must match regex: `/^#[0-9A-Fa-f]{6}$/` |
| `timezone` | optional, string, must be valid IANA timezone identifier |
| `first_day_of_week` | optional, enum: `sunday`, `monday`, `saturday` |
| `date_format` | optional, enum: `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`, `DD-MM-YYYY` |

> `logo_light` and `logo_dark` cannot be set via bulk update — use the dedicated logo upload/delete endpoints.

### Logo Upload (`UploadLogoDto`)

| Field | Rules |
|---|---|
| `variant` | required, enum: `light`, `dark` |
| `file` | required, image file, max size: 2MB (2097152 bytes), allowed mimes: image/jpeg, image/png, image/svg+xml. **No dimension or aspect-ratio validation.** |

### Logo Delete (URL param)

| Param | Rules |
|---|---|
| `variant` | required, enum: `light`, `dark` |

---

## Business Rules

1. **Predefined keys only:** The settings table only stores predefined keys. Unknown keys in bulk update are silently ignored (not stored).
2. **Upsert behavior:** Bulk update uses upsert — creates the setting if it does not exist, updates if it does.
3. **Logo upload (ordered):** (1) Upload new file via storage abstraction with `collection: "branding"`; (2) update the `logo_light` / `logo_dark` setting value to the new file UUID; (3) delete the old file from storage if one existed. If step 1 or 2 fails, the existing logo remains intact (the new file, if uploaded, is removed). If step 3 fails, the new logo is already live and the old file is left orphaned (not a fatal error — log a warning).
4. **Logo delete:** Removes the file from storage and sets the setting value to null.
5. **No plan gating:** All settings including branding (logo, color) are available in every deployment.
6. **Seeding:** A database seed creates all default settings with their default values on first deployment.
7. **Public endpoint:** The public settings endpoint exposes only branding-related settings (company_name, logo URLs, primary_color) without authentication. This is used by the login page. Response sets `Cache-Control: public, max-age=60` and is subject to the application-wide `@nestjs/throttler` defaults (no dedicated stricter throttle).
8. **Timezone validation:** Must be a valid IANA timezone identifier (e.g., `Africa/Cairo`, `America/New_York`, `UTC`).

---

## Frontend Pages

> Frontend is covered in M27 (Settings & Analytics Pages). This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/setting/setting.module.ts
src/setting/setting.service.ts
src/setting/setting.controller.ts
src/setting/setting-public.controller.ts
src/setting/dto/update-settings.dto.ts
src/setting/dto/upload-logo.dto.ts
src/setting/entities/setting.entity.ts
src/setting/setting.service.spec.ts
src/setting/setting.controller.spec.ts
src/setting/setting-public.controller.spec.ts
prisma/migrations/XXXXXX_create_settings_table/migration.sql
prisma/seed/settings.seed.ts
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for admin endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard |
| `src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` |
| `src/storage/storage.service.ts` | File upload, download, delete for logos |
| `prisma/schema.prisma` | Add Setting model |

---

## Implementation Steps

1. Add `Setting` model to Prisma schema with unique key constraint
2. Run `prisma migrate dev` to generate migration
3. Create settings seed file with default values for all predefined keys
4. Create `UpdateSettingsDto` with Zod schemas from @hrm/dto and custom timezone validator
5. Create `UploadLogoDto` with variant enum and file validation
6. Create `SettingService` with methods: getAll, bulkUpdate, uploadLogo, deleteLogo, getPublic
7. Implement upsert logic for bulk update (only predefined keys)
8. Implement logo upload: upload file via storage service, update setting value with file UUID, delete old file
9. Implement logo delete: delete file from storage, set setting value to null
10. Implement getPublic: return only branding keys with resolved file URLs
11. Create `SettingController` (admin) — getAll, bulkUpdate, uploadLogo, deleteLogo
12. Create `SettingPublicController` — getPublic (no auth)
13. Create `SettingModule` with controllers and service
14. Register module in `AppModule`
15. Write unit tests for `SettingService` (getAll, update, logo upload/delete, public)
16. Write e2e tests for admin endpoints: get, update, logo upload, logo delete, 401, 403, 422
17. Write e2e tests for public endpoint: returns branding without auth

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/settings` returns all settings as flat key-value object with resolved logo URLs
- [ ] `GET /api/v1/admin/settings` returns default values for settings that have not been customized
- [ ] `PATCH /api/v1/admin/settings` updates only the provided keys (partial update)
- [ ] `PATCH /api/v1/admin/settings` silently ignores unknown keys not in predefined list
- [ ] `PATCH /api/v1/admin/settings` returns 422 for invalid `primary_color` (not valid hex)
- [ ] `PATCH /api/v1/admin/settings` returns 422 for invalid `timezone` (not IANA identifier)
- [ ] `PATCH /api/v1/admin/settings` returns 422 for invalid `first_day_of_week`
- [ ] `PATCH /api/v1/admin/settings` returns 422 for invalid `date_format`
- [ ] `POST /api/v1/admin/settings/logo` uploads logo file via storage abstraction
- [ ] `POST /api/v1/admin/settings/logo` replaces existing logo (deletes old file from storage)
- [ ] `POST /api/v1/admin/settings/logo` returns 422 for files exceeding 2MB
- [ ] `POST /api/v1/admin/settings/logo` returns 422 for non-image file types
- [ ] `POST /api/v1/admin/settings/logo` returns 422 for invalid variant (not `light` or `dark`)
- [ ] `DELETE /api/v1/admin/settings/logo/light` removes light logo and sets setting to null
- [ ] `DELETE /api/v1/admin/settings/logo/dark` removes dark logo and sets setting to null
- [ ] `DELETE /api/v1/admin/settings/logo/:variant` returns 404 if no logo exists for variant
- [ ] `GET /api/v1/settings/public` returns company_name, logo URLs, and primary_color without authentication
- [ ] `GET /api/v1/settings/public` returns null for logo URLs when no logo is uploaded
- [ ] All admin endpoints require authentication (401 without token)
- [ ] All admin endpoints require admin role (403 for non-admins)
- [ ] All settings are available without plan gating
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] Database seed creates all default settings on first deployment
- [ ] All endpoints have unit and controller-wiring tests covering: success, 422 (full HTTP e2e for 401/403 deferred to M32 — see Clarifications)

---

## Log

| Date | Event | Notes |
|---|---|---|
