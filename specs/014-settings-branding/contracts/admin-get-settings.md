# Contract: GET /api/v1/admin/settings

**Operation:** `getAll`  
**Auth:** `JwtAuthGuard` (global) + `AdminGuard`  
**Permissions:** Admin user type. No specific RBAC permission key — admin-only.

## Request

| Header / Param | Notes |
|---|---|
| `Authorization: Bearer <jwt>` *or* `Cookie: hrm_access_token=<jwt>` | Required |
| Body | None |
| Query | None |

## Response — 200 OK

```json
{
  "status": true,
  "message": "Settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "url": "https://storage.example.com/branding/.../logo-light.png",
      "original_name": "logo-light.png",
      "mime_type": "image/png",
      "size": 102400
    },
    "logo_dark": null,
    "primary_color": "#3B82F6",
    "timezone": "Africa/Cairo",
    "first_day_of_week": "sunday",
    "date_format": "DD/MM/YYYY"
  }
}
```

- `logo_light` / `logo_dark`: `FileResource` (per `packages/types/src/file.ts`) or `null` when no logo is uploaded for that variant.
- All non-logo keys are non-null after first deployment (seeded with defaults).
- If a logo's underlying `File` row was deleted out-of-band (orphan setting), the resolver returns `null` and the service logs a warning.

## Errors

| Status | When |
|---|---|
| `401` | Missing / invalid JWT |
| `403` | Authenticated user is not an admin |
| `500` | DB / storage failure (logged, generic message) |

## Notes

- Returns the full settings object even if no PATCH has been issued (defaults from seed).
- Logo URL freshness is bounded by storage driver semantics (signed URL TTL for S3, deterministic public URL for local driver).
