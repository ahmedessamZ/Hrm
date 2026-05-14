# Data Model — M033: Azure AD Integration

## New Prisma Models

### AzureUserMapping

Links an HRM admin or employee record to an Azure AD user (1:1 per record).

```prisma
model AzureUserMapping {
  id             String    @id @db.Uuid
  // Exactly one of employeeId / adminId is non-null
  employeeId     String?   @unique @map("employee_id") @db.Uuid
  adminId        String?   @unique @map("admin_id") @db.Uuid
  azureObjectId  String    @unique @map("azure_object_id") @db.VarChar(36)
  azureUpn       String    @map("azure_upn") @db.VarChar(255)
  lastSyncedAt   DateTime? @map("last_synced_at") @db.Timestamptz()
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt      DateTime  @updatedAt @map("updated_at") @db.Timestamptz()

  employee       Employee? @relation(fields: [employeeId], references: [id], onDelete: Cascade)
  admin          Admin?    @relation(fields: [adminId], references: [id], onDelete: Cascade)
  auditLogs      AzureAuditLog[]

  @@index([azureUpn])
  @@map("azure_user_mappings")
}
```

**Constraints:**
- At most one row per employee; at most one row per admin (enforced by `@unique` on each FK)
- `azureObjectId` is globally unique across the deployment (no two HRM records share an Azure user)
- Check constraint (application-level, not DB): exactly one of `employeeId` / `adminId` must be non-null; the other must be null

**Relations to add to existing models:**
```prisma
// in Employee model
azureMapping  AzureUserMapping?

// in Admin model
azureMapping  AzureUserMapping?
```

---

### TokenBlacklist

Stores invalidated JWT access token JTIs for session revocation (FR-036). Active only until the token naturally expires; a daily cron purges expired rows.

```prisma
model TokenBlacklist {
  jti        String   @id @db.VarChar(36)
  expiresAt  DateTime @map("expires_at") @db.Timestamptz()
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz()

  @@index([expiresAt])
  @@map("token_blacklist")
}
```

**Notes:**
- `jti` is the primary key — lookups are O(1)
- Index on `expiresAt` supports the daily purge: `DELETE WHERE expires_at < NOW()`
- The cron job in `TokenBlacklistDbService` runs `@Cron('0 3 * * *')` (03:00 daily in deployment TZ)
- No `id` UUID column — `jti` is the identity

---

### AzureAuditLog

Append-only log of every Azure-mutating operation (FR-045, FR-046, FR-047).

```prisma
model AzureAuditLog {
  id              String              @id @db.Uuid
  actorAdminId    String              @map("actor_admin_id") @db.Uuid
  mappingId       String?             @map("mapping_id") @db.Uuid
  targetUpn       String              @map("target_upn") @db.VarChar(255)
  operation       AzureOperation
  details         Json?
  graphRequestId  String?             @map("graph_request_id") @db.VarChar(64)
  createdAt       DateTime            @default(now()) @map("created_at") @db.Timestamptz()

  actorAdmin      Admin               @relation(fields: [actorAdminId], references: [id])
  mapping         AzureUserMapping?   @relation(fields: [mappingId], references: [id], onDelete: SetNull)

  @@index([actorAdminId])
  @@index([mappingId])
  @@index([operation])
  @@index([createdAt])
  @@map("azure_audit_logs")
}

enum AzureOperation {
  provision_user
  assign_licenses
  remove_licenses
  update_manager
  remove_manager
  deactivate_user
  configure_forwarding
  reassign_direct_reports
  update_settings
  test_connection
  sso_login_success
  sso_login_failed_unmatched
}
```

**`details` JSON shape** (per operation, no access tokens):
- `provision_user`: `{ upn, displayName, licenseSkuIds[], managerId }`
- `deactivate_user`: `{ options: { removeLicenses, reassignDirectReports, forwardEmail }, replacementManagerId?, forwardingMailboxes?: string[], steps: [{ name, status, error? }] }`
- `sso_login_failed_unmatched`: `{ upn }` — UPN only, no token

**Relations to add to existing models:**
```prisma
// in Admin model
azureAuditLogs  AzureAuditLog[]
```

---

## Modified JWT Payload

**File**: `apps/api/src/auth/interfaces/jwt-payload.interface.ts`

Current:
```typescript
export interface JwtPayload {
  sub: string;
  type: 'admin' | 'employee';
  iat: number;
  exp: number;
}
```

After modification:
```typescript
export interface JwtPayload {
  sub: string;
  type: 'admin' | 'employee';
  jti: string;   // JWT ID — used for blacklist lookups (TokenBlacklist)
  iat: number;
  exp: number;
}
```

**`token.service.ts` change**: `generateAccessToken()` includes `jti: this.idGen.generate()` in the sign payload.

---

## Settings Keys (no new table — existing `Setting` model)

Six new keys added via the existing M14 `settings` table. All managed through `AzureSettingsService` mirroring `SettingService.getJiraConfig()`.

| Key | Type | Encrypted | Default | Description |
|-----|------|-----------|---------|-------------|
| `azure_tenant_id` | `VarChar` | No | null | Azure AD tenant GUID or domain |
| `azure_client_id` | `VarChar` | No | null | App registration client ID |
| `azure_client_secret` | `Text` | Yes (AES-256-GCM) | null | App registration client secret |
| `azure_redirect_uri` | `VarChar` | No | `${FRONTEND_URL}/auth/azure/callback` | OIDC callback URL |
| `azure_sso_enabled_at` | `Timestamptz` (as string) | No | null | When SSO was first successfully enabled |
| `azure_grace_period_days` | `Int` (as string) | No | `"30"` | Days for local-password fallback after SSO enabled |

---

## New Permissions (added to `permissions.ts` and seed)

```typescript
AZURE_USERS_VIEW:   'azure-users.view',
AZURE_USERS_MANAGE: 'azure-users.manage',
```

Both permissions are added to `DEFAULT_PERMISSIONS` seed with `defaultForHrManager: true`.

---

## Migration Scope

Single migration `20260512_m033_azure_ad_integration`:
1. Create `azure_user_mappings` table
2. Create `token_blacklist` table
3. Create `azure_audit_logs` table
4. Create `AzureOperation` enum
5. Add `azure_user_mapping` back-relation columns to `employees` and `admins` tables (no column added — Prisma relation inferred from FK on `azure_user_mappings`)
6. Add `azure_audit_logs` back-relation to `admins` table (same — inferred from FK)

**No modifications to existing tables** (JWT payload change is application-level only; settings keys are inserted as rows, not schema changes).
