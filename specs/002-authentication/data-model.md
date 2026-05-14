# Data Model: M02 — Authentication System

**Branch**: `002-authentication` | **Date**: 2026-04-12

---

## Overview

Four Prisma models are added by this module:

| Model | Table | Owned By | Purpose |
|---|---|---|---|
| `Admin` | `admins` | M02 (stub), M04 (full) | HR staff accounts |
| `Employee` | `employees` | M02 (stub), M04 (full) | Employee accounts |
| `RefreshToken` | `refresh_tokens` | M02 | JWT refresh token storage |
| `PasswordResetToken` | `password_reset_tokens` | M02 | Employee password reset flow |

`Admin` and `Employee` are **stub models** — M02 creates the tables with only the columns needed for authentication. M04 extends them with full columns (department, position, avatar, etc.).

---

## Corrections vs. `spec.md`

| # | Location | Spec says | Actual implementation | Reason |
|---|---|---|---|---|
| 1 | `RefreshToken` | `tokenHash String @unique` | `selector String @unique` + `tokenHash String` | bcrypt is non-deterministic; can't query by hash. Selector+SHA-256 pattern required. |
| 2 | `PasswordResetToken` | `email` plain field + delete-then-insert | `email @unique` + `upsert` | Race condition: two simultaneous forgot-password requests could both insert. Upsert is atomic. |
| 3 | `Employee` | `employeeId String` | `employeeId String @unique` | HR IDs (EMP-001) are intended to be unique identifiers. |
| 4 | `PasswordResetToken` | `@@index([tokenHash])` | `tokenHash String @unique` | Uniqueness makes intent explicit and adds a safety net; SHA-256 collisions are not the concern but duplicate storage is. |
| 5 | Reset URL | `?token={raw}&email={email}` | `?token={raw}` only | Email in query string leaks to server logs, browser history, analytics. Email is resolved from DB via the token. |

---

## Entity Definitions

### Admin

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `String` | PK, UUID, id injected by IdGeneratorService | |
| `email` | `String` | `@unique` | Login identifier |
| `password` | `String` | — | bcrypt hash, cost=12 |
| `name` | `String` | — | Display name |
| `status` | `String` | `@default("active")` | `'active'` \| `'suspended'` |
| `createdAt` | `DateTime` | `@default(now())` | |
| `updatedAt` | `DateTime` | `@updatedAt` | |

**Status transitions**: `active` ↔ `suspended` (managed by M04 admin CRUD). Login check: `status !== 'active'` → 403.

---

### Employee

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `String` | PK, UUID, id injected by IdGeneratorService | |
| `employeeId` | `String` | `@unique` | HR-assigned ID (e.g. `EMP-001`) — unique across the deployment |
| `email` | `String` | `@unique` | Login identifier |
| `password` | `String` | — | bcrypt hash, cost=12 |
| `name` | `String` | — | Display name |
| `status` | `String` | `@default("active")` | `'active'` \| `'suspended'` |
| `createdAt` | `DateTime` | `@default(now())` | |
| `updatedAt` | `DateTime` | `@updatedAt` | |

**Notes**:
- `employeeId` is returned in the login response body but is not used as a login credential
- Forgot-password / reset-password applies to employees only, not admins

---

### RefreshToken

> ⚠️ **Schema differs from spec**: `spec.md` shows `tokenHash String @unique`. Replaced by `selector + tokenHash` two-field approach. See `research.md §2` for full explanation.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `String` | PK, UUID | |
| `selector` | `String` | `@unique` | `nanoid(16)` — stored as cookie prefix, used for `WHERE selector = ?` |
| `tokenHash` | `String` | — | `sha256(rawToken)` — compared against `sha256(incoming)` |
| `userId` | `String` | UUID (no FK) | References `admins.id` or `employees.id` — polymorphic, no constraint |
| `userType` | `String` | — | `'admin'` \| `'employee'` — disambiguates which table to query |
| `expiresAt` | `DateTime` | — | `now() + 7 days` at creation |
| `revoked` | `Boolean` | `@default(false)` | Set to `true` on rotation, logout, or replay detection |
| `createdAt` | `DateTime` | `@default(now())` | |
| `updatedAt` | `DateTime` | `@updatedAt` | |

**Indexes**:
- `@unique` on `selector` — primary lookup
- Composite `@@index([userId, userType])` — revoke all tokens for a user
- `@@index([expiresAt])` — nightly cleanup query

**Cookie value stored**: `{selector}.{rawToken}`

**Lookup + verify flow**:
```
cookie = "abc123xyz.deadbeef..."
selector = "abc123xyz"
rawToken = "deadbeef..."
WHERE selector = "abc123xyz"
THEN: sha256("deadbeef...") === row.tokenHash
```

---

### PasswordResetToken

> ⚠️ **Schema differs from spec**: Added `@unique` on `email` (race-condition fix) and `@unique` on `tokenHash`. Reset URL no longer includes `email` in query string.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `String` | PK, UUID | |
| `email` | `String` | `@unique` | One active reset token per employee — upsert guarantees atomicity |
| `tokenHash` | `String` | `@unique` | `sha256(rawToken)` — deterministic, supports `WHERE tokenHash = sha256(incoming)` |
| `expiresAt` | `DateTime` | — | `now() + 1 hour` |
| `createdAt` | `DateTime` | `@default(now())` | |

**No `updatedAt`** — tokens are write-once. The upsert updates `tokenHash` and `expiresAt` in-place.

**Upsert pattern** (atomic, no race condition):
```typescript
await prisma.passwordResetToken.upsert({
  where: { email },
  update: { tokenHash, expiresAt },
  create: { email, tokenHash, expiresAt },
});
```

**Reset URL format**: `{FRONTEND_URL}/portal/reset-password?token={rawToken}`
- No `email` in URL — the `PasswordResetToken` record holds the email; server resolves it via `WHERE tokenHash = sha256(incoming)`

**Reset-password request body** (corrected from spec):
```
token    — required, string (raw token from URL)
password — required, string, min 8 chars
passwordConfirmation — required, must match password
```
The `email` field is **dropped** from the request (spec has it; implementation doesn't need it).

---

## Prisma Schema (complete M02 addition)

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
  id         String   @id @db.Uuid
  employeeId String   @unique @map("employee_id")
  email      String   @unique
  password   String
  name       String
  status     String   @default("active")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  @@map("employees")
}

model RefreshToken {
  id        String   @id @db.Uuid
  selector  String   @unique
  tokenHash String   @map("token_hash")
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

model PasswordResetToken {
  id        String   @id @db.Uuid
  email     String   @unique
  tokenHash String   @unique @map("token_hash")
  expiresAt DateTime @map("expires_at")
  createdAt DateTime @default(now()) @map("created_at")

  @@map("password_reset_tokens")
}
```

---

## Relationships

```
Admin          ─(userId + userType='admin')──→  RefreshToken (0..*)
Employee       ─(userId + userType='employee')─→ RefreshToken (0..*)
Employee.email ─────────────────────────────→  PasswordResetToken (0..1)
```

No Prisma `@relation` annotations — polymorphic reference resolved in application code via `userType`.

---

## Key Constraints Summary

| Rule | Enforcement |
|---|---|
| One active reset token per employee | `email @unique` on `PasswordResetToken` + upsert |
| Refresh token lookup by selector, not hash | `selector @unique`, tokenHash is comparison-only |
| Replay attack: revoked token reused → revoke all | Application logic in `TokenService` |
| Suspended user → 403 on login | Checked in `AuthService` after credential validation |
| Passwords stored as bcrypt hash, cost=12 | `AuthService` + `PasswordResetService` |
| Expired token cleanup | Nightly cron in `TokenCleanupService` |
| HR employee IDs are unique across deployment | `employeeId @unique` on `Employee` |
