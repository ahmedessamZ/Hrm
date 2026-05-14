# Contract: GET /api/v1/settings/public

**Operation:** `getPublic`  
**Auth:** `@Public()` — bypasses the global `JwtAuthGuard`. No authentication required.  
**Throttling:** Application-wide `@nestjs/throttler` defaults (60s window, 100 req). No dedicated `@Throttle()`.

## Request

| Header / Param | Notes |
|---|---|
| Auth | None — open endpoint |
| Body | None |
| Query | None |

## Response — 200 OK

```json
{
  "status": true,
  "message": "Public settings retrieved",
  "data": {
    "company_name": "Acme Corp",
    "logo_light_url": "https://storage.example.com/branding/.../logo-light.png",
    "logo_dark_url": null,
    "primary_color": "#3B82F6"
  }
}
```

### Required headers on the response

| Header | Value |
|---|---|
| `Cache-Control` | `public, max-age=60` |

(Set via `@Header('Cache-Control', 'public, max-age=60')` on the controller method — Clarification Q4.)

## Errors

| Status | When |
|---|---|
| `429` | Global throttler tripped |
| `500` | DB / storage failure |

## Exposure surface

Only the four fields listed above are returned. **`timezone`, `first_day_of_week`, `date_format` are intentionally excluded** — the public endpoint is for the login page's branding chrome, not application configuration.

## Notes

- Login page should consume this once on first paint and rely on browser caching for the next 60s.
- After a logo upload/delete, callers may see stale data for up to ~60s due to `max-age=60`. This is by design.
