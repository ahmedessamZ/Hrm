# Phase 1 — Consumed API Contracts

M28 is a frontend module — it **exposes no new endpoints**. This file pins the contracts of every API endpoint M28 calls so any future drift (in M02 or M04 or M16) is caught against this artifact.

All endpoints assume:
- `credentials: 'include'` (cookies forwarded — `hrm_access_token`).
- `Accept-Language: <locale>` from `next-intl`.
- Response envelope: `{ status: boolean, message: string, data: T, errors?: Record<string, string[]> }`.
- 401 → silent refresh by `apiFetch`, redirect to `/<locale>/portal/login` if refresh fails.
- 422 → field errors surfaced via `react-hook-form` `setError`.
- 429 → `pushToast` with backend message (already translated server-side).
- 5xx → generic translated error toast.

---

## `POST /api/v1/auth/employee/login`

**Auth:** Public (`@Public()` on backend).
**Body:**
```json
{ "email": "ahmed@company.com", "password": "..." }
```
Validated by `EmployeeLoginSchema` from `@hrm/dto` (camelCase field names).

**200 OK:** `{ status: true, message, data: EmployeeProfile }` — backend has set `hrm_access_token` + `hrm_refresh_token` cookies.
**401 Unauthorized:** invalid credentials → render translated invalid-credentials text under the form.
**403 Forbidden:** account suspended → render translated account-suspended text under the form.
**422 Unprocessable:** field errors → `setError`.
**429 Too Many Requests:** throttled → toast with backend message.

**UI side-effect on 200:** `router.replace('/portal')` — the RSC layout will fetch the profile and hydrate the store.

---

## `POST /api/v1/auth/logout`

**Auth:** Authenticated.
**Body:** empty.

**200 OK:** backend clears cookies + revokes refresh token.

**UI side-effect:** clear `usePortalAuthStore`, clear `queryClient`, `router.replace('/portal/login')`. **Side-effect runs even on failure** so the user is never trapped in an authenticated UI when the server already considers them logged out.

---

## `POST /api/v1/auth/refresh`

**Not called directly by M28.** Used internally by `apiFetch` on 401. Documented here for completeness.

---

## `POST /api/v1/auth/employee/forgot-password`

**Auth:** Public.
**Body:**
```json
{ "email": "ahmed@company.com" }
```
Validated by `ForgotPasswordSchema` from `@hrm/dto`.

**200 OK:** Always returns success, even when the email is unknown (M02 anti-enumeration). UI: render confirmation message.
**429 Too Many Requests:** Toast with the backend's `tooManyAttempts` message (already localized; ICU `{seconds}` interpolation handled server-side per `nestjs-i18n`).

---

## `POST /api/v1/auth/employee/reset-password`

**Auth:** Public.
**Body:**
```json
{ "token": "...", "password": "...", "passwordConfirmation": "..." }
```
**Note field casing:** `passwordConfirmation` (camelCase), per `ResetPasswordSchema` in `@hrm/dto`. Spec's `password_confirmation` was illustrative.

Validated by `ResetPasswordSchema` (refines that `password === passwordConfirmation`).

**200 OK:** UI redirects to `/portal/login` with a translated success toast.
**400 Bad Request — invalid/expired token (`messageKey: 'auth.invalid_or_expired_token'`):** UI swaps the form for the "Request New Link" CTA.
**422 Unprocessable:** field errors → `setError`.

---

## `GET /api/v1/employee/profile`

**Auth:** Authenticated (employee).

**200 OK:**
```json
{
  "status": true,
  "message": "...",
  "data": {
    "id": "uuid",
    "employeeId": "EMP005",
    "name": "Ahmed Essam",
    "email": "ahmed@company.com",
    "status": "active",
    "avatarUrl": "https://...",            // optional, may be null
    "department": { "id": "...", "name": "Engineering" },  // optional, may be null
    "position":   { "id": "...", "name": "Senior Developer" } // optional, may be null
  }
}
```

The three optional fields are **additions to `@hrm/types EmployeeProfile`** made by this module (see plan.md → Files to Modify). The backend (M02 / M04) is free to populate or omit them.

**Called from:**
- RSC: `apps/web/app/[locale]/portal/(portal)/layout.tsx` via `serverApiFetch`. On 401 → `redirect('/<locale>/portal/login')`.
- Client (M31): `usePortalProfile()` via `apiFetch` (this module ships the hook but does not call it).

---

## `GET /api/v1/employee/notifications/unread-count`

**Auth:** Authenticated (employee).

**200 OK:**
```json
{ "status": true, "data": { "unread_count": 3 } }
```

**Field casing note:** the notification controller (`apps/api/src/notification/notification-employee.controller.ts`) does NOT pass its payload through the camelCase serializer used by other endpoints — the wire format is snake_case (`unread_count`). M28 types match the wire format.

**Polling:** Every 60 s; paused when document is hidden (TanStack Query default).

---

## Endpoints owned by M28 — NONE

This module does not create any HTTP endpoints, GraphQL fields, or RPC handlers.
