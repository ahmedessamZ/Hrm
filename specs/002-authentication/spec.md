# M02 — Authentication System

**Status:** `not-started`
**Layer:** backend
**Depends on:** M01
**Required by:** M03, and all other modules that require authenticated access

---

## Clarifications

### Session 2026-04-12

- Q: What package/provider sends the forgot-password email? → A: `nodemailer` with SMTP env vars (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). Works with any SMTP provider (Gmail, Mailgun, SES, etc.).
- Q: Is `PasswordResetToken.token` stored raw or hashed in the DB? → A: Hashed — column renamed to `tokenHash @map("token_hash")` for consistency with `refresh_tokens.token_hash`.
- Q: Should the `Secure` cookie flag be always on or conditional? → A: Conditional — `secure: process.env.NODE_ENV === 'production'` so cookies work on `http://localhost` in development.
- Q: How are expired `refresh_tokens` and `password_reset_tokens` rows cleaned up? → A: Scheduled cron job via `@nestjs/schedule` — runs nightly, deletes all rows where `expires_at < NOW()`.
- Q: How is the initial admin created on a fresh deployment? → A: Prisma seed script (`prisma/seed.ts`) — upserts admin from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD` env vars, triggered via `pnpm db:seed`.

---

## Spec Summary

JWT-based authentication with two contexts: Admin (HR staff) and Employee (self-service portal). Access tokens are short-lived (15 min) and delivered as httpOnly cookies. Refresh tokens are long-lived (7 days), stored hashed in the database, and rotated on each refresh. Mobile clients can also use `Authorization: Bearer` headers. Login endpoints return the authenticated user's profile data. Employee auth includes forgot-password and reset-password flows.

This is a complete rewrite -- the old project used Laravel Sanctum with a single long-lived token. The new system uses JWT access/refresh token pairs with automatic rotation.

---

## Scope

### Prerequisites from M01

- **Add `PrismaModule` back to `AppModule`** — it was intentionally removed in M01 because `prisma generate` requires at least one model. M02 creates the first migration, so `PrismaModule` must be re-added to `apps/api/src/app.module.ts` at the start of this module.

### In scope

- `AuthModule` with `AdminAuthController` and `EmployeeAuthController`
- `TokenCleanupService` — nightly cron job (`@nestjs/schedule`) deleting expired rows from `refresh_tokens` and `password_reset_tokens`
- `POST /api/v1/auth/admin/login` -- authenticate admin, return JWT access + refresh tokens as httpOnly cookies, return admin profile in response body
- `POST /api/v1/auth/employee/login` -- authenticate employee, return JWT access + refresh tokens as httpOnly cookies, return employee profile in response body
- `POST /api/v1/auth/refresh` -- auto-detect auth context from cookie, validate refresh token against DB, rotate refresh token, return new access + refresh tokens
- `POST /api/v1/auth/logout` -- clear cookies, revoke refresh token in DB
- `POST /api/v1/auth/employee/forgot-password` -- generate reset token, send email
- `POST /api/v1/auth/employee/reset-password` -- validate token, update password, revoke all refresh tokens
- `JwtStrategy` (Passport) -- extract token from cookie or Authorization header
- `JwtAuthGuard` -- standard guard applied to protected routes
- `CurrentUser` decorator -- extract user from request
- Throttle: 5 attempts/minute on login, forgot-password, reset-password endpoints
- Suspended employee check (status !== 'active' returns 403)
- Zod validation schemas in `@hrm/dto` for all auth requests

### Out of scope

- RBAC and permission checks (M03)
- Admin or employee CRUD (M04+)
- OAuth / social login
- Two-factor authentication
- Email verification for admins
- Admin password reset (admins reset via `pnpm db:seed` re-run or direct DB update)
- Next.js login pages (M18+)

---

## Database Tables

### `refresh_tokens` (OWNED by this module -- create migration)

| Column       | Type         | Constraints                        |
|-------------|-------------|-----------------------------------|
| `id`        | `UUID`      | PK, default `uuid()`              |
| `token_hash`| `String`    | hashed refresh token, unique index |
| `user_id`   | `UUID`      | FK to admins.id or employees.id    |
| `user_type` | `String`    | `'admin'` or `'employee'`          |
| `expires_at`| `DateTime`  | token expiry timestamp             |
| `revoked`   | `Boolean`   | default `false`                    |
| `created_at`| `DateTime`  | default `now()`                    |
| `updated_at`| `DateTime`  | auto-updated                       |

Indexes:
- Unique index on `token_hash`
- Composite index on `(user_id, user_type)` for revoking all tokens per user
- Index on `expires_at` for cleanup jobs

### Tables READ by this module (owned by other modules)

| Table       | Module | Columns Used                                   |
|------------|--------|-----------------------------------------------|
| `admins`   | M04    | `id`, `email`, `password`, `name`, `status`   |
| `employees`| M04    | `id`, `email`, `password`, `name`, `status`, `employee_id`, `department_id`, `position_id` |

**Note:** Since M02 depends only on M01 and the `admins`/`employees` tables are owned by M04, the Prisma schema for this module must include minimal `Admin` and `Employee` models with only the columns needed for authentication. M04 will extend these models with full columns.

---

## Prisma Schema (this module's additions)

```prisma
model Admin {
  id        String   @id @db.Uuid
  email     String   @unique
  password  String
  name      String
  status    String   @default("active")
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("admins")
}

model Employee {
  id          String   @id @db.Uuid
  employeeId  String   @map("employee_id")
  email       String   @unique
  password    String
  name        String
  status      String   @default("active")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("employees")
}

model RefreshToken {
  id        String   @id @db.Uuid
  selector  String   @unique                       // randomBytes(8).toString('base64url') — lookup key in WHERE clause
  tokenHash String   @map("token_hash")             // sha256(rawToken) — comparison only; bcrypt not usable for lookup
  userId    String   @map("user_id") @db.Uuid
  userType  String   @map("user_type")
  expiresAt DateTime @map("expires_at")
  revoked   Boolean  @default(false)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([userId, userType])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

// Cookie value format: "{selector}.{rawToken}"
// Lookup: WHERE selector = ? → then verify sha256(rawToken) === tokenHash

model PasswordResetToken {
  id        String   @id @db.Uuid
  email     String   @unique               // one active reset token per employee; upsert is atomic
  tokenHash String   @unique @map("token_hash")  // sha256(rawToken) — deterministic, supports WHERE lookup
  expiresAt DateTime @map("expires_at")
  createdAt DateTime @default(now()) @map("created_at")

  @@map("password_reset_tokens")
}

// Storage: upsert({ where: { email }, update: { tokenHash, expiresAt }, create: { ... } })
// Lookup on reset: WHERE tokenHash = sha256(incomingToken)
```

---

## API Endpoints

| Method | Path                                    | Auth     | Description                                      |
|--------|-----------------------------------------|----------|--------------------------------------------------|
| POST   | `/api/v1/auth/admin/login`              | Public   | Authenticate admin, return profile + set cookies  |
| POST   | `/api/v1/auth/employee/login`           | Public   | Authenticate employee, return profile + set cookies|
| POST   | `/api/v1/auth/refresh`                  | Public*  | Rotate refresh token, return new token pair       |
| POST   | `/api/v1/auth/logout`                   | Authenticated | Clear cookies, revoke refresh token          |
| GET    | `/api/v1/auth/me`                       | Authenticated | Return current user profile                  |
| POST   | `/api/v1/auth/employee/forgot-password` | Public   | Send password reset email                        |
| POST   | `/api/v1/auth/employee/reset-password`  | Public   | Reset password with token                        |

*Refresh endpoint requires a valid (non-expired, non-revoked) refresh token cookie but does not require a valid access token.

All public auth endpoints use throttle middleware (5 attempts/minute per IP).

---

## JWT Configuration

| Parameter          | Value                        |
|-------------------|------------------------------|
| Algorithm         | HS256                        |
| Access token TTL  | 15 minutes                   |
| Refresh token TTL | 7 days                       |
| Access cookie     | `hrm_access_token`           |
| Refresh cookie    | `hrm_refresh_token`          |
| Cookie flags      | `httpOnly`, `Secure` (production only), `SameSite=Strict`, `Path=/` |
| Access cookie MaxAge  | 900 (15 min in seconds)  |
| Refresh cookie MaxAge | 604800 (7 days in seconds)|

### JWT Payload

```typescript
interface JwtPayload {
  sub: string;       // user UUID
  type: 'admin' | 'employee';
  iat: number;
  exp: number;
}
```

### Token Extraction Priority

1. `hrm_access_token` cookie (primary -- web apps)
2. `Authorization: Bearer <token>` header (fallback -- mobile apps)

---

## Response Shapes

### Admin Login Response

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

Headers: `Set-Cookie: hrm_access_token=<jwt>; ...` and `Set-Cookie: hrm_refresh_token=<token>; ...`

### Employee Login Response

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

Headers: same cookie pattern as admin login.

### Refresh Response

```json
{
  "status": true,
  "message": "Token refreshed",
  "data": null
}
```

Headers: new `Set-Cookie` for both access and refresh tokens.

### Logout Response

```json
{
  "status": true,
  "message": "Logged out successfully",
  "data": null
}
```

Headers: expired `Set-Cookie` to clear both cookies.

### Me Response

Same shape as login response data, based on user type.

### Forgot Password Response

```json
{
  "status": true,
  "message": "Password reset link sent",
  "data": null
}
```

### Reset Password Response

```json
{
  "status": true,
  "message": "Password reset successful",
  "data": null
}
```

---

## Validation Rules

### Admin Login (`auth.admin.login` Zod schema in `@hrm/dto`)

| Field      | Rules                          |
|-----------|-------------------------------|
| `email`   | required, valid email format   |
| `password`| required, string, min 1 char   |

### Employee Login (`auth.employee.login` Zod schema)

| Field      | Rules                          |
|-----------|-------------------------------|
| `email`   | required, valid email format   |
| `password`| required, string, min 1 char   |

### Forgot Password (`auth.employee.forgotPassword` Zod schema)

| Field    | Rules                                          |
|---------|-----------------------------------------------|
| `email` | required, valid email format                   |

Note: The endpoint always returns 200 regardless of whether the email exists (to prevent user enumeration). The service checks existence internally.

### Reset Password (`auth.employee.resetPassword` Zod schema)

| Field                 | Rules                                    |
|----------------------|------------------------------------------|
| `token`              | required, string                          |
| `password`           | required, string, min 8 characters        |
| `passwordConfirmation` | required, must match `password`        |

> `email` is **not** a request field. It is resolved server-side from `PasswordResetToken` via `WHERE tokenHash = sha256(token)`. Omitting it from the URL and request body prevents email leakage in server logs, browser history, and analytics.

---

## Error Responses

| Scenario                            | HTTP | Message                        |
|------------------------------------|------|-------------------------------|
| Invalid email or password           | 401  | `Invalid credentials`          |
| Account suspended                   | 403  | `Account is suspended`         |
| Validation error                    | 422  | `Validation failed` + errors   |
| Rate limit exceeded                 | 429  | `Too many attempts`            |
| Invalid/expired refresh token       | 401  | `Invalid refresh token`        |
| Invalid/expired reset token         | 422  | `Invalid or expired reset token`|
| Missing auth token                  | 401  | `Unauthorized`                 |

---

## NestJS Module Structure

```
apps/api/src/auth/
├── auth.module.ts
├── controllers/
│   ├── admin-auth.controller.ts
│   ├── employee-auth.controller.ts
│   └── auth.controller.ts            # refresh, logout, me
├── services/
│   ├── auth.service.ts                # login logic, token generation
│   ├── token.service.ts               # JWT sign/verify, refresh token CRUD
│   └── password-reset.service.ts      # forgot/reset password logic
├── strategies/
│   └── jwt.strategy.ts               # Passport JWT strategy
├── guards/
│   └── jwt-auth.guard.ts             # extends AuthGuard('jwt')
├── decorators/
│   ├── current-user.decorator.ts     # @CurrentUser() param decorator
│   └── public.decorator.ts           # @Public() to skip auth
├── interfaces/
│   ├── jwt-payload.interface.ts
│   └── auth-user.interface.ts
└── dto/
    └── index.ts                       # re-exports from @hrm/dto
```

### Shared DTO schemas (`packages/dto/src/auth/`)

```
packages/dto/src/auth/
├── admin-login.schema.ts
├── employee-login.schema.ts
├── forgot-password.schema.ts
├── reset-password.schema.ts
└── index.ts
```

---

## Implementation Notes

### Refresh Token Rotation

On every `/api/v1/auth/refresh` call:
1. Read `hrm_refresh_token` from cookie
2. Hash the token and look it up in `refresh_tokens` table
3. Verify: not revoked, not expired, user exists and is active
4. Mark the old token as revoked
5. Generate a new refresh token, hash and store it
6. Generate a new access token
7. Set both as cookies in the response

If the same refresh token is used twice (replay attack), revoke ALL refresh tokens for that user and return 401.

### Password Hashing

Use `bcrypt` (via `bcryptjs` npm package) with 12 salt rounds for:
- Verifying login passwords
- Hashing refresh tokens before DB storage
- Hashing new passwords on reset

### Forgot Password Flow

1. Look up employee by email
2. If not found, still return 200 (prevent enumeration)
3. Upsert reset token record — `upsert({ where: { email }, update: { tokenHash, expiresAt }, create: { ... } })` — atomic, prevents duplicate rows on concurrent requests
4. Generate a cryptographic random token (64 hex chars via `randomBytes(32).toString('hex')`)
5. Store `sha256(rawToken)` as `tokenHash` with email and expiry (1 hour)
6. Send email via `nodemailer` (SMTP) with reset link: `{FRONTEND_URL}/portal/reset-password?token={raw_token}` — no `email` in URL (prevents log leakage)
7. Return 200

**Email config env vars:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `FRONTEND_URL`

### Reset Password Flow

1. Validate input (email, token, password, passwordConfirmation)
2. Find the reset token record by email
3. Verify the token matches (compare hashed)
4. Verify not expired (1 hour TTL)
5. Update employee password (bcrypt hash)
6. Delete the reset token record
7. Revoke all existing refresh tokens for this employee
8. Return 200

---

## Old Code Reference

The legacy authentication lives in:
- `old-code/filament-hrm/app/Http/Controllers/Api/V1/Auth/` -- Sanctum-based login/logout
- `old-code/filament-hrm/app/Models/Admin.php` -- admin model with `HasRoles` trait
- `old-code/filament-hrm/app/Models/Employee.php` -- employee model with `HasApiTokens`

Key differences from old code:
- Old: single Sanctum token (30-day lifetime), stored in `personal_access_tokens`
- New: JWT access token (15 min) + rotated refresh token (7 days) in `refresh_tokens`
- Old: separate `hrm_admin_token` and `hrm_employee_token` cookies
- New: single `hrm_access_token` cookie (JWT payload contains `type` field to distinguish)
- Old: Laravel guards (`admin-api`, `employee-api`)
- New: single JWT strategy, user type determined from JWT payload `type` field

---

## Acceptance Criteria

- [ ] `POST /api/v1/auth/admin/login` with valid credentials returns 200 with admin profile
- [ ] `POST /api/v1/auth/admin/login` sets `hrm_access_token` httpOnly cookie with JWT (15 min MaxAge)
- [ ] `POST /api/v1/auth/admin/login` sets `hrm_refresh_token` httpOnly cookie (7 day MaxAge)
- [ ] `POST /api/v1/auth/admin/login` with wrong password returns 401
- [ ] `POST /api/v1/auth/admin/login` with non-existent email returns 401
- [ ] `POST /api/v1/auth/admin/login` for suspended admin returns 403
- [ ] `POST /api/v1/auth/employee/login` with valid credentials returns 200 with employee profile
- [ ] `POST /api/v1/auth/employee/login` sets both httpOnly cookies
- [ ] `POST /api/v1/auth/employee/login` for suspended employee returns 403
- [ ] `POST /api/v1/auth/refresh` with valid refresh token returns new token pair
- [ ] `POST /api/v1/auth/refresh` rotates the refresh token (old token revoked, new token stored)
- [ ] `POST /api/v1/auth/refresh` with revoked refresh token returns 401 and revokes ALL user tokens (replay detection)
- [ ] `POST /api/v1/auth/refresh` with expired refresh token returns 401
- [ ] `POST /api/v1/auth/refresh` auto-detects user type from stored refresh token
- [ ] `POST /api/v1/auth/logout` clears both cookies (expired Set-Cookie headers)
- [ ] `POST /api/v1/auth/logout` revokes the current refresh token in the database
- [ ] `POST /api/v1/auth/logout` without valid access token returns 401
- [ ] `GET /api/v1/auth/me` returns current user profile based on JWT type
- [ ] `GET /api/v1/auth/me` without valid access token returns 401
- [ ] `POST /api/v1/auth/employee/forgot-password` with valid email sends reset email
- [ ] `POST /api/v1/auth/employee/forgot-password` with unknown email still returns 200 (no enumeration)
- [ ] `POST /api/v1/auth/employee/reset-password` with valid token resets password
- [ ] `POST /api/v1/auth/employee/reset-password` with expired token (>1 hour) returns 422
- [ ] `POST /api/v1/auth/employee/reset-password` with invalid token returns 422
- [ ] `POST /api/v1/auth/employee/reset-password` revokes all existing refresh tokens for the employee
- [ ] No token values appear in any JSON response body -- only in `Set-Cookie` headers
- [ ] JWT payload contains `sub` (user UUID) and `type` ('admin' or 'employee')
- [ ] Token extraction works from both cookie and Authorization header (cookie takes priority)
- [ ] All public auth endpoints are rate-limited (5 attempts/minute per IP) and return 429 when exceeded
- [ ] Validation errors return 422 with field-level error messages
- [ ] Zod schemas are shared between `@hrm/dto` and the NestJS validation pipe
- [ ] Password reset token expires after 1 hour
- [ ] `pnpm db:seed` creates initial admin from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD` env vars (idempotent upsert)
- [ ] Nightly cron job deletes expired rows from `refresh_tokens` and `password_reset_tokens`
- [ ] Reset email is sent via nodemailer SMTP — link format: `{FRONTEND_URL}/portal/reset-password?token={raw}&email={email}`
- [ ] Cookie `Secure` flag is `true` in production, `false` in development

---

## Log

| Date | Event | Notes |
|------|-------|-------|
| 2026-05-12 | Enhancement | Admin forgot-password / reset-password flow added: `POST /auth/admin/forgot-password` + `POST /auth/admin/reset-password` endpoints reusing `PasswordResetService`; Prisma schema adds `user_type` discriminator to `password_reset_tokens` table; frontend pages `(auth)/forgot-password/` + `(auth)/reset-password/` with `AdminForgotPasswordForm` / `AdminResetPasswordForm`; "Forgot password?" link in `LoginForm`. Middleware rewritten to attempt silent token refresh via `POST /auth/refresh` when `hrm_access_token` is absent but `hrm_refresh_token` exists. |
