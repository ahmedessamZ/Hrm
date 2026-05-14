# Quickstart: M14 Settings & Branding API

Hands-on local-dev walkthrough for verifying the module end-to-end.

## Prerequisites

- Local PostgreSQL running on port 5432
- `apps/api/.env` configured (`DATABASE_URL`, `JWT_*`, `STORAGE_DRIVER=local`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`)
- `pnpm install` completed at the repo root
- M03 (RBAC) seed already applied (admin user exists)

## 1. Apply the migration

```bash
cd apps/api
pnpm prisma migrate dev --name m14_settings
# Verify the new table exists
pnpm prisma studio   # → settings table should appear
```

## 2. Seed default settings

```bash
cd apps/api
pnpm prisma db seed   # or: pnpm ts-node prisma/seed.ts
# Re-run safely; seedSettings() upsert is idempotent (update: {} preserves admin overrides)
```

Verify in Prisma Studio: 7 rows present (`company_name`, `logo_light`, `logo_dark`, `primary_color`, `timezone`, `first_day_of_week`, `date_format`). Only `logo_light` / `logo_dark` have `value = null`.

## 3. Start the API

```bash
pnpm dev   # at repo root, runs the api app via Turborepo
```

## 4. Smoke-test the endpoints

> Replace `$ADMIN_TOKEN` with a JWT from `/api/v1/auth/admin/login`. The cookie is set as `hrm_access_token`; for curl convenience the example uses the `Authorization: Bearer` header (mobile-style).

### 4a. Public endpoint (no auth)

```bash
curl -i http://localhost:3001/api/v1/settings/public
```

**Expected:**
- `200 OK`
- `Cache-Control: public, max-age=60`
- Body: `{ status: true, message: "...", data: { company_name: "My Company", logo_light_url: null, logo_dark_url: null, primary_color: "#3B82F6" } }`

### 4b. Admin GET

```bash
curl -i -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:3001/api/v1/admin/settings
```

**Expected:** `200 OK`, all 7 keys returned with `logo_light` and `logo_dark` as `null`.

### 4c. Admin GET without auth

```bash
curl -i http://localhost:3001/api/v1/admin/settings
```

**Expected:** `401 Unauthorized`, body `{ status: false, message: "...", errors: ... }`.

### 4d. Admin PATCH — happy path

```bash
curl -i -X PATCH \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"company_name":"Acme Corp","primary_color":"#FF0000","timezone":"Africa/Cairo"}' \
  http://localhost:3001/api/v1/admin/settings
```

**Expected:** `200 OK`, response data reflects the new values.

### 4e. Admin PATCH — invalid hex

```bash
curl -i -X PATCH \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"primary_color":"red"}' \
  http://localhost:3001/api/v1/admin/settings
```

**Expected:** `422 Unprocessable Entity`, `errors.primary_color` non-empty.

### 4f. Admin PATCH — invalid timezone

```bash
curl -i -X PATCH \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"timezone":"Mars/Olympus_Mons"}' \
  http://localhost:3001/api/v1/admin/settings
```

**Expected:** `422`, `errors.timezone` non-empty.

### 4g. Admin PATCH — attempt to set `logo_light` via PATCH

```bash
curl -i -X PATCH \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"logo_light":"some-uuid"}' \
  http://localhost:3001/api/v1/admin/settings
```

**Expected:** `200 OK`. Response data shows `logo_light` unchanged (the key was silently stripped at the DTO and filtered at the service per Business Rule #1).

### 4h. Logo upload — happy path (light)

```bash
curl -i -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "variant=light" \
  -F "file=@./test-logo.png" \
  http://localhost:3001/api/v1/admin/settings/logo
```

**Expected:** `201 Created`, body has `data.variant = "light"`, `data.file.url` resolvable.

### 4i. Logo upload — replacement (light)

Run 4h again with a different file. Expected: success; old file is deleted from storage. Verify `uploads/` (local driver) no longer contains the previous logo.

### 4j. Logo upload — too large (>2 MB)

```bash
# Create a 3 MB file
dd if=/dev/zero of=big.png bs=1M count=3
curl -i -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "variant=light" \
  -F "file=@./big.png" \
  http://localhost:3001/api/v1/admin/settings/logo
```

**Expected:** `413 Payload Too Large` (multer-level) or `422` if the multer limit is removed and post-parse check fires.

### 4k. Logo upload — invalid MIME

```bash
curl -i -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "variant=light" \
  -F "file=@./README.md" \
  http://localhost:3001/api/v1/admin/settings/logo
```

**Expected:** `422`, `errors.file` indicates allowed mimes.

### 4l. Logo upload — invalid variant

```bash
curl -i -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "variant=neon" \
  -F "file=@./test-logo.png" \
  http://localhost:3001/api/v1/admin/settings/logo
```

**Expected:** `422`, `errors.variant` enumerates `light` / `dark`.

### 4m. Logo delete — happy path

```bash
curl -i -X DELETE \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:3001/api/v1/admin/settings/logo/light
```

**Expected:** `204 No Content`. Subsequent GET `/admin/settings` shows `logo_light: null`.

### 4n. Logo delete — no logo present

Re-run 4m on the now-empty variant.

**Expected:** `404 Not Found`, body `{ status: false, message: "Logo not found", errors: ... }`.

### 4o. Public endpoint after branding change

```bash
curl -i http://localhost:3001/api/v1/settings/public
```

**Expected:** `200`, body reflects the latest `company_name`, `primary_color`, `logo_*_url`. Browser will cache for 60s but curl re-issues.

## 5. Run the unit tests

```bash
cd apps/api
pnpm jest src/setting
```

**Expected:** All `setting.service.spec.ts`, `setting.controller.spec.ts`, `setting-public.controller.spec.ts` pass.

## 6. Cleanup (optional)

```bash
cd apps/api
pnpm prisma migrate reset   # drops & re-creates DB, re-runs seeds
```

---

## What "done" looks like for this module

- All acceptance criteria in `spec.md` are checked off.
- `pnpm jest src/setting` is green.
- `pnpm --filter api typecheck` (or `pnpm --filter api build`) is green.
- `pnpm --filter @hrm/dto build` and `pnpm --filter @hrm/types build` are green (shared packages publish updated `.d.ts`).
- `git diff origin/main -- CLAUDE.md` shows **no changes** (Constitution Principle I).
