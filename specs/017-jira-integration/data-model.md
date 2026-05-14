# M17 Jira Integration — Data Model

**Phase:** 1 (Design & Contracts)
**Date:** 2026-04-27
**Spec:** [spec.md](spec.md) · **Research:** [research.md](research.md)

---

## Persistence model — no new tables

Per spec, M17 introduces **zero** new Prisma models and zero migrations. All Jira data is fetched live from the Jira REST API on each request (Business Rule 4 — "Live fetch"). The only persistent state is a small set of additional rows in the existing `settings` table (M14).

### Existing `Setting` model (M14, unchanged shape)

```prisma
model Setting {
  id        String   @id @db.Uuid
  key       String   @unique @db.VarChar(255)
  value     String?  @db.Text
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt DateTime @updatedAt        @map("updated_at") @db.Timestamptz()

  @@index([key])
  @@map("settings")
}
```

No fields are added or modified. Encryption is applied at the service layer before write; the `value` column stores the AES-256-GCM ciphertext as a printable string (`<iv_b64>.<authTag_b64>.<ciphertext_b64>`) for `jira_api_token` only. All other Jira keys are stored plaintext.

### New rows under existing keys

| Key | Type | Required | Plaintext or encrypted | Notes |
|---|---|---|---|---|
| `jira_api_url` | string | optional | plaintext | Jira instance base URL, https-only, max 255 chars |
| `jira_email` | string | optional | plaintext | Service account email used for Basic auth, max 255 chars |
| `jira_api_token` | string | optional | **encrypted (AES-256-GCM)** | API token; never returned in plaintext or as ciphertext over any API. GET responses surface `"********"` when stored, `null` when unset. |
| `jira_project_key` | string | optional | plaintext | Default project key (e.g. `HRM`); regex `/^[A-Z][A-Z0-9]+$/`, max 20 chars |

All four are independently nullable. Business Rule 6 ("Missing credentials") triggers when **any** of the four required-for-operation values is null/empty: any employee Jira endpoint or the `test-connection` endpoint (with empty body) returns 400.

---

## Response entities (live, in-memory)

These are TypeScript interfaces, mirrored as Zod schemas in `@hrm/dto` and as TS types in `@hrm/types`. They never persist to the database.

### `JiraStatus`

| Field | Type | Notes |
|---|---|---|
| `name` | string | Raw status name from Jira (e.g. `"In Progress"`). |
| `category` | `'to_do' \| 'in_progress' \| 'done'` | Mapped from Jira's `statusCategory.key` (`new` → `to_do`, `indeterminate` → `in_progress`, `done` → `done`). Any unknown category falls back to `to_do`. |

### `JiraPriority`

| Field | Type | Notes |
|---|---|---|
| `name` | string | e.g. `"High"`. |
| `icon_url` | string \| null | Absolute URL from Jira's `priority.iconUrl`. May be null if Jira omits it. |

### `JiraIssueType`

| Field | Type | Notes |
|---|---|---|
| `name` | string | e.g. `"Story"`. |
| `icon_url` | string \| null | From Jira's `issuetype.iconUrl`. |

### `JiraUser`

| Field | Type | Notes |
|---|---|---|
| `display_name` | string | From Jira's `user.displayName`. |
| `email` | string \| null | From Jira's `user.emailAddress`. May be null when the Jira user's email is private (GDPR). |

### `JiraTransition`

| Field | Type | Notes |
|---|---|---|
| `id` | string | Jira transition id, used in `PATCH .../status`. |
| `name` | string | Display label (e.g. `"Done"`). |

### `JiraTaskListItem`

The shape returned by `GET /api/v1/employee/jira/tasks`. Lighter than the detail to keep list responses small.

| Field | Type | Source |
|---|---|---|
| `issue_key` | string | Jira `issue.key` (e.g. `"HRM-123"`). |
| `summary` | string | Jira `fields.summary`. |
| `status` | `JiraStatus` | Mapped from `fields.status`. |
| `priority` | `JiraPriority \| null` | Mapped from `fields.priority`; null if issue has no priority. |
| `type` | `JiraIssueType` | Mapped from `fields.issuetype`. |
| `assignee` | `JiraUser \| null` | Mapped from `fields.assignee`; null if unassigned (rare in our flow since we filter by `assignee = accountId`, but possible if Jira changes between user-search and search calls). |
| `due_date` | string \| null | ISO-8601 date (no time) from `fields.duedate`. |
| `updated_at` | string | ISO-8601 datetime from `fields.updated`. |

### `JiraTaskDetail`

The shape returned by `GET /api/v1/employee/jira/tasks/:issueKey`. Extends `JiraTaskListItem` with description, reporter, labels, and available transitions.

| Field | Type | Source |
|---|---|---|
| (all fields from `JiraTaskListItem`) | — | — |
| `description` | string \| null | ADF flattened to plain text per [research.md R6](research.md#r6-adf-atlassian-document-format-flattening-to-plain-text). `null` when the issue has no description. |
| `description_adf` | object \| null | Raw ADF JSON tree from Jira (`fields.description`). `null` when no description. Schema: see `@hrm/dto` `AdfDocSchema` (open object — we don't validate inner structure). |
| `reporter` | `JiraUser \| null` | Mapped from `fields.reporter`. |
| `labels` | string[] | From `fields.labels` (always an array, possibly empty). |
| `available_transitions` | `JiraTransition[]` | From `GET /rest/api/3/issue/{key}/transitions` second call. |
| `created_at` | string | ISO-8601 datetime from `fields.created`. |

### `JiraConnectionTestResult`

The `data` payload returned by `POST /api/v1/admin/jira/test-connection` on success.

| Field | Type | Source |
|---|---|---|
| `project_name` | string | Jira `project.name`. |
| `project_key` | string | Jira `project.key`. |
| `server_info` | string | Constant `"Jira Cloud"` for now (Jira's deployment metadata is sparse on the project endpoint). |

### `JiraConfig` (internal, never returned)

Used internally by `JiraService` after `SettingService.getJiraConfig()` resolves. Lives in memory for the duration of a single request; never serialized.

| Field | Type | Notes |
|---|---|---|
| `apiUrl` | string | Plaintext from settings. |
| `email` | string | Plaintext from settings. |
| `apiToken` | string | Plaintext, decrypted from `Setting.value`. |
| `projectKey` | string | Plaintext from settings. |

When any field is missing/empty, `getJiraConfig()` returns `null` (signals "not configured" → 400 to caller).

---

## DTO entities (request payloads)

All DTOs live in `packages/dto/src/jira/` and are imported by the API and shared types package.

### `TestJiraConnectionDto` (POST `.../jira/test-connection` body — optional)

| Field | Type | Rule |
|---|---|---|
| `jira_api_url` | string | https URL, max 255. Required iff any other field is present. |
| `jira_email` | string | email format, max 255. Required iff any other field is present. |
| `jira_api_token` | string | max 500. Required iff any other field is present. |
| `jira_project_key` | string | regex `/^[A-Z][A-Z0-9]+$/`, max 20. Required iff any other field is present. |

Empty body OR all four fields together. Partial bodies → 422.

### `QueryJiraTasksDto` (GET `.../jira/tasks` query)

| Field | Type | Rule |
|---|---|---|
| `status` | `'to_do' \| 'in_progress' \| 'done' \| 'all'` | optional, default `all`. |
| `sort_by` | `'updated' \| 'created' \| 'priority'` | optional, default `updated`. |
| `sort_order` | `'asc' \| 'desc'` | optional, default `desc`. |
| `limit` | int | optional, default 20, min 1, max 50. |
| `next_page_token` | string | optional. Cursor returned by previous response; opaque (Jira's `nextPageToken`). When omitted, fetch first page. **Note:** This deviates from the original `page` parameter in spec — see [research.md R4](research.md#r4-jira-rest-api-surface--version-endpoints-auth) for rationale. |

### `UpdateJiraTaskStatusDto` (PATCH `.../jira/tasks/:issueKey/status` body)

| Field | Type | Rule |
|---|---|---|
| `transition_id` | string | required, non-empty. Must be one of the issue's available transitions (validated by Jira; we map a Jira 400 to our 422). |

### `UpdateSettingsDto` (M14 extension)

Spec Validation Rules section enumerates the four new optional Jira keys (lines 207–210). At the schema level:

| Field | Rule |
|---|---|
| `jira_api_url` | optional, https URL, max 255 |
| `jira_email` | optional, email, max 255 |
| `jira_api_token` | optional, string, max 500. Special pass-through: **the literal string `"********"` validates and is interpreted by `SettingService` as "do not modify"** (Business Rule 10). `null` clears the token. Any other value is encrypted and stored. |
| `jira_project_key` | optional, regex `/^[A-Z][A-Z0-9]+$/`, max 20 |

---

## Validation rules summary (cross-cutting)

| Concern | Where | Mechanism |
|---|---|---|
| URL param `:issueKey` shape | controller | `ZodValidationPipe` on a path-param schema: `/^[A-Z][A-Z0-9]+-\d+$/`. Invalid → 422. |
| Query param coercion + bounds | controller | Zod schema with `coerce.number()` for `limit`, enum for `status`/`sort_by`/`sort_order`. |
| Body shape on PATCH status | controller | `ZodValidationPipe(UpdateJiraTaskStatusSchema)`. |
| Body shape on POST test-connection | controller | `ZodValidationPipe(TestJiraConnectionSchema)` with `.refine` enforcing all-or-none on the four fields. |
| Settings update pass-through | service | `SettingService.bulkUpdate` checks each key for the `"********"` sentinel and skips upsert for that field. |
| Boot-time `ENCRYPTION_KEY` length | ConfigModule | Zod `.refine` decoding base64/hex to 32 bytes. App fails to start otherwise. |

---

## State transitions

The only state transitions in this module are **Jira issue status transitions**, executed via Jira's transition API. We do not maintain local state machines:

- The set of valid `transition_id` values for an issue is dynamic and workflow-scoped — we obtain it on each detail fetch.
- The local API does NOT pre-validate `transition_id` against the issue's allowed transitions; it forwards the request to Jira, and a Jira 400 is mapped to our 422 ([research.md R7](research.md#r7-jira-http-error-handling--retries)).

---

## Identity & relationships

- No M17 entity has a primary key (no DB persistence).
- The single relational anchor is `Employee.email` ↔ Jira `User.emailAddress` ↔ Jira `User.accountId`. The mapping is computed live on every list-tasks request ([research.md R5](research.md#r5-employee--jira-accountid-resolution)). No cache, no extra column on `Employee`.

---

## Volume & scale

- Jira has its own scaling characteristics; our backend is stateless w.r.t. Jira data.
- Per single-tenant deployment: ≤ 200 employees expected; each may make tens of list/detail calls per workday → low hundreds of Jira API calls per minute peak. Well under Jira Cloud's per-user rate limits (single service account is the bottleneck; Atlassian throttles by service-account too — see `Retry-After` handling in research R7).

---

## Out-of-model items (explicitly deferred)

- `Employee.jira_account_id` column to skip the user-search step on each list call — out of scope (Clarification #3 deferred this).
- Local cache of recently-fetched issues — out of scope (Business Rule 4: live fetch only).
- Audit trail of admin Jira-config changes (rotation events, test-connection results) — out of scope (deferred from `/speckit-clarify`).
- Webhook / push sync — out of scope (spec § Out of scope).
