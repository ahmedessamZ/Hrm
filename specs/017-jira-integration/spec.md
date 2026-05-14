# M17 — Jira Integration API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M14
**Required by:** —
**Plan gate:** all

---

## Spec

Jira integration API allowing employees to view and manage their assigned Jira tasks directly from the portal. Jira credentials (API URL, token, project key) are stored in the settings table (M14) with the API token encrypted. Employee email is mapped to Jira assignee for filtering tasks. All Jira data is fetched live from the Jira REST API — nothing is cached locally. Admin configures Jira settings and tests the connection. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Clarifications

### Session 2026-04-27

- Q: Where does the AES-256-GCM encryption key for `jira_api_token` come from? → A: Dedicated env var `ENCRYPTION_KEY` (32 raw bytes, base64 or hex), loaded at boot and validated by ConfigService.
- Q: How is the Jira issue `description` (ADF JSON) returned to clients? → A: Return both `description` (plain text, ADF flattened) and `description_adf` (raw ADF JSON).
- Q: How is the authenticated employee mapped to a Jira user, and what happens if no match? → A: Two-step resolution — call `GET /rest/api/3/user/search?query={employee_email}` to obtain Jira `accountId`, then JQL with `assignee = "{accountId}"`; if no match (or employee has no email), return an empty list with HTTP 200.
- Q: Does the `POST /api/v1/admin/jira/test-connection` endpoint test stored credentials or accept new ones in the body? → A: Optional body — empty/omitted body tests stored credentials; if any of the four credential fields is supplied, all four are required and the endpoint tests the supplied values without persisting them.
- Q: How is `jira_api_token` returned on GET settings, and how are PATCHes that don't touch the token handled? → A: GET returns `"********"` (8-char mask) when a token is stored, `null` when unset; PATCH treats an incoming `"********"` value as a no-op for that field (existing token is preserved, never overwritten).
- Q: Pagination model and search endpoint — Atlassian's `/rest/api/3/search` endpoint shut down in late 2025; how is the task list paginated and which endpoint is used? → A: Use `POST /rest/api/3/search/jql` (Atlassian's replacement). Pagination is cursor-based via opaque `next_page_token` (returned in response `meta`); the original `page` query param is removed. Driven by [research.md R4](research.md).
- Q: Spec acceptance criterion names "e2e tests" — where do they live given Constitution Principle V defers e2e to M32? → A: M17 ships service-layer unit tests covering every logic path the e2e tests would cover (200/400/401/403/404/422/429/502/504). HTTP-level e2e tests are deferred to M32 (testing-infrastructure module) per Principle V, recorded here so reviewers can see the deferral.

---

## Scope

### In scope
- Admin: configure Jira settings (jira_api_url, jira_api_token, jira_email, jira_project_key) via settings API
- Admin: test Jira connection with stored credentials
- Employee: list own assigned Jira tasks (filtered by employee's work email)
- Employee: view Jira task detail (description, labels, transitions)
- Employee: update Jira task status (via Jira transition)
- Encrypted storage for jira_api_token
- Error handling for Jira API failures (auth errors, timeouts, rate limits)

### Out of scope
- Creating new Jira issues from the portal
- Jira webhook integration (real-time sync)
- Jira comments or attachments
- Multiple Jira project support
- Jira OAuth flow (uses API token auth)
- Syncing Jira data to local database (all fetched live)
- Jira sprint/board views
- Jira time tracking

---

## Database Tables

No new tables. Jira configuration is stored in the existing `settings` table (M14).

### Settings Keys for Jira

| Key | Type | Description |
|---|---|---|
| `jira_api_url` | string | Jira instance URL (e.g., `https://company.atlassian.net`) |
| `jira_email` | string | Jira account email for API authentication (service account) |
| `jira_api_token` | string (encrypted) | Jira API token — encrypted at rest using AES-256-GCM with `ENCRYPTION_KEY` env var. Returned to clients as `"********"` (mask) when set or `null` when unset; never exposed in plaintext or as ciphertext via any API. |
| `jira_project_key` | string | Default Jira project key (e.g., `HRM`) |

---

## API Endpoints

### Admin Endpoints (guards: `JwtAuthGuard`, `AdminGuard`)

| Method | Path | Description |
|---|---|---|
| PATCH | `/api/v1/admin/settings` | Bulk update settings including Jira keys (via M14) |
| POST | `/api/v1/admin/jira/test-connection` | Test Jira connection. Body is optional — empty body tests stored credentials, full body tests supplied credentials without persisting them. |

### Employee Endpoints (guards: `JwtAuthGuard`, `EmployeeGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/jira/tasks` | List my assigned Jira tasks |
| GET | `/api/v1/employee/jira/tasks/:issueKey` | View Jira task detail |
| PATCH | `/api/v1/employee/jira/tasks/:issueKey/status` | Update task status (Jira transition) |

#### Employee Query Parameters (GET task list)

`?status=in_progress&sort_by=updated&sort_order=desc&limit=20&next_page_token=...`

- `status` — filter: `to_do`, `in_progress`, `done`, `all` (default: `all`)
- `sort_by` — one of: `updated`, `created`, `priority` (default: `updated`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `limit` — items per page (default: 20, max: 50)
- `next_page_token` — opaque cursor returned by the previous response's `meta.next_page_token`; omit for the first page (per Clarification #6)

---

## Resource Shapes

### JiraTaskResource (List)

```json
{
  "issue_key": "HRM-123",
  "summary": "Implement user authentication",
  "status": {
    "name": "In Progress",
    "category": "in_progress"
  },
  "priority": {
    "name": "High",
    "icon_url": "https://company.atlassian.net/images/icons/priorities/high.svg"
  },
  "type": {
    "name": "Story",
    "icon_url": "https://company.atlassian.net/images/icons/issuetypes/story.svg"
  },
  "assignee": {
    "display_name": "Ahmed Essam",
    "email": "ahmed@company.com"
  },
  "due_date": "2026-04-15",
  "updated_at": "2026-04-03T14:30:00.000Z"
}
```

### JiraTaskResource (Detail)

```json
{
  "issue_key": "HRM-123",
  "summary": "Implement user authentication",
  "description": "As a user, I want to log in with my credentials so that I can access the dashboard.",
  "description_adf": {
    "type": "doc",
    "version": 1,
    "content": [
      {
        "type": "paragraph",
        "content": [
          { "type": "text", "text": "As a user, I want to log in with my credentials so that I can access the dashboard." }
        ]
      }
    ]
  },
  "status": {
    "name": "In Progress",
    "category": "in_progress"
  },
  "priority": {
    "name": "High",
    "icon_url": "https://company.atlassian.net/images/icons/priorities/high.svg"
  },
  "type": {
    "name": "Story",
    "icon_url": "https://company.atlassian.net/images/icons/issuetypes/story.svg"
  },
  "assignee": {
    "display_name": "Ahmed Essam",
    "email": "ahmed@company.com"
  },
  "reporter": {
    "display_name": "PM Name",
    "email": "pm@company.com"
  },
  "due_date": "2026-04-15",
  "labels": ["backend", "auth"],
  "available_transitions": [
    { "id": "31", "name": "Done" },
    { "id": "21", "name": "To Do" }
  ],
  "created_at": "2026-03-20T10:00:00.000Z",
  "updated_at": "2026-04-03T14:30:00.000Z"
}
```

### Jira Connection Test Response

```json
{
  "status": true,
  "message": "Jira connection successful",
  "data": {
    "project_name": "HRM Project",
    "project_key": "HRM",
    "server_info": "Jira Cloud"
  }
}
```

### Jira Connection Test Failure Response

```json
{
  "status": false,
  "message": "Jira connection failed: Invalid API token",
  "data": null
}
```

---

## Validation Rules

### Jira Settings (via M14 bulk update — additional keys)

| Field | Rules |
|---|---|
| `jira_api_url` | optional, string, maxLength: 255, must be valid URL (https only) |
| `jira_email` | optional, string, email format, maxLength: 255 |
| `jira_api_token` | optional, string, maxLength: 500 |
| `jira_project_key` | optional, string, maxLength: 20, must match regex: `/^[A-Z][A-Z0-9]+$/` |

### Test Connection (`TestJiraConnectionDto`) — body is optional

The DTO accepts either an empty body (no fields) OR all four fields together. Partial payloads (e.g., only `jira_api_url`) are rejected with 422.

| Field | Rules |
|---|---|
| `jira_api_url` | required IF any other field is present; string, maxLength: 255, must be valid URL (https only) |
| `jira_email` | required IF any other field is present; string, email format, maxLength: 255 |
| `jira_api_token` | required IF any other field is present; string, maxLength: 500 |
| `jira_project_key` | required IF any other field is present; string, maxLength: 20, must match regex: `/^[A-Z][A-Z0-9]+$/` |

When body is empty/omitted, the endpoint reads stored credentials and returns 400 if any required setting is missing (per Business Rule 6). Supplied values are NEVER persisted by this endpoint.

### Update Task Status (`UpdateJiraTaskStatusDto`)

| Field | Rules |
|---|---|
| `transition_id` | required, string |

### Issue Key (URL param)

| Param | Rules |
|---|---|
| `issueKey` | required, string, must match regex: `/^[A-Z][A-Z0-9]+-\d+$/` (e.g., `HRM-123`) |

---

## Business Rules

1. **Credential encryption:** `jira_api_token` is encrypted before storage using AES-256-GCM. The encryption key is loaded from a dedicated env var `ENCRYPTION_KEY` (32 raw bytes provided as base64 or hex), validated by `ConfigService` at boot — boot fails fast if missing or wrong length. The token is decrypted only when making Jira API calls; the plaintext value is never returned via any API response.
2. **Connection test:** The test endpoint accepts an optional body. (a) When the body is empty/omitted, it reads stored credentials, decrypts the token, and makes a test request to Jira's `/rest/api/3/project/{key}` endpoint. (b) When the body is supplied (all four fields together), it uses those values directly — without persisting them and without touching stored settings — to call the same endpoint. In either mode, returns project info on success or error details on failure.
3. **Employee-to-Jira mapping:** Two-step resolution. First, call `GET /rest/api/3/user/search?query={employee_email}` to obtain the Jira `accountId` for the authenticated employee. Then filter tasks using JQL: `assignee = "{accountId}" AND project = "{project_key}"`. If the user-search returns no match, OR the authenticated employee has no `email` value, the list endpoint short-circuits and returns an empty `data` array with HTTP 200 and pagination meta (`total = 0`, `totalPages = 0`); no Jira search call is made. The detail and status-update endpoints do NOT require this mapping (they operate by `issueKey`).
4. **Live fetch:** All Jira data is fetched from the Jira REST API v3 on each request. No local caching.
5. **Task status update:** Uses Jira's transition API (`POST /rest/api/3/issue/{issueKey}/transitions`). The `transition_id` must be one of the issue's available transitions.
6. **Missing credentials:** If Jira settings are not configured (any required key is null/empty), all Jira endpoints return 400 with message "Jira integration not configured".
7. **Jira API error mapping:**
   - Jira returns 401 (invalid credentials) → return 502 "Jira authentication failed"
   - Jira returns 403 → return 502 "Insufficient Jira permissions"
   - Jira returns 404 (issue not found) → return 404 "Jira issue not found"
   - Jira connection timeout → return 504 "Jira request timed out"
   - Jira rate limit (429) → return 429 "Jira rate limit exceeded, try again later"
   - Other Jira errors → return 502 "Jira service unavailable"
8. **Pagination:** Cursor-based via `next_page_token` (per Clarification #6). The list endpoint accepts an optional `next_page_token` query param (omit for the first page); the response's `meta.next_page_token` is a string when more pages exist, `null` on the last page. The backend forwards the token to Jira's `POST /rest/api/3/search/jql` body (`{ jql, nextPageToken?, maxResults }`). The legacy `page`/`startAt` math is no longer used.
9. **Description format:** Jira returns `description` as ADF (Atlassian Document Format JSON). The detail response exposes BOTH a flattened plain-text `description` (concatenation of ADF text nodes, paragraphs separated by `\n\n`, lists prefixed with `- `, code blocks unwrapped) AND the raw `description_adf` JSON for clients that need to render formatting. If the issue has no description, both fields are `null`.
10. **Token read/write masking:** On any GET that exposes settings, `jira_api_token` is returned as the literal string `"********"` (8 asterisks) when a token is stored, or `null` when unset — the encrypted ciphertext is NEVER returned. On PATCH `/api/v1/admin/settings`, an incoming `jira_api_token` value equal to `"********"` is treated as a no-op for that field (the existing stored token is preserved). Any other non-empty string is encrypted and stored. An explicit `null` clears the token. This rule applies to all settings reads, including `setting-public.controller.ts` (which must NOT expose Jira keys to unauthenticated callers).

---

## Jira API Integration Details

### Authentication
```
Authorization: Basic base64("{jira_email}:{jira_api_token}")
Content-Type: application/json
```

### JQL Queries Used

**Resolve Jira accountId from employee email:**
```
GET /rest/api/3/user/search?query={employee_email}
```
Returns an array of matching Jira users. Use the first match's `accountId`. If the array is empty, skip the JQL search and return an empty list (see Business Rule 3).

**List tasks:**
```
assignee = "{accountId}" AND project = "{project_key}" [AND status = "{status_filter}"] ORDER BY {sort_by} {sort_order}
```

**Status category mapping:**
- Jira status category `new` → `to_do`
- Jira status category `indeterminate` → `in_progress`
- Jira status category `done` → `done`
- Any other / unrecognized category → `to_do` (defensive default)

### Jira REST API Endpoints Used

| Purpose | Jira Endpoint |
|---|---|
| Resolve user accountId | `GET /rest/api/3/user/search?query={employee_email}` |
| Search tasks | `POST /rest/api/3/search/jql` body `{ jql, nextPageToken?, maxResults, fields: [summary,status,priority,issuetype,assignee,duedate,updated,created] }` (POST preferred over GET — long JQL strings can exceed query-string limits) |
| Get task detail | `GET /rest/api/3/issue/{issueKey}?fields=summary,description,status,priority,issuetype,assignee,reporter,duedate,labels,created,updated` |
| Get transitions | `GET /rest/api/3/issue/{issueKey}/transitions` |
| Execute transition | `POST /rest/api/3/issue/{issueKey}/transitions` with body `{ "transition": { "id": "{transition_id}" } }` |
| Test connection | `GET /rest/api/3/project/{project_key}` |

---

## Frontend Pages

> Frontend is covered in the Employee Portal UI modules. This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/jira/jira.module.ts
src/jira/jira.service.ts
src/jira/jira.controller.ts                — Admin routes (test connection)
src/jira/jira-employee.controller.ts       — Employee routes
src/jira/jira-http.client.ts               — Auth/timeout/retry HTTP wrapper
src/jira/utils/adf-to-text.util.ts         — ADF → plain text flattener
src/jira/tests/jira.service.spec.ts
src/jira/tests/jira.controller.spec.ts
src/jira/tests/jira-employee.controller.spec.ts
src/jira/tests/jira-http.client.spec.ts
src/jira/tests/adf-to-text.util.spec.ts
src/setting/setting.types.ts               — Adds JiraConfig interface (M14 cross-module edit)
src/common/utils/encryption.util.ts                — AES-256-GCM helper

# Schemas / types in shared packages:
packages/dto/src/jira/test-jira-connection.schema.ts
packages/dto/src/jira/query-jira-tasks.schema.ts
packages/dto/src/jira/update-jira-task-status.schema.ts
packages/dto/src/jira/index.ts
packages/types/src/jira.ts

# Note: DTOs and entities are imported directly from @hrm/dto/jira and @hrm/types —
# no feature-local re-export shim files (per analyze finding D1).
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for all endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard |
| `src/common/guards/employee.guard.ts` | Employee guard |
| `src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` |
| `src/setting/setting.service.ts` | Read/write Jira credentials from settings |
| `src/common/utils/encryption.util.ts` | Encrypt/decrypt jira_api_token |
| `prisma/schema.prisma` | No changes needed (uses existing settings table) |

---

## Implementation Steps

1. Create encryption utility (if not existing): `encrypt(value)` and `decrypt(value)` using AES-256-GCM
2. Extend M14 `SettingService` to: (a) encrypt `jira_api_token` on save, (b) return `"********"` mask on read when token is set / `null` when unset, (c) treat incoming `"********"` on PATCH as a no-op preserving the existing token, (d) ensure `setting-public.controller.ts` does NOT include any Jira keys
3. Add Jira setting keys validation to M14's `UpdateSettingsDto`
4. Create `JiraService` with methods: testConnection, searchTasks, getTaskDetail, getTransitions, executeTransition
5. Implement Jira HTTP client using axios/fetch with Basic Auth, timeout (10s), and error mapping
6. Implement `searchTasks(email, filters)`: build JQL, call Jira search API, map response to JiraTaskResource
7. Implement `getTaskDetail(issueKey)`: fetch issue + transitions, map to JiraTaskDetailResource
8. Implement `executeTransition(issueKey, transitionId)`: call Jira transition API
9. Implement `testConnection()`: read credentials, call project endpoint, return project info
10. Create `JiraController` (admin) — test connection endpoint
11. Create `JiraEmployeeController` — list tasks, task detail, update status
12. Map employee's `email` to Jira `accountId` via `GET /rest/api/3/user/search?query={email}`, then build JQL with `assignee = "{accountId}"`. Short-circuit to empty list when no match or no email.
13. Handle all Jira API errors with appropriate HTTP status mapping
14. Create `JiraModule` with controllers and service
15. Register module in `AppModule`
16. Write unit tests for `JiraService` (mock HTTP responses: success, auth failure, timeout, rate limit)
17. Write e2e tests for admin test-connection: success, invalid credentials, missing settings
18. Write e2e tests for employee endpoints: list tasks, detail, status update, Jira errors, 401, 403

---

## Acceptance Criteria

- [ ] `jira_api_token` is encrypted at rest in the settings table using AES-256-GCM with the `ENCRYPTION_KEY` env var
- [ ] Boot fails fast with a clear error if `ENCRYPTION_KEY` is missing or not a valid 32-byte base64/hex value
- [ ] `jira_api_token` is decrypted only when making Jira API calls
- [ ] GET settings returns `jira_api_token` as `"********"` when stored, `null` when unset — never the ciphertext
- [ ] PATCH settings with `jira_api_token: "********"` preserves the existing stored token (no-op)
- [ ] PATCH settings with `jira_api_token: null` clears the token; any other non-empty string overwrites it
- [ ] Public settings controller (`setting-public.controller.ts`) does NOT expose any Jira keys
- [ ] `POST /api/v1/admin/jira/test-connection` with empty body tests stored credentials against Jira API
- [ ] `POST /api/v1/admin/jira/test-connection` with full body (all four fields) tests supplied credentials WITHOUT persisting them
- [ ] `POST /api/v1/admin/jira/test-connection` returns 422 when body is partially supplied (e.g., only `jira_api_url`)
- [ ] `POST /api/v1/admin/jira/test-connection` returns project info on success
- [ ] `POST /api/v1/admin/jira/test-connection` returns clear error message on auth failure
- [ ] `POST /api/v1/admin/jira/test-connection` returns 400 if body is empty AND stored Jira settings are not configured
- [ ] `GET /api/v1/employee/jira/tasks` resolves employee email to Jira `accountId` via user-search, then returns tasks assigned to that account
- [ ] `GET /api/v1/employee/jira/tasks` returns an empty list (HTTP 200, `total = 0`) when employee email has no matching Jira user
- [ ] `GET /api/v1/employee/jira/tasks` returns an empty list (HTTP 200, `total = 0`) when authenticated employee has no `email` value
- [ ] `GET /api/v1/employee/jira/tasks?status=in_progress` filters by Jira status category
- [ ] `GET /api/v1/employee/jira/tasks` supports pagination via `limit` and `next_page_token` query params; the response includes `meta.next_page_token` (string when more pages exist, `null` on the last page)
- [ ] `GET /api/v1/employee/jira/tasks/:issueKey` returns full task detail with description and labels
- [ ] `GET /api/v1/employee/jira/tasks/:issueKey` includes `available_transitions` for status updates
- [ ] `GET /api/v1/employee/jira/tasks/:issueKey` returns 404 if issue does not exist in Jira
- [ ] `PATCH /api/v1/employee/jira/tasks/:issueKey/status` executes Jira transition
- [ ] `PATCH /api/v1/employee/jira/tasks/:issueKey/status` returns 422 if `transition_id` is invalid
- [ ] All employee Jira endpoints return 400 when Jira credentials are not configured
- [ ] Jira API authentication failure returns 502 with descriptive message
- [ ] Jira API timeout returns 504
- [ ] Jira API rate limit (429) returns 429
- [ ] Jira API issue not found returns 404
- [ ] `issueKey` URL param validates format (e.g., `HRM-123`)
- [ ] Invalid `issueKey` format returns 422
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] All endpoints have unit and e2e tests (with mocked Jira API) covering: success, 400, 401, 403, 404, 422, 429, 502, 504

---

## Log

| Date | Event | Notes |
|---|---|---|
