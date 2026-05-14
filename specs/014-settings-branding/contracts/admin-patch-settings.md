# Contract: PATCH /api/v1/admin/settings

**Operation:** `bulkUpdate`  
**Auth:** `JwtAuthGuard` (global) + `AdminGuard`  
**Permissions:** Admin user type. No specific RBAC permission key.

> **Method**: `PATCH`. (Spec line 21 historically said "PUT" — resolved by Clarification 2026-04-27 Q1: PATCH for partial-update semantics.)

## Request

| Header | Value |
|---|---|
| `Authorization` / Cookie | Required (admin) |
| `Content-Type` | `application/json` |

### Body — `UpdateSettingsDto` (all fields optional, validated by `UpdateSettingsSchema`)

```json
{
  "company_name": "Acme Corp",
  "primary_color": "#FF0000",
  "timezone": "Africa/Cairo",
  "first_day_of_week": "monday",
  "date_format": "DD/MM/YYYY"
}
```

### Validation rules

| Field | Rule |
|---|---|
| `company_name` | string, length 1–255 |
| `primary_color` | string matching `/^#[0-9A-Fa-f]{6}$/` |
| `timezone` | string ∈ `Intl.supportedValuesOf('timeZone')` |
| `first_day_of_week` | enum: `sunday` \| `monday` \| `saturday` |
| `date_format` | enum: `YYYY-MM-DD` \| `DD/MM/YYYY` \| `MM/DD/YYYY` \| `DD-MM-YYYY` |

> `logo_light` / `logo_dark` in the body are silently stripped (key not in schema). They remain settable only via the dedicated logo upload/delete endpoints.

## Response — 200 OK

Returns the full updated settings object — same shape as `GET /admin/settings` (see `admin-get-settings.md`).

## Errors

| Status | When |
|---|---|
| `401` | Missing / invalid JWT |
| `403` | Not an admin |
| `422` | Validation failure on the shape of provided known keys only (unknown keys are silently stripped, not rejected). Body: `{ status:false, message:"Validation failed", errors:{ <field>: [<message>] } }` |
| `500` | DB failure |

## Behavior

- Persistence uses `prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })` per provided key.
- Non-provided keys are untouched.
- Unknown keys are silently stripped by Zod and additionally filtered by the service against `PREDEFINED_KEYS`. They never reach the persistence layer and produce no error.
- Last-write-wins under concurrent admin updates (no optimistic lock).
