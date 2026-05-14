# Implementation Plan — M033: Azure AD Integration

**Branch**: `033-azure-ad-integration` | **Date**: 2026-05-12 | **Spec**: `specs/033-azure-ad-integration/spec.md`

---

## Summary

Integrates the HRM platform with Microsoft Azure AD / Entra ID to deliver two capabilities: (1) OIDC-based SSO for admins and employees using their Microsoft work accounts, and (2) full Azure user lifecycle management — provision, assign licenses, update reporting line, and guided off-boarding — from within the HRM dashboard.

Technical approach: `@azure/msal-node` ConfidentialClientApplication for the server-side auth code flow (no Passport strategy — two `@Public()` routes mirror the existing admin email/password controller pattern); `@microsoft/microsoft-graph-client` v3 SDK with `ClientSecretCredential` for all management Graph calls; a `token_blacklist` DB table (with optional Redis upgrade via `AUTH_BLACKLIST_DRIVER` env var) for immediate session invalidation on deactivation; Azure config stored as AES-256-GCM encrypted key-value rows in the existing `settings` table (same pattern as M17 Jira).

---

## Technical Context

**Language/Version**: TypeScript 5, Node.js 20 LTS  
**Primary Dependencies**: NestJS 10, Prisma 5, `@azure/msal-node`, `@azure/identity`, `@microsoft/microsoft-graph-client` v3  
**Storage**: PostgreSQL 15 (`azure_user_mappings`, `token_blacklist`, `azure_audit_logs`); existing `settings` table for Azure config  
**Testing**: Jest e2e (existing infrastructure from M032)  
**Target Platform**: Server — NestJS API (apps/api)  
**Frontend**: Next.js 15 App Router (apps/web)  
**Performance Goals**: `JwtAuthGuard` blacklist check ≤3 ms p99 on `token_blacklist` PK lookup; deactivation workflow ≤5 s wall time with ≤20 direct reports  
**Constraints**: No Redis required in default config; all Graph tokens must never reach logs; client secret AES-256-GCM encrypted at rest  
**Scale/Scope**: ~100 concurrent admins; single Azure tenant per deployment; Graph rate-limit retries with `Retry-After`

---

## Constitution Check

| Principle | Status | Notes |
|-----------|--------|-------|
| I — No hardcoded English strings | ✓ | All messages via `messageKey`; `azure.json` en + ar required |
| II — No multi-tenancy | ✓ | Single tenant per deployment, no `tenant_id` columns |
| III — No feature flags | ✓ | Azure management always available once configured |
| IV — Logical CSS only | ✓ | `ms-`/`me-` in all new components |
| V — httpOnly cookies | ✓ | SSO uses same cookie pattern as email/password |
| VI — Bilingual from day one | ✓ | `en/azure.json` + `ar/azure.json` required, CI parity check |

---

## Project Structure

```
apps/api/src/azure/                     ← NEW module
├── azure.module.ts
├── controllers/
│   ├── azure-settings.controller.ts    ← PUT/GET settings, POST test-connection
│   ├── azure-auth.controller.ts        ← GET /auth/azure, /auth/azure/callback, /auth/azure/logout
│   └── azure-users.controller.ts       ← CRUD + deactivate + pickers
├── services/
│   ├── azure-settings.service.ts       ← reads/writes azure_* settings rows
│   ├── azure-graph.service.ts          ← wraps Graph SDK (users, licenses, manager, mailbox)
│   ├── azure-user.service.ts           ← provision, deactivate, manage
│   ├── azure-audit.service.ts          ← writes AzureAuditLog rows
│   └── token-blacklist.service.ts      ← isBlacklisted + blacklist + cron purge
├── utils/
│   └── cycle-detection.util.ts         ← wouldCreateCycle() BFS (from spec hints)
├── dto/                                ← module-local DTOs not shared elsewhere
│   └── (empty — Zod schemas in @hrm/dto)
├── serializers/
│   ├── azure-user-mapping.serializer.ts
│   └── azure-audit-log.serializer.ts
└── tests/
    ├── azure-settings.e2e-spec.ts
    ├── azure-sso.e2e-spec.ts
    ├── azure-users.e2e-spec.ts
    └── azure-deactivation.e2e-spec.ts

apps/web/
├── app/[locale]/(dashboard)/azure/
│   ├── page.tsx                        ← Azure users list (RSC)
│   ├── azure-users-page-client.tsx
│   └── [mappingId]/
│       └── page.tsx                    ← Azure user detail (RSC)
├── app/[locale]/(auth)/login/          ← MODIFIED: add "Sign in with Microsoft" button
├── app/[locale]/portal/(auth)/login/   ← MODIFIED: add "Sign in with Microsoft" button
├── components/dashboard/azure/
│   ├── AzureUsersTable.tsx
│   ├── AzureUserDetail.tsx
│   ├── AzureLicenseDialog.tsx
│   ├── AzureManagerDialog.tsx
│   ├── DeactivateUserModal.tsx         ← 3-option modal + step results
│   ├── ProvisionAzureForm.tsx          ← shared: new-hire + late-bind
│   └── AzureSettingsForm.tsx
└── app/[locale]/(dashboard)/settings/page.tsx  ← MODIFIED: add Azure section

apps/api/src/
├── auth/
│   ├── interfaces/jwt-payload.interface.ts     ← ADD jti: string
│   └── services/token.service.ts               ← ADD jti to generateAccessToken()
├── common/
│   └── guards/jwt-auth.guard.ts                ← ADD blacklist check in canActivate()
└── rbac/constants/permissions.ts               ← ADD AZURE_USERS_VIEW + AZURE_USERS_MANAGE
```

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `encrypt` / `decrypt` | `apps/api/src/common/utils/encryption.util.ts` | AES-256-GCM cipher | `AzureSettingsService` for `azure_client_secret` |
| `SettingService.getJiraConfig()` | `apps/api/src/setting/setting.service.ts:179` | Pattern: read key-value rows + decrypt secret | `AzureSettingsService.getAzureConfig()` — mirror exactly |
| `IdGeneratorService` | `apps/api/src/common/id/id-generator.service.ts` | PK + JTI generation | All new services that call `prisma.*.create()`; `token.service.ts` for `jti` |
| `TimeService` | `apps/api/src/common/time/time.service.ts` | TZ-aware now/today | `TokenBlacklistService` cron, audit timestamps |
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | Passport JWT verification | Extend: add blacklist check after `super.canActivate()` |
| `TokenService.revokeAllUserTokens()` | `apps/api/src/auth/services/token.service.ts:129` | Revokes all refresh tokens for a user | `AzureUserService.deactivate()` — call after Azure disable |
| `AdminGuard` / `EmployeeGuard` | `apps/api/src/common/guards/` | User type enforcement | All Azure management endpoints |
| `PermissionsGuard` + `@Permissions()` | `apps/api/src/common/guards/permissions.guard.ts` | RBAC per-permission checks | All new Azure admin endpoints |
| `@Public()` decorator | `apps/api/src/common/decorators/public.decorator.ts` | Skip JWT auth | SSO routes (`/auth/azure`, `/auth/azure/callback`, `/auth/azure/logout`) |
| `@CurrentUser()` decorator | `apps/api/src/common/decorators/current-user.decorator.ts` | Extract user from request | Azure management controllers |
| `DataTable` + `StatusBadge` | `apps/web/components/shared/` | Table + badge components | `AzureUsersTable`, `AzureAuditLog` table |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Base modal pattern | `DeactivateUserModal` |
| `useAdminQuery` / `useAdminMutation` | `apps/web/lib/hooks/dashboard/` | TanStack Query pattern | All new Azure hooks |
| `apps/web/lib/api/client.ts` | Base fetch wrapper | Forwards cookies + locale | All new Azure API client functions |
| M14 Settings page | `apps/web/app/[locale]/(dashboard)/settings/page.tsx` | Existing settings sections | Add Azure section alongside Jira |
| M17 Jira settings form | `apps/web/components/dashboard/settings/JiraSettingsForm.tsx` | Credential form with mask + test button | `AzureSettingsForm` — mirror pattern |
| `packages/dto` Zod schemas | `packages/dto/src/` | Shared validation | Add new Azure DTO schemas here |
| `packages/types` | `packages/types/src/` | Shared API response types | Add `AzureUserMapping`, `AzureAuditLog` types |

---

## File Inventory

### Files to Create

**Backend — new `azure` module:**
- `apps/api/src/azure/azure.module.ts`
- `apps/api/src/azure/controllers/azure-settings.controller.ts`
- `apps/api/src/azure/controllers/azure-auth.controller.ts`
- `apps/api/src/azure/controllers/azure-users.controller.ts`
- `apps/api/src/azure/services/azure-settings.service.ts`
- `apps/api/src/azure/services/azure-graph.service.ts`
- `apps/api/src/azure/services/azure-user.service.ts`
- `apps/api/src/azure/services/azure-audit.service.ts`
- `apps/api/src/azure/services/token-blacklist.service.ts`
- `apps/api/src/azure/utils/cycle-detection.util.ts`
- `apps/api/src/azure/serializers/azure-user-mapping.serializer.ts`
- `apps/api/src/azure/serializers/azure-audit-log.serializer.ts`
- `apps/api/src/azure/tests/azure-settings.e2e-spec.ts`
- `apps/api/src/azure/tests/azure-sso.e2e-spec.ts`
- `apps/api/src/azure/tests/azure-users.e2e-spec.ts`
- `apps/api/src/azure/tests/azure-deactivation.e2e-spec.ts`

**Backend — i18n:**
- `apps/api/src/i18n/en/azure.json`
- `apps/api/src/i18n/ar/azure.json`

**Database:**
- `apps/api/prisma/migrations/20260512_m033_azure_ad_integration/migration.sql`

**Shared types/DTOs:**
- `packages/types/src/azure.ts` — `AzureUserMappingResponse`, `AzureAuditLogResponse`, `AzureSettingsResponse`, `DeactivationStepResult`
- `packages/dto/src/azure.ts` — `UpdateAzureSettingsSchema`, `AzureProvisioningSchema`, `DeactivateAzureUserSchema`, `PatchLicensesSchema`, `PatchManagerSchema`

**Frontend — new pages:**
- `apps/web/app/[locale]/(dashboard)/azure/page.tsx`
- `apps/web/app/[locale]/(dashboard)/azure/azure-users-page-client.tsx`
- `apps/web/app/[locale]/(dashboard)/azure/[mappingId]/page.tsx`
- `apps/web/app/[locale]/(dashboard)/azure/[mappingId]/azure-user-detail-client.tsx`

**Frontend — new components:**
- `apps/web/components/dashboard/azure/AzureUsersTable.tsx`
- `apps/web/components/dashboard/azure/AzureUserDetail.tsx`
- `apps/web/components/dashboard/azure/AzureLicenseDialog.tsx`
- `apps/web/components/dashboard/azure/AzureManagerDialog.tsx`
- `apps/web/components/dashboard/azure/DeactivateUserModal.tsx`
- `apps/web/components/dashboard/azure/ProvisionAzureForm.tsx`
- `apps/web/components/dashboard/azure/AzureSettingsForm.tsx`
- `apps/web/components/dashboard/azure/AzureAuditLogTable.tsx`

**Frontend — API clients + hooks:**
- `apps/web/lib/api/dashboard/azure.ts`
- `apps/web/lib/hooks/dashboard/useAzure.ts`

**Frontend — i18n keys** (added to existing files):
- `apps/web/messages/en.json` — `azure.*` namespace keys
- `apps/web/messages/ar.json` — matching Arabic translations

### Files to Modify

**Backend:**
- `apps/api/prisma/schema.prisma` — add `AzureUserMapping`, `TokenBlacklist`, `AzureAuditLog` models + `AzureOperation` enum; add back-relations to `Employee` and `Admin`
- `apps/api/src/auth/interfaces/jwt-payload.interface.ts` — add `jti: string`
- `apps/api/src/auth/services/token.service.ts` — add `jti: this.idGen.generate()` to `generateAccessToken()`
- `apps/api/src/auth/strategies/jwt.strategy.ts` — forward `jti` from payload to `request.user`
- `apps/api/src/common/guards/jwt-auth.guard.ts` — inject `TokenBlacklistService`; after `super.canActivate()` succeeds, check `isBlacklisted(request.user.jti)`
- `apps/api/src/rbac/constants/permissions.ts` — add `AZURE_USERS_VIEW` + `AZURE_USERS_MANAGE`
- `apps/api/src/app.module.ts` — import `AzureModule`
- `apps/api/src/employee/employee.controller.ts` (M04) — extend `POST /admin/employees` to accept `azureProvisioning`; add `POST /admin/employees/:id/provision-azure`
- `apps/api/src/employee/employee.service.ts` (M04) — call `AzureUserService.provision()` inside transaction when toggle ON; handle rollback on Graph failure
- `apps/api/.env.example` — add `AUTH_BLACKLIST_DRIVER=db`

**Frontend:**
- `apps/web/app/[locale]/(auth)/login/page.tsx` — add "Sign in with Microsoft" button → navigates to `GET /api/v1/auth/azure`
- `apps/web/app/[locale]/portal/(auth)/login/page.tsx` — same SSO button for employee portal
- `apps/web/app/[locale]/(dashboard)/settings/page.tsx` — add Azure settings section (tab or accordion alongside Jira)
- `apps/web/app/[locale]/(dashboard)/employees/[id]/page.tsx` (M04) — add Azure tab showing mapping info, provision button (if unlinked), link to Azure user detail
- `apps/web/lib/nav-links.ts` (or equivalent nav config) — add Azure nav item gated behind `AZURE_USERS_VIEW`
- `apps/web/middleware.ts` — handle `?error=azure.*` query param on login pages

### Files to Delete

(none)

---

## Implementation Notes

### TokenBlacklistService

Default: `TokenBlacklistDbService` uses Prisma `token_blacklist` table. When `AUTH_BLACKLIST_DRIVER=redis`, `TokenBlacklistRedisService` uses `ioredis` with TTL = remaining token lifetime.

Factory binding in `AzureModule` (or a dedicated `TokenBlacklistModule`): uses `ConfigService` to read `AUTH_BLACKLIST_DRIVER` and provide the correct implementation behind a `TOKEN_BLACKLIST_SERVICE` injection token.

```typescript
// Deactivation: blacklist all active access tokens for the user
// 1. Read active refresh tokens (not revoked, not expired) for the user
// 2. For each, blacklist the associated JTI (stored alongside the refresh token? No.)
//
// Problem: current RefreshToken table does NOT store the JTI of the linked access token.
// Solution: blacklist by userId — store a "user deactivated" sentinel with TTL = max token TTL (15 min).
//
// Alternative: add `accessJti TEXT` column to `RefreshToken`. But that's a migration.
//
// Recommended: blacklist sentinel key per user:
//   token_blacklist row:  jti = "user:{userId}", expires_at = now() + 15 min
//   JwtAuthGuard checks: isBlacklisted(payload.jti) OR isBlacklisted("user:" + payload.sub)
//
// This is the simplest DB-only solution without modifying the RefreshToken schema.
```

### JwtAuthGuard Blacklist Check

```typescript
// apps/api/src/common/guards/jwt-auth.guard.ts
async canActivate(context: ExecutionContext): Promise<boolean> {
  const isPublic = /* existing @Public() check */;
  if (isPublic) return true;

  const result = await super.canActivate(context); // Passport JWT verify
  if (!result) return false;

  const request = context.switchToHttp().getRequest();
  const user: JwtPayload = request.user;

  // Check per-token blacklist (direct revocation)
  if (await this.blacklistService.isBlacklisted(user.jti)) {
    throw new UnauthorizedException({ messageKey: 'auth.session_invalidated' });
  }
  // Check per-user blacklist sentinel (deactivation)
  if (await this.blacklistService.isBlacklisted(`user:${user.sub}`)) {
    throw new UnauthorizedException({ messageKey: 'auth.session_invalidated' });
  }

  return true;
}
```

### AzureGraphService — 429 Retry

Wrap Graph calls with a thin retry loop respecting the `Retry-After` header:

```typescript
private async withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      if (err.statusCode === 429 && attempt < maxAttempts) {
        const retryAfter = parseInt(err.headers?.['retry-after'] ?? '5', 10);
        await new Promise(r => setTimeout(r, retryAfter * 1000));
      } else {
        throw err;
      }
    }
  }
}
```

### Deactivation Step Order

Strictly per FR-033:
1. `forwardEmail` (configure `mailboxSettings.forwardingSmtpAddress`)
2. `reassignDirectReports` (parallel `PATCH /users/{directReportId}/manager/$ref` via `Promise.allSettled`)
3. `removeLicenses` (`POST /users/{id}/assignLicense` with `addLicenses: [], removeLicenses: [...]`)
4. `disableAzureAccount` (`PATCH /users/{id}` `{ accountEnabled: false }`)
5. `terminateHrmEmployee` (Prisma: `employee.update({ status: 'terminated' })`)

Steps 1–4 use `Promise.allSettled`-style error capture per step; step 5 is atomic. If step 5 fails, surface FR-034 error with retry.

After step 4: `TokenBlacklistService.blacklist("user:" + userId, expiresAt)`.

### Cycle Detection — `wouldCreateCycle()`

Defined in `apps/api/src/azure/utils/cycle-detection.util.ts` exactly as in the spec Implementation Hints. Called:
- `PATCH /admin/azure/users/:id/manager` — before Graph call
- `POST /admin/azure/users/:id/deactivate` — pre-flight for `replacementManagerAzureObjectId`

The `getUserManager` argument is provided by `AzureGraphService.getUserManager(azureObjectId)`.

### SSO — One-Time Auto-Link

On OIDC callback, if no `AzureUserMapping` exists for the returned `oid` (Azure object ID), attempt email fallback:
1. Query `Employee` + `Admin` by `email === tokenClaims.preferred_username`
2. If found: create `AzureUserMapping` (auto-link)
3. If not found: write `AzureAuditLog (operation = sso_login_failed_unmatched)`, redirect to login with error

### Grace Period Enforcement

In `AdminAuthController` and `EmployeeAuthController` `POST /login` handlers, after verifying credentials:

```typescript
const loginMethod = await this.azureSettingsService.resolveLoginMethod(user.id, 'admin' /* or 'employee' */);
if (loginMethod === 'azure') {
  throw new UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' });
}
```

`resolveLoginMethod` is a method on `AzureSettingsService` (not a guard, to avoid circular deps).

---

## Packages to Install

```bash
# apps/api
pnpm --filter api add @azure/msal-node @azure/identity @microsoft/microsoft-graph-client

# No new packages for apps/web — SSO uses server-side redirect, no browser MSAL
```

---

## New Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTH_BLACKLIST_DRIVER` | `db` | `db` or `redis` — token blacklist backend |
| `REDIS_URL` | — | Required only when `AUTH_BLACKLIST_DRIVER=redis` |

(Azure tenant/client credentials are stored in the DB via Settings module, not as env vars.)
