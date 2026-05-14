# M08 Contracts

**Feature:** M08 — Holiday API
**Date:** 2026-04-21

Two contract files cover every endpoint:

| File | Scope | Guards | Base Path |
|---|---|---|---|
| [admin-holidays.md](./admin-holidays.md) | HR Admin CRUD | `JwtAuthGuard` + `AdminGuard` + `PermissionsGuard` | `/api/v1/admin/holidays` |
| [employee-holidays.md](./employee-holidays.md) | Employee read-only | `JwtAuthGuard` + `EmployeeGuard` | `/api/v1/employee/holidays` |

## Response envelope (all endpoints)

Applied globally by `ResponseInterceptor` on success and `HttpExceptionFilter` on error.

```json
// Success
{ "status": true,  "message": "...", "data": ..., "meta": { ... } }

// Error
{ "status": false, "message": "...", "errors": { "field": ["msg"] } }
```

## Auth failure status codes

- Missing/invalid JWT → `401 Unauthorized`.
- Wrong user type (admin endpoint hit by employee, or vice versa) → `403 Forbidden`.
- Admin endpoint hit by an admin lacking the required `PERMISSIONS.HOLIDAYS_*` key → `403 Forbidden`.
