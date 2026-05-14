# Contract: Settings API (consumed from M14)

M027 does **not** create or modify any of these endpoints. This document is a frozen reference of the wire format the frontend depends on.

Base URL prefix: `/api/v1` (set globally by `app.setGlobalPrefix`). The frontend's `apiFetch` prepends this — paths below are written as the frontend uses them.

Common headers on every request:
- `Cookie: hrm_access_token=...` (httpOnly, set by login flow)
- `Accept-Language: en|ar` (set by `apiFetch` from active locale)

Response envelope (all endpoints):
```jsonc
// success
{ "status": true, "message": "...", "data": <T> }
// error
{ "status": false, "message": "...", "errors": { "field": ["..."] } }
```

---

## GET `/settings/public`

Returns the public-safe branding fields. Used by the dashboard shell to render the sidebar logo + primary color CSS variable for every authenticated admin, including those without `SETTINGS_VIEW`. The endpoint does not require any RBAC permission (and in M14 it is reachable without authentication so the login page can also brand itself).

**Permission**: none.

**Request**: no body, no query params.

**200 Response**:

```json
{
  "status": true,
  "message": "Public settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light_url": "https://.../logo-light.png",
    "logo_dark_url": null,
    "primary_color": "#3B82F6"
  }
}
```

**Type contract**: `PublicSettingsResource` from `@hrm/types`.

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 5xx | Backend failure | Shell falls back to compiled default theme; no toast (silent — branding is non-critical) |

**Caching strategy in M027**: `usePublicSettings()` with no `refetchInterval`. Invalidated by `useUpdateSettings`, `useUploadLogo`, `useDeleteLogo` so admin saves propagate to every consumer instantly.

---

## GET `/admin/settings`

Returns the full settings object for the current deployment.

**Permission**: `SETTINGS_VIEW`.

**Request**: no body, no query params.

**200 Response**:

```json
{
  "status": true,
  "message": "Settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light": {
      "id": "01HF...",
      "original_name": "logo-light.png",
      "url": "https://.../logo-light.png",
      "mime_type": "image/png",
      "size": 12480
    },
    "logo_dark": null,
    "primary_color": "#3B82F6",
    "timezone": "Africa/Cairo",
    "first_day_of_week": "sunday",
    "date_format": "DD/MM/YYYY",
    "jira_api_url": null,
    "jira_email": null,
    "jira_api_token": null,
    "jira_project_key": null
  }
}
```

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 401 | Missing/expired cookie | `apiFetch` auto-refresh; on failure, redirect to `/login` |
| 403 | Missing `SETTINGS_VIEW` | Show "Access denied" page (Settings nav already hidden by gate) |

---

## PATCH `/admin/settings`

Bulk-update non-Jira settings. Logos are NOT updated through this endpoint.

**Permission**: `SETTINGS_UPDATE`.

> NOTE: The M14 controller exposes this as `@Patch()`, not `@Put()`. The earlier spec text said PUT — that was incorrect. The frontend uses PATCH.

**Request body** (camelCase converted server-side; frontend sends snake_case):

```json
{
  "company_name": "Acme Corp",
  "primary_color": "#10B981",
  "timezone": "Asia/Riyadh",
  "first_day_of_week": "monday",
  "date_format": "YYYY-MM-DD"
}
```

All fields optional — only sent fields are updated. M027 sends all five together.

**200 Response**: `SettingsResource` (same shape as GET).

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 422 | Validation (e.g. invalid hex color, unknown timezone) | `errors` mapped to RHF via `setError` |
| 401 / 403 | Auth | as above |

---

## POST `/admin/settings/logo`

Upload a single logo variant.

**Permission**: `SETTINGS_UPDATE`.

**Request** — `multipart/form-data`:

```
file: <File>            # the image binary
variant: "light" | "dark"
```

**Constraints enforced server-side**:
- Size ≤ 2 MB
- MIME ∈ `image/jpeg`, `image/png`, `image/svg+xml`

**200 Response**:

```json
{
  "status": true,
  "message": "Logo uploaded",
  "data": {
    "variant": "light",
    "file": {
      "id": "01HF...",
      "original_name": "logo.png",
      "url": "https://.../logo.png",
      "mime_type": "image/png",
      "size": 12480
    }
  }
}
```

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 400 | Missing `file` or `variant` | Inline error; should not occur with client-side validation |
| 422 | Server rejects file (size/MIME) | Inline error from `errors.file[0]` |
| 401 / 403 | Auth | as above |

**Frontend pre-flight**: M027 enforces the same size + MIME rules client-side via `validateLogoFile` so invalid files never trigger an upload round-trip.

---

## DELETE `/admin/settings/logo/:variant`

Remove a single logo variant.

**Permission**: `SETTINGS_UPDATE`.

**Path params**: `variant` ∈ `light` | `dark`.

**200 Response**: `SettingsResource` (same shape as GET) — with the deleted variant set to `null`.

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 404 | Variant has no current logo | Treat as success (idempotent UX) |
| 401 / 403 | Auth | as above |

---

## Out of scope for M027 (NOT consumed)

These endpoints exist in M14 but M027 does not call them:
- `POST /admin/settings/jira` — Jira credential management is owned by M17 UI.
