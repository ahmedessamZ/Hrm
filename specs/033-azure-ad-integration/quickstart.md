# Quickstart & Test Scenarios — M033: Azure AD Integration

## Prerequisites

All scenarios require:
- The integration is configured: `azure_tenant_id`, `azure_client_id`, `azure_client_secret` in the `settings` table.
- An active App Registration in the test tenant with application permissions: `User.ReadWrite.All`, `Directory.ReadWrite.All`, `MailboxSettings.ReadWrite`, `LicenseAssignment.ReadWrite.All`.
- At least one `AzureUserMapping` row linking an HRM employee to an Azure user.

For unit/integration tests: use `@azure/msal-node` mocked via `jest.mock`, Graph calls intercepted with `nock` or a dedicated `AzureGraphService` stub.

---

## US1 — Sign in with Microsoft SSO

### Scenario 1a: Successful SSO sign-in (admin)
1. `GET /auth/azure` — expect HTTP 302 to `login.microsoftonline.com`
2. Simulate Microsoft callback: `GET /auth/azure/callback?code=<code>&state=<state>`
3. Assert: HTTP 302 to dashboard, `hrm_access_token` cookie set, `hrm_refresh_token` cookie set
4. `GET /admin/employees` with the cookie — expect HTTP 200 (session works)

### Scenario 1b: Unmatched Azure account
1. Callback with a `code` whose `preferred_username` does NOT match any HRM employee/admin email
2. Assert: HTTP 302 to `/login?error=azure.account_not_provisioned`
3. Assert: `AzureAuditLog` row with `operation = sso_login_failed_unmatched` and `details.upn` set

### Scenario 1c: Sign-out clears cookies and redirects to Microsoft
1. Sign in (get cookies), then `GET /auth/azure/logout`
2. Assert: `hrm_access_token` cookie cleared, `hrm_refresh_token` cookie cleared
3. Assert: redirect location starts with `https://login.microsoftonline.com/`

### Scenario 1d: Arabic error message
1. Simulate unmatched callback with `Accept-Language: ar`
2. Assert: redirect URL contains `error=azure.account_not_provisioned`
3. Frontend: assert i18n key `azure.account_not_provisioned` resolves to an Arabic string

---

## US2 — Configure Azure Integration

### Scenario 2a: Save settings (happy path)
```http
PUT /admin/azure/settings
Cookie: <hr-manager-session>
{
  "tenantId": "11111111-...",
  "clientId": "22222222-...",
  "clientSecret": "hunter2"
}
```
- Assert HTTP 200
- Assert response `clientSecret === "********"`
- Assert DB: `settings` row `key = azure_client_secret` has an encrypted (non-plaintext) value

### Scenario 2b: Test connection — success
```http
POST /admin/azure/test-connection
Cookie: <hr-manager-session>
```
- Assert HTTP 200, `connected: true`, `tenantName` non-empty string

### Scenario 2c: Test connection — bad credentials
- Set invalid `azure_client_secret` in settings
- `POST /admin/azure/test-connection`
- Assert HTTP 400, `messageKey` = `azure.test_connection_auth_failed`

### Scenario 2d: Settings read-only for non-manager
- Use a cookie for an admin WITHOUT `SETTINGS_UPDATE`
- `PUT /admin/azure/settings …`
- Assert HTTP 403

---

## US3 — Deactivate User (Off-boarding Workflow)

### Scenario 3a: Full deactivation (all 3 options)
```http
POST /admin/azure/users/:mappingId/deactivate
{
  "removeLicenses": true,
  "reassignDirectReports": true,
  "replacementManagerAzureObjectId": "<active-user-object-id>",
  "forwardEmail": true,
  "forwardingMailboxAddresses": ["shared@contoso.com"]
}
```
- Assert HTTP 200
- Assert response `steps[*].status` — all 5 steps `"success"`
- Assert DB: `AzureAuditLog` row exists with `operation = deactivate_user`
- Assert DB: `Employee.status === "terminated"` for the mapped employee
- Assert: `TokenBlacklist` contains the user's active JTI (session invalidated)

### Scenario 3b: Step failure is non-blocking
- Mock Graph to return 403 on the `set_forwarding` call
- Full deactivation request
- Assert HTTP 200 (not 500)
- Assert `steps[0].status === "failed"` and `steps[0].error` contains reason
- Assert `steps[3].status === "success"` (Azure account still disabled)
- Assert `steps[4].status === "success"` (HRM still terminated)

### Scenario 3c: Zero direct reports — option disabled
- `GET /admin/azure/users/:mappingId/direct-reports`
- Assert empty array
- Pre-flight: `POST /admin/azure/users/:mappingId/deactivate` with `reassignDirectReports: true, replacementManagerAzureObjectId: null`
- Assert HTTP 400 with `azure.replacement_manager_required`

### Scenario 3d: Replacement is a direct report (cycle blocked)
- Target user has direct report X
- `POST /deactivate` with `replacementManagerAzureObjectId = X.azureObjectId`
- Assert HTTP 400 `azure.replacement_is_direct_report`

### Scenario 3e: Already deactivated
- Run deactivation once (success)
- Run again on same mapping
- Assert HTTP 400 `azure.user_already_deactivated`

### Scenario 3f: Session invalidation within 60 seconds
1. Sign in target user (get access token cookie)
2. `GET /admin/azure/users/:mappingId` — confirm `accountEnabled: true`
3. Admin runs deactivation
4. Assert: target user's next API request returns HTTP 401 `auth.session_invalidated`

---

## US4 — New-Hire Onboarding (HRM + Azure in one step)

### Scenario 4a: Successful atomic creation
```http
POST /admin/employees
{
  "name": "Jane Doe",
  "email": "jane@contoso.com",
  ...,
  "azureProvisioning": {
    "enabled": true,
    "displayName": "Jane Doe",
    "upn": "jane@contoso.com",
    "usageLocation": "EG",
    "passwordStrategy": "auto_generate",
    "licenseSkuIds": ["<sku-uuid>"]
  }
}
```
- Assert HTTP 201
- Assert DB: `Employee` row created
- Assert DB: `AzureUserMapping` row links new employee to Azure objectId
- Assert response `azureUser.tempPassword` non-null
- Assert `provisioningSteps` — all 4 `"success"`

### Scenario 4b: Azure creation fails — HRM rolled back
- Mock Graph to return 400 on user creation
- Submit form
- Assert HTTP 422 or 400
- Assert DB: NO `Employee` row (rollback confirmed)

### Scenario 4c: Toggle OFF — HRM only
```http
POST /admin/employees
{ ..., "azureProvisioning": { "enabled": false } }
```
- Assert HTTP 201
- Assert DB: `Employee` created, NO `AzureUserMapping` row

### Scenario 4d: Late-bind provision for existing employee
```http
POST /admin/employees/:id/provision-azure
{
  "displayName": "Alice Smith",
  "upn": "alice@contoso.com",
  "usageLocation": "EG",
  "passwordStrategy": "invite_email",
  "licenseSkuIds": []
}
```
- Assert HTTP 200
- Assert DB: `AzureUserMapping` created
- Assert response `azureUser.inviteSent = true`

### Scenario 4e: Zero seats on chosen SKU
- Mock Graph: SKU `consumedUnits >= prepaidEnabled`
- Submit with that SKU
- Assert HTTP 400 `azure.no_seats_available`

---

## US5 — Manage Licenses

### Scenario 5a: Assign a new license
```http
PATCH /admin/azure/users/:mappingId/licenses
{ "addLicenses": ["<sku-uuid>"], "removeLicenses": [] }
```
- Assert HTTP 200, `added: ["E3"]`, `failed: []`

### Scenario 5b: Remove a license
```http
PATCH /admin/azure/users/:mappingId/licenses
{ "addLicenses": [], "removeLicenses": ["<sku-uuid>"] }
```
- Assert HTTP 200, `removed: ["E3"]`

### Scenario 5c: Partial failure preserved
- Mock Graph to fail on one SKU assignment
- Assert HTTP 200 with `failed: [{ skuId: "…", reason: "…" }]`

---

## US6 — Update Manager

### Scenario 6a: Set new manager
```http
PATCH /admin/azure/users/:mappingId/manager
{ "newManagerAzureObjectId": "<manager-object-id>" }
```
- Assert HTTP 200, `updated: true`, `newManagerUpn` matches manager UPN

### Scenario 6b: Remove manager
```http
PATCH /admin/azure/users/:mappingId/manager
{ "newManagerAzureObjectId": null }
```
- Assert HTTP 200, `newManagerUpn: null`

### Scenario 6c: Self-reference blocked
- `newManagerAzureObjectId` = the user's own `azureObjectId`
- Assert HTTP 400 `azure.manager_self_reference`

### Scenario 6d: Cycle blocked
- Set up A → B → C chain
- Try to set C's manager to A
- Assert HTTP 400 `azure.manager_cycle_detected`

### Scenario 6e: Disabled manager blocked
- Mock Graph: manager candidate has `accountEnabled = false`
- Assert HTTP 400 `azure.manager_disabled`

---

## i18n Parity

- `GET /admin/azure/settings` with `Accept-Language: ar` — assert message is Arabic
- Any 400 error in the Azure namespace with `Accept-Language: ar` — assert error is Arabic
- All `apps/api/src/i18n/ar/azure.json` keys must match `en/azure.json` (CI parity check)
- All `messages/ar.json` azure-namespace keys must match `messages/en.json`

---

## Edge Cases

### Settings not configured
- No settings rows exist
- `GET /admin/azure/users` — assert HTTP 400 `azure.settings_not_configured`

### Token revoked mid-workflow
- Mock MSAL to return `invalid_client` on `acquireTokenSilent`
- Any management endpoint — assert HTTP 400 `azure.auth_failed_retest`

### Unlinked employee action
- Employee with no `AzureUserMapping`
- `POST /admin/employees/:id/provision-azure` for an already-mapped employee — assert 409 `azure.employee_already_mapped`

### Concurrent deactivation
- Two simultaneous `POST /deactivate` on same mapping
- Assert exactly one succeeds; the other returns 400 `azure.user_already_deactivated`

---

## Performance Success Criteria (SC-001, SC-003, SC-004, SC-006)

These success criteria are measured via APM/observability tooling in production, not via unit tests:

| SC | Metric | Target | Monitor via |
|----|--------|--------|-------------|
| SC-001 | SSO sign-in round-trip (browser → Microsoft → callback → dashboard) | < 3 s | Browser DevTools / New Relic Real User Monitoring |
| SC-003 | `TokenBlacklistService.isBlacklisted()` latency (P99) | < 5 ms | DB slow-query log; add Prometheus histogram if Redis driver is used |
| SC-004 | Full 5-step deactivation workflow duration | < 10 s | API request duration metric for `POST /admin/azure/users/:id/deactivate` |
| SC-006 | `wouldCreateCycle()` execution time for org depth ≤ 50 | < 100 ms | Jest timer mocks in `azure-users.spec.ts`; `MAX_CYCLE_DEPTH = 50` enforced in code |

## API Endpoint Naming Note (F10)

`GET /admin/azure/users-list` is a lightweight Graph-backed picker endpoint returning `[{ azureObjectId, upn, displayName, accountEnabled }]`. It is intentionally separate from the paginated DB-backed `GET /admin/azure/users` to avoid loading full mapping data for combobox pickers. In a future refactor, consider renaming to `GET /admin/azure/users/picker` for REST consistency.
