# API Contracts: M02 — Authentication

**Base path**: `/api/v1/auth`  
**Global response wrapper**: `{ status: boolean, message: string, data: T | null }`  
**Cookie names**: `hrm_access_token` (15 min), `hrm_refresh_token` (7 days)

---

## POST `/api/v1/auth/admin/login`

**Auth**: Public  
**Throttle**: 5 req / 60 sec / IP

### Request

```json
{
  "email": "hr@company.com",
  "password": "secret123"
}
```

| Field | Type | Rules |
|---|---|---|
| `email` | string | required, valid email |
| `password` | string | required, min 1 char — no format policy enforced at login; raw value is compared against stored bcrypt hash |

### Response — 200 OK

```json
{
  "status": true,
  "message": "Login successful",
  "data": {
    "id": "uuid",
    "name": "Ahmed HR Manager",
    "email": "hr@company.com",
    "status": "active"
  }
}
```

**Set-Cookie headers** (both on success):
```
hrm_access_token=<jwt>;      HttpOnly; SameSite=Strict; Path=/; Max-Age=900    [Secure in production]
hrm_refresh_token=<sel.tok>; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800 [Secure in production]
```

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| Wrong email or password | 401 | `Invalid credentials` |
| Account suspended | 403 | `Account is suspended` |
| Validation error | 422 | `Validation failed` + `errors` |
| Rate limit exceeded | 429 | `Too many attempts` |

---

## POST `/api/v1/auth/employee/login`

**Auth**: Public  
**Throttle**: 5 req / 60 sec / IP

### Request

```json
{
  "email": "ahmed@company.com",
  "password": "secret123"
}
```

Same validation rules as admin login.

### Response — 200 OK

```json
{
  "status": true,
  "message": "Login successful",
  "data": {
    "id": "uuid",
    "employeeId": "EMP-001",
    "name": "Ahmed Essam",
    "email": "ahmed@company.com",
    "status": "active"
  }
}
```

**Set-Cookie headers**: same pattern as admin login.

### Error Responses

Same as admin login (401 / 403 / 422 / 429).

---

## POST `/api/v1/auth/refresh`

**Auth**: Requires valid `hrm_refresh_token` cookie  
**Throttle**: 20 req / 60 sec / IP — moderate limit to prevent selector brute-force; looser than login

### Request

No body. Refresh token is read from the `hrm_refresh_token` cookie.

### Response — 200 OK

```json
{
  "status": true,
  "message": "Token refreshed",
  "data": null
}
```

**Set-Cookie headers**: new `hrm_access_token` + new `hrm_refresh_token` (old refresh token is rotated).

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| Missing or malformed cookie | 401 | `Invalid refresh token` |
| Token expired | 401 | `Invalid refresh token` |
| Token revoked (normal rotation) | 401 | `Invalid refresh token` |
| Token replayed — all user tokens revoked | 401 | `Invalid refresh token` |

---

## POST `/api/v1/auth/logout`

**Auth**: `JwtAuthGuard` (requires valid `hrm_access_token`)  
**Throttle**: No

### Request

No body. Access token validated via cookie/header. Refresh token cookie read for best-effort revocation.

### Response — 200 OK (always, as long as access token is valid)

```json
{
  "status": true,
  "message": "Logged out successfully",
  "data": null
}
```

**Side effects**:
1. **Best-effort DB revocation**: if `hrm_refresh_token` cookie is present and selector is found in DB → mark row `revoked = true`. If cookie is absent, expired, or selector not found → skip silently. Never fails logout.
2. **Clear both cookies** (always):

```
hrm_access_token=;  HttpOnly; SameSite=Strict; Max-Age=0; Path=/  [Secure in production]
hrm_refresh_token=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/  [Secure in production]
```

> Cookie clearing attributes must mirror the set attributes exactly (`SameSite=Strict` included) — some browsers reject the clear if attributes differ.

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| No valid access token | 401 | `Unauthorized` |

---

## GET `/api/v1/auth/me`

**Auth**: `JwtAuthGuard`  
**Throttle**: No

### Request

No body. Identity resolved from JWT `sub` + `type` fields. **The service re-queries the DB** — does not trust the JWT payload alone, so a suspended user is caught even with a still-valid token.

### Response — 200 OK

Admin context:
```json
{
  "status": true,
  "message": "Operation successful",
  "data": {
    "id": "uuid",
    "name": "Ahmed HR Manager",
    "email": "hr@company.com",
    "status": "active"
  }
}
```

Employee context:
```json
{
  "status": true,
  "message": "Operation successful",
  "data": {
    "id": "uuid",
    "employeeId": "EMP-001",
    "name": "Ahmed Essam",
    "email": "ahmed@company.com",
    "status": "active"
  }
}
```

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| No valid access token | 401 | `Unauthorized` |
| Valid token but account suspended | 403 | `Account is suspended` |

---

## POST `/api/v1/auth/employee/forgot-password`

**Auth**: Public  
**Throttle**: 5 req / 60 sec / IP

### Request

```json
{
  "email": "ahmed@company.com"
}
```

| Field | Type | Rules |
|---|---|---|
| `email` | string | required, valid email |

### Response — 200 OK (always, regardless of whether email exists — prevents enumeration)

```json
{
  "status": true,
  "message": "Password reset link sent",
  "data": null
}
```

**Side effect** (if employee email found): upsert a `PasswordResetToken` record and send SMTP email. Reset link:
```
{FRONTEND_URL}/portal/reset-password?token={rawToken}
```

No `email` in query string — server resolves it from the DB record via `tokenHash`.

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| Validation error | 422 | `Validation failed` |
| Rate limit exceeded | 429 | `Too many attempts` |

---

## POST `/api/v1/auth/employee/reset-password`

**Auth**: Public  
**Throttle**: 5 req / 60 sec / IP

### Request

```json
{
  "token": "raw-64-hex-char-token",
  "password": "NewPassword123!",
  "passwordConfirmation": "NewPassword123!"
}
```

> ⚠️ **Correction vs. spec**: `email` field dropped. Email is resolved server-side from `PasswordResetToken` via `WHERE tokenHash = sha256(token)`.

| Field | Type | Rules |
|---|---|---|
| `token` | string | required |
| `password` | string | required, min 8 chars |
| `passwordConfirmation` | string | required, must equal `password` |

### Response — 200 OK

```json
{
  "status": true,
  "message": "Password reset successful",
  "data": null
}
```

**Side effects on success**:
1. Employee password updated (bcrypt hash, cost=12)
2. Reset token record deleted from `password_reset_tokens`
3. All `refresh_tokens` for this employee revoked (`UPDATE SET revoked = true WHERE userId = ? AND userType = 'employee'`)

### Error Responses

| Scenario | HTTP | `message` |
|---|---|---|
| Token not found or expired | 422 | `Invalid or expired reset token` |
| `password` ≠ `passwordConfirmation` | 422 | `Validation failed` |
| Validation error | 422 | `Validation failed` |
| Rate limit exceeded | 429 | `Too many attempts` |

> **Convention note**: 422 is used for invalid/expired token (business-logic failure on a syntactically valid request), consistent with how the rest of the API uses 422. If the team prefers 400 for invalid tokens, align this before implementation is locked in.

---

## JWT Payload Reference

```typescript
interface JwtPayload {
  sub: string;                    // user UUID
  type: 'admin' | 'employee';     // context
  iat: number;
  exp: number;
}
```

Token extracted from `hrm_access_token` cookie first; falls back to `Authorization: Bearer <token>` for mobile clients.

---

## Zod Schema Location

All request schemas live in `packages/dto/src/auth/`:

| Endpoint | File | Schema name | Notes |
|---|---|---|---|
| `POST /auth/admin/login` | `admin-login.schema.ts` | `AdminLoginSchema` | |
| `POST /auth/employee/login` | `employee-login.schema.ts` | `EmployeeLoginSchema` | |
| `POST /auth/employee/forgot-password` | `forgot-password.schema.ts` | `ForgotPasswordSchema` | |
| `POST /auth/employee/reset-password` | `reset-password.schema.ts` | `ResetPasswordSchema` | |
| `POST /auth/refresh` | — | — | No body — no schema needed |
| `POST /auth/logout` | — | — | No body — no schema needed |
| `GET /auth/me` | — | — | No body — no schema needed |
