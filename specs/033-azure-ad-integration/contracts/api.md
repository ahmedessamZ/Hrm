# API Contracts — M033: Azure AD Integration

All endpoints are under the global prefix `api/v1/`.
All responses are wrapped in `{ status, message, data }` by the global `ResponseInterceptor`.
`message` is always a translated string (never a raw key) based on `Accept-Language`.

---

## Settings — Azure Configuration

### GET /admin/azure/settings
**Auth**: `AdminGuard` + `SETTINGS_VIEW`  
**Response**:
```json
{
  "tenantId": "string | null",
  "clientId": "string | null",
  "clientSecret": "******** | null",
  "redirectUri": "string | null",
  "ssoEnabledAt": "ISO-8601 | null",
  "gracePeriodDays": 30,
  "connectionStatus": "connected | disconnected | error | null"
}
```

### PUT /admin/azure/settings
**Auth**: `AdminGuard` + `SETTINGS_UPDATE`  
**Body**:
```json
{
  "tenantId": "string (required, non-empty)",
  "clientId": "string (required, non-empty)",
  "clientSecret": "string (optional — omit to keep existing)",
  "redirectUri": "string (optional)",
  "gracePeriodDays": "number (0–90, optional)"
}
```
**Response**: same shape as GET (secret re-masked after save)

### POST /admin/azure/test-connection
**Auth**: `AdminGuard` + `SETTINGS_UPDATE`  
**Body**: none  
**Response**:
```json
{
  "connected": true,
  "tenantName": "Contoso Corp",
  "testedAt": "ISO-8601"
}
```
**Errors**:
- 400 `azure.settings_not_configured` — no tenant/client configured
- 400 `azure.test_connection_auth_failed` — token acquisition failed
- 400 `azure.test_connection_scope_error` — missing Graph permission
- 400 `azure.test_connection_network_error` — network unreachable
- 429 `azure.test_connection_throttled` — Graph 429

---

## SSO — Auth Code Flow

### GET /auth/azure
**Auth**: `@Public()`  
**Description**: Initiates OIDC auth code flow — redirects browser to Microsoft login  
**Query params**: `state` (optional, for post-login redirect)  
**Response**: HTTP 302 redirect to `login.microsoftonline.com/…`

### GET /auth/azure/callback
**Auth**: `@Public()`  
**Description**: OIDC callback — exchanges code for tokens, creates HRM session, sets httpOnly cookies  
**Query params**: `code`, `state`, `session_state` (from Microsoft)  
**On success**: HTTP 302 redirect to `${FRONTEND_URL}/dashboard` (or original `state` path)  
**On failure**: HTTP 302 redirect to `${FRONTEND_URL}/login?error=<key>`  
**Error keys**: `azure.account_not_provisioned`, `azure.account_disabled`, `azure.sso_callback_failed`  
**Sets cookies**: `hrm_access_token` (15 min), `hrm_refresh_token` (7 days) — same as email/password flow

### GET /auth/azure/logout
**Auth**: `@Public()`  
**Description**: Destroys HRM session and redirects to Microsoft logout endpoint  
**Clears cookies**: `hrm_access_token`, `hrm_refresh_token`  
**Response**: HTTP 302 redirect to `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/logout?post_logout_redirect_uri=…`

---

## Azure User Management

### GET /admin/azure/users
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Query**: `search` (string), `page` (number, default 1), `limit` (number, default 20)  
**Response (paginated)**:
```json
{
  "data": [
    {
      "id": "uuid",
      "azureObjectId": "string",
      "azureUpn": "string",
      "employee": {
        "id": "uuid",
        "name": "string",
        "department": "string | null",
        "position": "string | null",
        "status": "active | terminated | …"
      } | null,
      "licenses": ["skuPartNumber"],
      "accountEnabled": true,
      "lastSyncedAt": "ISO-8601 | null"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 45, "totalPages": 3 }
}
```

### GET /admin/azure/users/:mappingId
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Response**:
```json
{
  "id": "uuid",
  "azureObjectId": "string",
  "azureUpn": "string",
  "displayName": "string",
  "managerId": "string | null",
  "managerUpn": "string | null",
  "licenses": [
    { "skuId": "uuid", "skuPartNumber": "string", "displayName": "string" }
  ],
  "accountEnabled": true,
  "employee": { "id": "uuid", "name": "string", "status": "string" } | null,
  "lastSyncedAt": "ISO-8601 | null"
}
```

### GET /admin/azure/users/:mappingId/direct-reports
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Response**:
```json
{
  "data": [
    { "azureObjectId": "string", "upn": "string", "displayName": "string" }
  ]
}
```

### PATCH /admin/azure/users/:mappingId/licenses
**Auth**: `AdminGuard` + `AZURE_USERS_MANAGE`  
**Body**:
```json
{
  "addLicenses": ["skuId-uuid"],
  "removeLicenses": ["skuId-uuid"]
}
```
**Response**:
```json
{
  "added": ["skuPartNumber"],
  "removed": ["skuPartNumber"],
  "failed": [
    { "skuId": "uuid", "reason": "string" }
  ]
}
```
**Errors**:
- 404 `azure.user_mapping_not_found`
- 400 `azure.no_seats_available` — at least one add SKU has zero remaining seats

### PATCH /admin/azure/users/:mappingId/manager
**Auth**: `AdminGuard` + `AZURE_USERS_MANAGE`  
**Body**:
```json
{
  "newManagerAzureObjectId": "string | null"
}
```
- `null` removes the manager attribute (`DELETE /users/{id}/manager/$ref`)

**Response**: `{ "updated": true, "newManagerUpn": "string | null" }`  
**Errors**:
- 400 `azure.manager_cycle_detected`
- 400 `azure.manager_self_reference`
- 400 `azure.manager_disabled` — chosen manager is `accountEnabled = false`

### POST /admin/azure/users/:mappingId/deactivate
**Auth**: `AdminGuard` + `AZURE_USERS_MANAGE`  
**Body**:
```json
{
  "removeLicenses": true,
  "reassignDirectReports": true,
  "replacementManagerAzureObjectId": "string | null",
  "forwardEmail": true,
  "forwardingMailboxAddresses": ["shared-mailbox@contoso.com"]
}
```
**Validation**:
- `reassignDirectReports = true` requires `replacementManagerAzureObjectId` non-null
- `forwardEmail = true` requires `forwardingMailboxAddresses` non-empty

**Response**:
```json
{
  "steps": [
    { "name": "forward_email",            "status": "success | skipped | failed", "error": "string | null" },
    { "name": "reassign_direct_reports",  "status": "success | skipped | failed", "error": "string | null" },
    { "name": "remove_licenses",          "status": "success | skipped | failed", "error": "string | null" },
    { "name": "disable_azure_account",    "status": "success | failed",           "error": "string | null" },
    { "name": "terminate_hrm_employee",   "status": "success | failed",           "error": "string | null" }
  ],
  "auditLogId": "uuid"
}
```
HTTP 200 even on partial failure (caller reads per-step `status`).

**Errors (pre-flight, before any step runs)**:
- 400 `azure.user_already_deactivated`
- 400 `azure.replacement_is_direct_report` — chosen replacement is a direct report of target
- 400 `azure.replacement_manager_disabled`

---

## Resource Pickers (read-through from Graph, not persisted)

### GET /admin/azure/license-skus
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Response**:
```json
{
  "data": [
    {
      "skuId": "uuid",
      "skuPartNumber": "string",
      "displayName": "string",
      "prepaidEnabled": 100,
      "consumed": 73,
      "remaining": 27
    }
  ]
}
```

### GET /admin/azure/shared-mailboxes
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Response**:
```json
{
  "data": [
    { "id": "uuid", "displayName": "string", "primarySmtpAddress": "string" }
  ]
}
```

### GET /admin/azure/users-list
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Description**: Lightweight user picker (no pagination — Graph top=999, filter `accountEnabled eq true`)  
**Query**: `search` (string)  
**Response**:
```json
{
  "data": [
    { "azureObjectId": "string", "upn": "string", "displayName": "string", "accountEnabled": true }
  ]
}
```

---

## Employee Provisioning (extends M04 employee creation)

### POST /admin/employees (modified — M04)
**Existing endpoint extended** with optional `azureProvisioning` field.

**Body additions**:
```json
{
  "azureProvisioning": {
    "enabled": true,
    "displayName": "string",
    "upn": "user@contoso.com",
    "givenName": "string (optional)",
    "surname": "string (optional)",
    "usageLocation": "EG",
    "passwordStrategy": "auto_generate | invite_email",
    "managerAzureObjectId": "string (optional)",
    "licenseSkuIds": ["uuid"]
  }
}
```
- If `azureProvisioning.enabled = false` or field omitted: creates HRM employee only (existing M04 behaviour)
- If `azureProvisioning.enabled = true`: creates HRM employee + Azure user atomically per FR-013..FR-015

**Response additions** (when provisioning ran):
```json
{
  "azureUser": {
    "objectId": "string",
    "upn": "string",
    "tempPassword": "string | null",
    "inviteSent": true
  },
  "provisioningSteps": [
    { "name": "create_azure_user",  "status": "success | failed", "error": null },
    { "name": "set_manager",        "status": "success | skipped | failed", "error": null },
    { "name": "assign_licenses",    "status": "success | skipped | failed", "error": null },
    { "name": "create_mapping",     "status": "success | failed", "error": null }
  ]
}
```

### POST /admin/employees/:id/provision-azure
**Auth**: `AdminGuard` + `AZURE_USERS_MANAGE`  
**Description**: Late-bind provisioning for an existing HRM employee who has no Azure mapping  
**Body**: same `azureProvisioning` object (minus the `enabled` field — always true here)  
**Response**: same `azureUser` + `provisioningSteps` shape  
**Errors**:
- 409 `azure.employee_already_mapped` — mapping already exists
- 400 `azure.settings_not_configured`

---

## Frontend-Facing Auth Errors (redirected via query param)

When the OIDC callback fails, the frontend receives:
```
/login?error=<key>
```
Frontend maps these keys to translated messages from `messages/{en,ar}.json`:
- `azure.account_not_provisioned`
- `azure.account_disabled`
- `azure.sso_callback_failed`
- `azure.sso_required_grace_period_expired`

---

## Audit Log Endpoint

### GET /admin/azure/audit-logs
**Auth**: `AdminGuard` + `AZURE_USERS_VIEW`  
**Query**: `mappingId` (filter by user), `operation` (filter by type), `page`, `limit`  
**Response (paginated)**:
```json
{
  "data": [
    {
      "id": "uuid",
      "actorAdmin": { "id": "uuid", "name": "string" },
      "targetUpn": "string",
      "operation": "deactivate_user",
      "details": { },
      "graphRequestId": "string | null",
      "createdAt": "ISO-8601"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 12, "totalPages": 1 }
}
```
