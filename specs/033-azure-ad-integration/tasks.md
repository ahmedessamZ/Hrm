# Tasks: M033 — Azure AD Integration (SSO, User Lifecycle & Off-boarding)

**Input**: Design documents from `/specs/033-azure-ad-integration/`
**Prerequisites**: plan.md ✓, spec.md ✓, research.md ✓, data-model.md ✓, contracts/api.md ✓, quickstart.md ✓

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on other incomplete tasks)
- **[Story]**: Which user story this task belongs to ([US1]–[US6])
- Exact file paths included in every description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Package installation, shared type definitions, and directory scaffolding

- [X] T001 Install `@azure/msal-node`, `@azure/identity`, `@microsoft/microsoft-graph-client` as runtime dependencies in `apps/api/` via `pnpm --filter api add @azure/msal-node @azure/identity @microsoft/microsoft-graph-client`
- [X] T002 [P] Create `packages/types/src/azure.ts` — export `AzureSettingsResponse`, `AzureUserMappingResponse`, `AzureAuditLogResponse`, `DeactivationStepResult`, `LicenseSkuResponse`, `SharedMailboxResponse`, `ProvisioningStepResult`
- [X] T003 [P] Create `packages/dto/src/azure.ts` — export Zod schemas: `UpdateAzureSettingsSchema`, `AzureProvisioningSchema` (for employee creation), `DeactivateAzureUserSchema`, `PatchLicensesSchema`, `PatchManagerSchema`; re-export from `packages/dto/src/index.ts`
- [X] T004 [P] Add `AUTH_BLACKLIST_DRIVER=db` and `# REDIS_URL=redis://localhost:6379` (commented, optional) to `apps/api/.env.example`
- [X] T005 [P] Create empty directory structure: `apps/api/src/azure/controllers/`, `apps/api/src/azure/services/`, `apps/api/src/azure/utils/`, `apps/api/src/azure/serializers/`, `apps/api/src/azure/tests/` — create `.gitkeep` in each until files are added

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: DB schema, JWT JTI, token blacklist infrastructure, Azure services, permissions, and i18n — all user stories depend on these

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T006 Add three new models to `apps/api/prisma/schema.prisma`: `AzureUserMapping` (id UUID PK, employeeId nullable unique FK → Employee, adminId nullable unique FK → Admin, azureObjectId unique VarChar(36), azureUpn VarChar(255), lastSyncedAt Timestamptz nullable, timestamps, @@map("azure_user_mappings")); `TokenBlacklist` (jti VarChar(36) PK, expiresAt Timestamptz, createdAt now(), @@index([expiresAt]), @@map("token_blacklist")); `AzureAuditLog` (id UUID PK, actorAdminId FK → Admin, mappingId nullable FK → AzureUserMapping onDelete:SetNull, targetUpn, operation AzureOperation enum, details Json nullable, graphRequestId VarChar(64) nullable, createdAt, @@map("azure_audit_logs")); add `AzureOperation` enum (provision_user, assign_licenses, remove_licenses, update_manager, remove_manager, deactivate_user, configure_forwarding, reassign_direct_reports, update_settings, test_connection, sso_login_success, sso_login_failed_unmatched); add `azureMapping AzureUserMapping?` back-relation to `Employee` model; add `azureMapping AzureUserMapping?` and `azureAuditLogs AzureAuditLog[]` back-relations to `Admin` model
- [ ] T007 Run `pnpm --filter api prisma migrate dev --name m033_azure_ad_integration` to generate migration SQL in `apps/api/prisma/migrations/`; verify migration applies cleanly; run `pnpm --filter api prisma generate` to update the Prisma client
- [ ] T008 [P] Add `jti: string` field to `JwtPayload` interface in `apps/api/src/auth/interfaces/jwt-payload.interface.ts` — interface becomes `{ sub: string; type: 'admin' | 'employee'; jti: string; iat: number; exp: number }`
- [ ] T009 Update `generateAccessToken()` in `apps/api/src/auth/services/token.service.ts` to include `jti: this.idGen.generate()` in the JWT sign payload (after T008 — idGen is already injected in TokenService constructor)
- [ ] T010 Update `validate()` method in `apps/api/src/auth/strategies/jwt.strategy.ts` to pass `jti` from the decoded payload into `request.user` so JwtAuthGuard can read it
- [ ] T011 Create `apps/api/src/azure/services/token-blacklist.service.ts` — `@Injectable()` `TokenBlacklistService` with: `isBlacklisted(key: string): Promise<boolean>` (Prisma `findUnique` on `token_blacklist` where `jti = key AND expiresAt > now()`); `blacklist(key: string, expiresAt: Date): Promise<void>` (Prisma `upsert`); `@Cron('0 3 * * *')` `purgeExpired()` that deletes rows where `expiresAt < new Date()`; AUTH_BLACKLIST_DRIVER env var read via ConfigService (default `db`; if `redis`, stub with same interface using ioredis — leave redis path as a TODO for now, implement db path fully)
- [ ] T012 Extend `apps/api/src/common/guards/jwt-auth.guard.ts` to inject `TokenBlacklistService` and after `super.canActivate()` succeeds, check `await this.blacklistService.isBlacklisted(user.jti)` and `await this.blacklistService.isBlacklisted('user:' + user.sub)`; if either returns true throw `UnauthorizedException({ messageKey: 'auth.session_invalidated' })`; **note**: to avoid circular dependency, `TokenBlacklistService` must be exported from `AzureModule` with `@Global()` set on `AzureModule`, which must be imported in `AppModule` before the guard is resolved — add `forwardRef` if needed
- [ ] T013 [P] Add `AZURE_USERS_VIEW: 'azure-users.view'` and `AZURE_USERS_MANAGE: 'azure-users.manage'` to the `PERMISSIONS` constant in `apps/api/src/rbac/constants/permissions.ts`
- [ ] T014 [P] Add `AZURE_USERS_VIEW` and `AZURE_USERS_MANAGE` to the `DEFAULT_PERMISSIONS` array in `apps/api/prisma/seed.ts` with `defaultForHrManager: true` (mirror the pattern of existing permissions in the seed)
- [ ] T015 [P] Create `apps/api/src/azure/services/azure-settings.service.ts` — `@Injectable()` `AzureSettingsService` with: `getAzureConfig(): Promise<AzureConfig | null>` (reads `azure_tenant_id`, `azure_client_id`, `azure_client_secret`, `azure_redirect_uri`, `azure_sso_enabled_at`, `azure_grace_period_days` from Prisma `setting` table; decrypts secret via `decrypt()` from `encryption.util.ts`; returns typed object or null if no tenant configured); `saveAzureSettings(dto)` (encrypts secret if provided, upserts settings rows — mirrors `SettingService.getJiraConfig()` pattern in `apps/api/src/setting/setting.service.ts:179`); `getMaskedSettings()` (returns config with secret replaced by `'********'`); `getMsalClient(): ConfidentialClientApplication` (creates MSAL `ConfidentialClientApplication` with tenant/client config — used for SSO auth code flow); `resolveLoginMethod(userId: string): Promise<'local' | 'azure' | 'both'>` (checks `azure_sso_enabled_at`, grace period, and existence of AzureUserMapping for the user)
- [ ] T016 [P] Create `apps/api/src/azure/services/azure-graph.service.ts` — `@Injectable()` `AzureGraphService` with `ClientSecretCredential` + `TokenCredentialAuthenticationProvider` from `@azure/identity`; Graph SDK `Client.initWithMiddleware()`; private `withRetry<T>(fn, maxAttempts=3)` wrapper that sleeps `Retry-After` seconds on 429; public methods: `getUser(objectId)`, `createUser(dto)`, `updateUser(objectId, patch)`, `deleteUser(objectId)` (not used but complete the SDK surface), `assignLicenses(objectId, addSkuIds, removeSkuIds)`, `setManager(objectId, managerObjectId)`, `removeManager(objectId)`, `getManager(objectId): Promise<string | null>` (returns manager's objectId or null), `listDirectReports(objectId)`, `listUsers(search?, accountEnabled?)`, `listSubscribedSkus()`, `listSharedMailboxes()`, `setMailboxForwarding(objectId, forwardingAddress)`, `testConnection()` (calls `GET /organization` and returns tenant display name); construct `ClientSecretCredential` lazily from `AzureSettingsService.getAzureConfig()` on each call — throw `BadRequestException({ messageKey: 'azure.settings_not_configured' })` if config is null
- [ ] T017 [P] Create `apps/api/src/azure/services/azure-audit.service.ts` — `@Injectable()` `AzureAuditService` with `log(actorAdminId, targetUpn, operation, mappingId?, details?, graphRequestId?): Promise<void>` (Prisma `azureAuditLog.create()` with `id: this.idGen.generate()`); details JSON must NEVER contain access tokens or raw client secrets
- [ ] T018 [P] Create `apps/api/src/i18n/en/azure.json` with all required keys: settings keys (`azure.settings_saved`, `azure.settings_retrieved`, `azure.test_connection_success`, `azure.test_connection_auth_failed`, `azure.test_connection_scope_error`, `azure.test_connection_network_error`, `azure.test_connection_throttled`, `azure.settings_not_configured`), SSO keys (`azure.sso_redirect`, `azure.sso_login_success`, `azure.account_not_provisioned`, `azure.account_disabled`, `azure.sso_callback_failed`, `azure.sso_required_grace_period_expired`, `azure.grace_period_active_days_remaining`, `azure.grace_period_ended`), user management (`azure.user_not_found`, `azure.user_mapping_not_found`, `azure.employee_already_mapped`, `azure.user_already_deactivated`, `azure.replacement_manager_required`, `azure.replacement_is_direct_report`, `azure.replacement_manager_disabled`, `azure.manager_cycle_detected`, `azure.manager_self_reference`, `azure.manager_disabled`, `azure.no_seats_available`), provision (`azure.user_provisioned`, `azure.provision_failed`, `azure.users_retrieved`, `azure.user_retrieved`), deactivation (`azure.deactivation_started`, `azure.deactivation_completed`, `azure.deactivation_partial`, `azure.hrm_termination_failed_retry`), license (`azure.licenses_updated`), manager (`azure.manager_updated`, `azure.manager_removed`), audit (`azure.audit_logs_retrieved`), session (`auth.session_invalidated` — add to `apps/api/src/i18n/en/auth.json` if not already present)
- [ ] T019 [P] Create `apps/api/src/i18n/ar/azure.json` with **identical key set** to `en/azure.json` and accurate Arabic translations for every key (same key count — CI parity check will fail if any key is missing)
- [ ] T020 [P] Add `azure` namespace keys to `apps/web/messages/en.json` — settings form labels, modal copy, button labels, step names, error messages, table column headers matching the en/azure.json key set
- [ ] T021 [P] Add `azure` namespace keys to `apps/web/messages/ar.json` — matching Arabic translations for every key added in T020 (identical key set required)
- [ ] T022 Create `apps/api/src/azure/azure.module.ts` — `@Global()` `@Module({})` `AzureModule` that provides and exports `TokenBlacklistService`, `AzureSettingsService`, `AzureGraphService`, `AzureAuditService`; declares controllers for auth and settings (users controller is added in Phase 5 after AzureUserService is created); imports `PrismaModule`, `JwtModule` (for TokenService in SSO flow), `ScheduleModule.forRoot()` (if not already in AppModule) — then import `AzureModule` in `apps/api/src/app.module.ts` BEFORE the `APP_GUARD` provider to ensure `TokenBlacklistService` is resolved when `JwtAuthGuard` is instantiated — NOTE: add `AzureUserService` to providers/exports in the Phase 5 task after T031 creates the service

**Checkpoint**: DB schema applied, JTI in JWT, blacklist guard live, all Azure services available, permissions seeded, i18n files complete — user stories can now begin

---

## Phase 3: User Story 1 — Sign in with Microsoft (Priority: P1) 🎯 MVP

**Goal**: Admins and employees can click "Sign in with Microsoft" on the login page, complete the Microsoft OIDC flow, and land in the HRM dashboard with a normal session cookie.

**Independent Test**: Configure integration settings (tenant/client/secret) in the DB, open `GET /auth/azure` in a browser, complete Microsoft login with a UPN that matches an HRM employee email, land on dashboard, verify `hrm_access_token` cookie is set; sign out and verify cookies are cleared and Microsoft logout redirect occurs.

- [ ] T023 [US1] Create `apps/api/src/azure/controllers/azure-auth.controller.ts` — `@Controller('auth/azure')` with `@Public()` on all routes: `GET /auth/azure` calls `AzureSettingsService.getMsalClient().getAuthCodeUrl()` with scopes `['openid', 'profile', 'email', 'offline_access']` and redirects (HTTP 302) to the returned URL; `GET /auth/azure/callback` calls `msal.acquireTokenByCode()`, extracts `preferred_username` (UPN) and `oid` (Azure object ID) from the ID token claims, looks up `AzureUserMapping` by `azureObjectId` first then falls back to email match on `Employee.email` / `Admin.email`, auto-creates the mapping if email-match found, if no match found writes audit log (`sso_login_failed_unmatched`) and redirects to `${FRONTEND_URL}/login?error=azure.account_not_provisioned`, on success calls `TokenService.generateAccessToken()` + `TokenService.generateRefreshTokenPair()` + `TokenService.storeRefreshToken()` + `TokenService.setAuthCookies()`, writes audit log (`sso_login_success`), redirects to `${FRONTEND_URL}/dashboard`; `GET /auth/azure/logout` calls `TokenService.clearAuthCookies()` and redirects to `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/logout?post_logout_redirect_uri=${FRONTEND_URL}/login`
- [ ] T024 [P] [US1] Add "Sign in with Microsoft" button to `apps/web/app/[locale]/(auth)/login/page.tsx` — a secondary button below the existing email/password form that navigates to `GET /api/v1/auth/azure` (plain anchor or Next.js Link with `replace`); use logical CSS (`ms-`, `me-`); read `?error` query param from the URL and display a translated error banner above the form using `t('azure.' + searchParams.error)` when `searchParams.error` starts with `azure.`
- [ ] T025 [P] [US1] Add "Sign in with Microsoft" button to `apps/web/app/[locale]/portal/(auth)/login/page.tsx` — same pattern as T024
- [ ] T026 [US1] Update `apps/web/middleware.ts` to pass through `?error=azure.*` query params without stripping them when redirecting to login pages (currently the middleware may strip unknown params)

**Checkpoint**: SSO sign-in works end-to-end; unmatched UPN shows translated error; sign-out clears session

---

## Phase 4: User Story 2 — HR Manager Configures Azure Integration (Priority: P1)

**Goal**: HR Manager can save tenant ID, client ID, and client secret in Settings → Integrations → Microsoft Azure, with the secret masked on read, and test the connection with a specific success/error message.

**Independent Test**: `PUT /admin/azure/settings` with valid credentials → re-read with GET → secret is `********`; `POST /admin/azure/test-connection` → `{ connected: true, tenantName: "..." }`; with bad secret → `400 azure.test_connection_auth_failed`.

- [ ] T027 [US2] Create `apps/api/src/azure/controllers/azure-settings.controller.ts` — `@Controller('admin/azure')` `@UseGuards(AdminGuard)`: `GET /admin/azure/settings` (`@Permissions(PERMISSIONS.SETTINGS_VIEW)`) calls `AzureSettingsService.getMaskedSettings()` returns `{ messageKey: 'azure.settings_retrieved', data: maskedConfig }`; `PUT /admin/azure/settings` (`@Permissions(PERMISSIONS.SETTINGS_UPDATE)`) validates body via `UpdateAzureSettingsSchema` from `@hrm/dto`, calls `AzureSettingsService.saveAzureSettings(dto)`, returns masked config; `POST /admin/azure/test-connection` (`@Permissions(PERMISSIONS.SETTINGS_UPDATE)`) calls `AzureGraphService.testConnection()`, on success updates `azure_sso_enabled_at` if first successful test, returns `{ connected: true, tenantName, testedAt }`, on error maps Graph error to specific messageKey
- [ ] T028 [US2] Create `apps/web/components/dashboard/azure/AzureSettingsForm.tsx` — form with tenant ID, client ID, client secret (shows `••••••••` if set; "Update secret" toggle reveals the input), redirect URI, grace period days (number 0–90); "Test Connection" button calls `POST /admin/azure/test-connection` via `useAzureTestConnection` mutation hook and shows inline success (green chip: "Connected — {tenantName}") or error (red message); all labels from `useTranslations('azure')`; logical CSS only; uses `react-hook-form` + zod resolver from `UpdateAzureSettingsSchema`
- [ ] T029 [US2] Add Azure integration section to `apps/web/app/[locale]/(dashboard)/settings/page.tsx` — add an accordion section "Microsoft Azure" alongside the existing Jira section; render `AzureSettingsForm` inside; gate visibility on `SETTINGS_VIEW` permission

**Checkpoint**: Azure credentials configurable and testable from Settings page

---

## Phase 5: User Story 3 — Deactivate User with Guided Off-boarding (Priority: P1)

**Goal**: HR Manager can click "Deactivate" on any active linked user, select the 3 off-boarding options, confirm, and see per-step results; the deactivated user's HRM status becomes `terminated`, their active session is invalidated within 60 seconds.

**Independent Test**: Run `POST /admin/azure/users/:id/deactivate` with all 3 options checked; verify all 5 steps in the response are `"success"`; verify DB `employee.status = "terminated"`; verify `token_blacklist` has `user:{employeeId}` sentinel row.

- [ ] T030 [US3] Create `apps/api/src/azure/utils/cycle-detection.util.ts` — export `wouldCreateCycle(userId: string, newManagerId: string, getUserManager: (id: string) => Promise<string | null>): Promise<boolean>` exactly as described in spec Implementation Hints (BFS upward traversal; returns true if userId appears in the chain; handles self-reference `userId === newManagerId` as immediate true)
- [ ] T031 [US3] Create `apps/api/src/azure/services/azure-user.service.ts` — `@Injectable()` `AzureUserService` with: `deactivate(mappingId, dto, actorAdminId)` — pre-flight checks (mapping exists, user is active, replacement not a direct report via `wouldCreateCycle`), then execute 5 steps sequentially collecting per-step `{ name, status, error }` results: (1) `forwardEmail` if `dto.forwardEmail` — calls `AzureGraphService.setMailboxForwarding()`; (2) `reassignDirectReports` if checked — fetches direct reports, runs `AzureGraphService.setManager(directReport, replacementId)` for each via `Promise.allSettled()`; (3) `removeLicenses` if checked — calls `AzureGraphService.assignLicenses(objectId, [], currentLicenseSkuIds)`; (4) always: `AzureGraphService.updateUser(objectId, { accountEnabled: false })`; (5) always: Prisma `employee.update({ status: 'terminated' })` — if step 5 fails, surface FR-034 "hrm_termination_failed_retry" error; after step 4: call `TokenBlacklistService.blacklist('user:' + userId, new Date(Date.now() + 900_000))`; call `TokenService.revokeAllUserTokens(userId, userType)` to revoke refresh tokens; call `AzureAuditService.log(actorAdminId, upn, 'deactivate_user', mappingId, { options, steps, ... })`; return `{ steps, auditLogId }`
- [ ] T032 [US3] Create `apps/api/src/azure/controllers/azure-users.controller.ts` — `@Controller('admin/azure')` `@UseGuards(AdminGuard)` with: `GET /admin/azure/users` (`@Permissions(AZURE_USERS_VIEW)`) — queries all `AzureUserMapping` rows with Employee relation, returns paginated list serialized by `AzureUserMappingSerializer`; `GET /admin/azure/users/:mappingId` — detail with licenses fetched live from Graph; `GET /admin/azure/users/:mappingId/direct-reports` (`@Permissions(AZURE_USERS_VIEW)`) — calls `AzureGraphService.listDirectReports()`; `GET /admin/azure/shared-mailboxes` (`@Permissions(AZURE_USERS_VIEW)`) — calls `AzureGraphService.listSharedMailboxes()`; `POST /admin/azure/users/:mappingId/deactivate` (`@Permissions(AZURE_USERS_MANAGE)`) — validates body via `DeactivateAzureUserSchema`, calls `AzureUserService.deactivate()`, returns step results with HTTP 200
- [ ] T033 [US3] Create `apps/api/src/azure/serializers/azure-user-mapping.serializer.ts` — `serializeAzureUserMapping(mapping, employee?, liveGraphUser?)` returns snake_case response shape matching `AzureUserMappingResponse` from `packages/types/src/azure.ts`
- [ ] T034 [US3] Create `apps/web/lib/api/dashboard/azure.ts` — export functions: `listAzureUsers(params)`, `getAzureUser(mappingId)`, `getDirectReports(mappingId)`, `getSharedMailboxes()`, `deactivateAzureUser(mappingId, body)` — all using the base `client.ts` fetch wrapper, forwarding `Accept-Language` header
- [ ] T035 [US3] Create `apps/web/lib/hooks/dashboard/useAzure.ts` — export TanStack Query hooks: `useAzureUsers(params)`, `useAzureUser(mappingId)`, `useDirectReports(mappingId)`, `useSharedMailboxes()`, `useDeactivateAzureUser()` (mutation with optimistic status update)
- [ ] T036 [P] [US3] Create `apps/web/components/dashboard/azure/DeactivateUserModal.tsx` — modal triggered by "Deactivate" button; shows user display name + UPN; three independently-togglable sections: (1) "Remove all licenses" — lists current SKUs; (2) "Reassign direct reports" — shows count, disabled with "No direct reports" if count=0, shows searchable combobox to pick replacement manager (fetches `/admin/azure/users-list?search=…`), blocks if replacement is disabled; (3) "Forward email" — multi-select of shared mailboxes; destructive "Confirm deactivation" button at trailing edge (`me-0`); on submit shows step-by-step progress results (✓/✗ per step); all text from `useTranslations('azure')`; RTL-compatible via logical CSS
- [ ] T037 [P] [US3] Create `apps/web/components/dashboard/azure/AzureUsersTable.tsx` — `<DataTable>` (reuse `apps/web/components/shared/DataTable`) with columns: display name, UPN, status badge, license count, department, deactivate action button (gated by `AZURE_USERS_MANAGE` permission check); row click navigates to detail page
- [ ] T038 [P] [US3] Create `apps/web/components/dashboard/azure/AzureUserDetail.tsx` — display name, UPN, Azure object ID, license chips list, manager name, direct-reports count; "Deactivate" button that opens `DeactivateUserModal`; tabs: Overview / Licenses / Audit Log
- [ ] T039 [US3] Create `apps/web/app/[locale]/(dashboard)/azure/page.tsx` (RSC, fetches initial page) and `apps/web/app/[locale]/(dashboard)/azure/azure-users-page-client.tsx` (client — renders `AzureUsersTable` with search + pagination)
- [ ] T040 [US3] Create `apps/web/app/[locale]/(dashboard)/azure/[mappingId]/page.tsx` (RSC) and `apps/web/app/[locale]/(dashboard)/azure/[mappingId]/azure-user-detail-client.tsx` (client — renders `AzureUserDetail`)
- [ ] T041 [US3] Add Azure nav entry (`{ href: '/azure', labelKey: 'nav.azure', icon: ShieldCheck, permission: 'azure-users.view' }`) to the dashboard nav-links configuration (find the existing nav-links file — typically `apps/web/lib/nav-links.ts` or `apps/web/components/dashboard/layout/DashboardSidebar.tsx`)

**Checkpoint**: HR Manager can view the Azure users list, open any user's detail, and run the full deactivation workflow; terminated employee disappears from active list within seconds; session invalidated

---

## Phase 6: User Story 4 — New-Hire Onboarding (HRM + Azure in One Step) (Priority: P2)

**Goal**: HR Manager can submit the "Add Employee" form with the "Provision Azure account" toggle ON to atomically create the HRM employee + Azure user + mapping; if Azure creation fails after HRM write, the HRM row is rolled back.

**Independent Test**: `POST /admin/employees` with `azureProvisioning.enabled: true` and valid UPN → verify both `Employee` row and `AzureUserMapping` row exist; mock Graph to fail on user creation → verify NO `Employee` row remains.

- [ ] T042 [US4] Add `provision(employeeId, dto, actorAdminId): Promise<ProvisioningResult>` method to `apps/api/src/azure/services/azure-user.service.ts` — creates Azure user via `AzureGraphService.createUser(dto)`, then sets manager (`setManager` if provided), assigns licenses (`assignLicenses` if provided), creates `AzureUserMapping` via Prisma; returns `{ azureUser: { objectId, upn, tempPassword, inviteSent }, steps[] }`; if `createUser` returns a permanent error throw and let the caller roll back; if post-creation steps fail, persist the mapping and return per-step failures (FR-015)
- [ ] T043 [US4] Add two endpoints to `apps/api/src/azure/controllers/azure-users.controller.ts`: `GET /admin/azure/users-list` (`@Permissions(AZURE_USERS_VIEW)`, `?search=` param, `?accountEnabled=true` default) calls `AzureGraphService.listUsers(search, true)`, returns lightweight `[{ azureObjectId, upn, displayName, accountEnabled }]` for pickers; `POST /admin/employees/:id/provision-azure` (`@Permissions(AZURE_USERS_MANAGE)`) validates `AzureProvisioningSchema`, checks no existing mapping (409 if found), calls `AzureUserService.provision()`
- [ ] T044 [US4] Extend `apps/api/src/employee/employee.controller.ts` — in the `POST /admin/employees` handler: after `CreateEmployeeSchema` validation, also validate the optional `azureProvisioning` sub-object via `AzureProvisioningSchema`; pass `azureProvisioning` into `EmployeeService.createEmployee()` call
- [ ] T045 [US4] Extend `apps/api/src/employee/employee.service.ts` — in `createEmployee()`: if `azureProvisioning?.enabled` is true, wrap the entire flow in a `prisma.$transaction` where the HRM employee row is created first, then `AzureUserService.provision()` is called outside the transaction (Graph calls cannot be in a DB transaction); if `provision()` throws a permanent error (not a 429 retry), call `prisma.employee.delete({ where: { id } })` to roll back and rethrow (FR-014); if provision succeeds but follow-up steps (manager/licenses) fail, keep the mapping and return partial step results to the caller (FR-015)
- [ ] T046 [P] [US4] Create `apps/web/components/dashboard/azure/ProvisionAzureForm.tsx` — collapsible sub-form within the Add Employee form: toggle "Provision Azure account" (hidden if settings not configured); fields: display name (pre-fills from employee name), UPN/email (pre-fills from employee email), given name, surname, usage location (country code select), password strategy (radio: auto-generate / invite email), manager picker (async combobox using `/azure/users-list?search=`), license picker (checkbox list from `/azure/license-skus`, shows remaining seats, disables SKUs with 0 remaining); on validation error, shows per-field messages in Arabic/English
- [ ] T047 [US4] Add "Azure" tab to `apps/web/app/[locale]/(dashboard)/employees/[id]/page.tsx` — if `AzureUserMapping` exists: show objectId, UPN, license chips, link to Azure detail page; if no mapping: show `ProvisionAzureForm` for late-bind provisioning with submit calling `POST /admin/employees/:id/provision-azure`; tab is hidden if Azure settings are not configured
- [ ] T048 [P] [US4] Add `listAzureUsersPicker(search?)`, `getLicenseSkus()`, `provisionAzureUser(employeeId, body)` to `apps/web/lib/api/dashboard/azure.ts`; add `useAzureUsersList(search)`, `useLicenseSkus()`, `useProvisionAzureUser()` hooks to `apps/web/lib/hooks/dashboard/useAzure.ts`

**Checkpoint**: Single-form new-hire onboarding works; Azure rollback on Graph failure works; late-bind provisioning from employee profile works

---

## Phase 7: User Story 5 — Manage Licenses for Existing Users (Priority: P2)

**Goal**: HR Manager can open a user's Azure tab, see current licenses, and add/remove SKUs with a single Graph `assignLicense` call.

**Independent Test**: `PATCH /admin/azure/users/:id/licenses` with `addLicenses: [skuId], removeLicenses: []` → verify `added: [skuPartNumber]`, `failed: []`.

- [ ] T049 [US5] Add `manageLicenses(mappingId, addSkuIds, removeSkuIds, actorAdminId): Promise<LicenseUpdateResult>` to `apps/api/src/azure/services/azure-user.service.ts` — verifies mapping exists; calls `AzureGraphService.assignLicenses(objectId, addSkuIds, removeSkuIds)` (single Graph round-trip via `POST /users/{id}/assignLicense`); calls `AzureAuditService.log(actorAdminId, upn, 'assign_licenses' or 'remove_licenses', ...)`; returns `{ added, removed, failed }`
- [ ] T050 [US5] Add `PATCH /admin/azure/users/:mappingId/licenses` (`@Permissions(AZURE_USERS_MANAGE)`) and `GET /admin/azure/license-skus` (`@Permissions(AZURE_USERS_VIEW)`) to `apps/api/src/azure/controllers/azure-users.controller.ts`; `PATCH` validates via `PatchLicensesSchema`, calls `AzureUserService.manageLicenses()`; `GET` calls `AzureGraphService.listSubscribedSkus()` returns list with `remaining = prepaidEnabled - consumed`
- [ ] T051 [US5] Create `apps/web/components/dashboard/azure/AzureLicenseDialog.tsx` — dialog opened from "Manage licenses" button on `AzureUserDetail`; shows all tenant SKUs (from `GET /azure/license-skus`) as checkboxes pre-checked for currently-assigned ones; each SKU shows remaining seats; SKUs with `remaining = 0` are disabled (greyed with "No seats available" tooltip); "Save" computes delta and calls `PATCH /azure/users/:id/licenses`; on partial failure shows `failed` items with retry option; preserves pending changes across retries; all text from `useTranslations('azure')`; logical CSS
- [ ] T052 [P] [US5] Add `updateUserLicenses(mappingId, body)` to `apps/web/lib/api/dashboard/azure.ts`; add `useUpdateLicenses(mappingId)` mutation hook to `apps/web/lib/hooks/dashboard/useAzure.ts` — NOTE: `getLicenseSkus()` and `useLicenseSkus()` were already added in T048 (US4 shares the skus endpoint); do NOT re-add them here

**Checkpoint**: License management dialog works; tenant SKUs listed with remaining seats; delta update sent in single Graph call

---

## Phase 8: User Story 6 — Update Reporting Line / Manager (Priority: P3)

**Goal**: HR Manager can change or remove a user's manager attribute in Azure from the user's detail page, with cycle detection and disabled-manager guard.

**Independent Test**: `PATCH /admin/azure/users/:id/manager` with `newManagerAzureObjectId: "<id>"` → `200 { updated: true }`; setting manager to self → `400 azure.manager_self_reference`; creating a cycle → `400 azure.manager_cycle_detected`.

- [ ] T053 [US6] Add `updateManager(mappingId, newManagerAzureObjectId, actorAdminId)` to `apps/api/src/azure/services/azure-user.service.ts` — looks up mapping; if `newManagerAzureObjectId` is non-null: fetches manager candidate via Graph, checks `accountEnabled === false` → throw `azure.manager_disabled`; calls `wouldCreateCycle(user.azureObjectId, newManagerAzureObjectId, AzureGraphService.getManager)` → throw `azure.manager_cycle_detected` if true; calls `AzureGraphService.setManager()`; if null: calls `AzureGraphService.removeManager()`; calls `AzureAuditService.log(actorAdminId, upn, newManager ? 'update_manager' : 'remove_manager', ...)`; returns `{ updated: true, newManagerUpn }`
- [ ] T054 [US6] Add `PATCH /admin/azure/users/:mappingId/manager` (`@Permissions(AZURE_USERS_MANAGE)`) to `apps/api/src/azure/controllers/azure-users.controller.ts`; validates via `PatchManagerSchema` (allows `newManagerAzureObjectId: string | null`); calls `AzureUserService.updateManager()`
- [ ] T055 [US6] Create `apps/web/components/dashboard/azure/AzureManagerDialog.tsx` — dialog opened from "Edit manager" button on `AzureUserDetail`; async combobox (`useAzureUsersList`) pre-filled with current manager; "No manager" option at top of list; shows warning if selected user is disabled; "Save" calls `PATCH /azure/users/:id/manager`; all text from `useTranslations('azure')`; logical CSS
- [ ] T056 [P] [US6] Add `updateUserManager(mappingId, body)` to `apps/web/lib/api/dashboard/azure.ts`; add `useUpdateManager(mappingId)` mutation to `apps/web/lib/hooks/dashboard/useAzure.ts`; wire `AzureManagerDialog` into `AzureUserDetail` component (T038)

**Checkpoint**: Manager change and removal work; cycle detection blocks invalid assignments; disabled manager rejected

---

## Final Phase: Polish & Cross-Cutting Concerns

- [ ] T057 Create `apps/api/src/azure/serializers/azure-audit-log.serializer.ts` — `serializeAzureAuditLog(log)` returns snake_case shape matching `AzureAuditLogResponse` from `packages/types/src/azure.ts`; `details` JSON is passed through as-is (already sanitised at write time in T017)
- [ ] T058 Add `GET /admin/azure/audit-logs` (`@Permissions(AZURE_USERS_VIEW)`, `?mappingId=`, `?operation=`, `?page=`, `?limit=`) to `apps/api/src/azure/controllers/azure-users.controller.ts`; Prisma query with optional filters; paginated response serialized by `AzureAuditLogSerializer`; return `{ messageKey: 'azure.audit_logs_retrieved', data, meta }`
- [ ] T059 Create `apps/web/components/dashboard/azure/AzureAuditLogTable.tsx` — table of audit log entries (actor name, target UPN, operation badge, timestamp, graph request ID if present); wire into the "Audit Log" tab of `AzureUserDetail` component (T038); add `getAuditLogs(params)` to `apps/web/lib/api/dashboard/azure.ts` and `useAzureAuditLogs(mappingId)` hook to `apps/web/lib/hooks/dashboard/useAzure.ts`
- [ ] T060 Enforce grace period on local-password login: in `apps/api/src/auth/controllers/admin-auth.controller.ts` and `apps/api/src/auth/controllers/employee-auth.controller.ts`, after credential verification and before token issuance, call `AzureSettingsService.resolveLoginMethod(user.id)` — if result is `'azure'` throw `UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' })`
- [ ] T061 [P] Run all `quickstart.md` scenarios manually against the dev server and confirm acceptance criteria from the spec pass; fix any gaps found
- [ ] T062 [P] Verify i18n parity: `apps/api/src/i18n/en/azure.json` and `ar/azure.json` have identical key sets; `apps/web/messages/en.json` and `ar.json` azure namespace have identical key sets; no hardcoded English strings in any new controller, service, or component file
- [ ] T063 Update `docs/STATUS.md` — mark M033 as `complete`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — **BLOCKS all user stories**
- **US1 (Phase 3)**: Depends on Phase 2 only (needs `AzureSettingsService`, JWT/cookies)
- **US2 (Phase 4)**: Depends on Phase 2 only (needs `AzureSettingsService`, `AzureGraphService`)
- **US3 (Phase 5)**: Depends on Phase 2 only (needs `TokenBlacklistService`, `AzureGraphService`, `AzureAuditService`)
- **US4 (Phase 6)**: Depends on Phase 2 + Phase 5 infra (reuses `AzureUsersController` started in Phase 5)
- **US5 (Phase 7)**: Depends on Phase 2 + Phase 5 infra (reuses controller file + list/detail pages)
- **US6 (Phase 8)**: Depends on Phase 2 + Phase 5 infra + `wouldCreateCycle` from Phase 5
- **Polish (Final Phase)**: Depends on all user story phases

### Critical Path

```
Phase 1 → Phase 2 → Phase 3 (US1 SSO) } can run concurrently
                 → Phase 4 (US2 Config) }
                 → Phase 5 (US3 Deactivate) → Phase 6 (US4 Provision) → Phase 7 (US5 Licenses) → Phase 8 (US6 Manager)
```

US1 and US2 can be built concurrently with US3 after Phase 2 completes. US4–US6 must follow US3 because they extend `azure-users.controller.ts` and `azure-user.service.ts` created in Phase 5.

---

## Parallel Opportunities

### Within Phase 2 (Foundational)
T008, T013, T014, T015, T016, T017, T018, T019, T020, T021 are all `[P]` — different files, no cross-task dependencies (T008 must precede T009/T010 which are sequential, but the rest are independent).

### Within Phase 3 (US1)
T024 and T025 are `[P]` — both add SSO button to different login pages simultaneously.

### Within Phase 5 (US3)
T036, T037, T038 are `[P]` — three different component files.

### Cross-story Backend API Client Updates
T048, T052, T056 are all `[P]` within their respective phases — each extends a different hook or function.

---

## Implementation Strategy

### MVP (US1 + US2 + US3 only)
1. Complete Phase 1 + Phase 2 (foundation)
2. Complete Phase 3 (SSO) — employees can sign in with Microsoft
3. Complete Phase 4 (Config) — HR Manager can connect to Azure
4. Complete Phase 5 (Deactivation) — full off-boarding workflow
5. **STOP + VALIDATE**: all three P1 stories work independently
6. Deploy

### Full Delivery
Continue with Phase 6 (US4 onboarding), Phase 7 (US5 licenses), Phase 8 (US6 manager), then Polish.

---

## Notes

- `[P]` tasks within the same phase can run in parallel since they touch different files
- `azure-user.service.ts` grows across Phases 5–8 — each phase adds methods; do NOT recreate the file
- `azure-users.controller.ts` grows across Phases 5–8 — each phase adds endpoints; do NOT recreate the file
- `apps/web/lib/api/dashboard/azure.ts` and `useAzure.ts` grow across all story phases — extend, not recreate
- `AzureModule` must be `@Global()` so `TokenBlacklistService` resolves inside `JwtAuthGuard` without circular import
- Never log Microsoft Graph access tokens or the client secret — `AzureAuditService` accepts only `details` JSON that has already been sanitized
- Cycle detection (`wouldCreateCycle`) must be called before EVERY manager write — both `PATCH /manager` (US6) and `reassignDirectReports` step in deactivation (US3)
