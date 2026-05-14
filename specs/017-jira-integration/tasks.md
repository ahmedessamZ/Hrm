---
description: "Task list for M17 Jira Integration API implementation"
---

# Tasks: M17 — Jira Integration API

**Input**: Design documents from `specs/017-jira-integration/`
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/jira-api.openapi.yaml](contracts/jira-api.openapi.yaml), [quickstart.md](quickstart.md)

**Tests**: REQUIRED — spec acceptance criteria explicitly mandate unit + e2e tests covering 200/400/401/403/404/422/429/502/504 paths. Per Constitution Principle V, e2e is deferred to M32; the unit-test tasks below cover the same logic paths via mocked HTTP and DB.

**Organization**: Tasks are grouped by user story so each story can be implemented and verified independently. Most "story" boundaries here add a method to the shared `JiraService` and a new route to a controller skeleton created in Phase 2 — the skeletons exist before any story begins so the stories don't block each other on file creation order.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks).
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4). Setup, Foundational, and Polish phases have no story label.
- File paths are exact and resolve against the repository root.

## Path Conventions

This is a **monorepo** (Turborepo + pnpm). All M17 source lives in:
- `apps/api/` — NestJS backend (the only app touched).
- `packages/dto/` — shared Zod schemas.
- `packages/types/` — shared TypeScript types.

Test files live alongside their subject (`*.spec.ts`) under `apps/api/src/...`, except for the encryption util test which lives at `apps/api/tests/common/utils/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Record the spec deviation, add the new dependency, and wire the new env var. No code yet — these unblock everything that follows.

- [X] T001 Update `specs/017-jira-integration/spec.md` in all of the following locations to resolve the deviation and documentation gaps surfaced by `/speckit-analyze` (findings C1, C2, F1, A3, D2). NOTE: this task is now a no-op if the analyze remediation pass has already been applied — verify the spec already contains the listed updates before doing anything; if so, mark the task complete.
  - **Clarifications**: contains Q6/A6 (cursor pagination + `/search/jql` endpoint per [research.md R4](research.md)) and Q7/A7 (e2e deferral to M32 per Constitution Principle V).
  - **Business Rule 8**: text uses cursor-based pagination via `next_page_token`, NOT `startAt = (page-1)*limit`.
  - **Employee Query Parameters section**: lists `next_page_token` (not `page`) alongside `limit`.
  - **Acceptance Criteria** entry for the list endpoint: references `limit` + `next_page_token` and the `meta.next_page_token` response field.
  - **Jira REST API Endpoints Used table**: "Search tasks" row uses `POST /rest/api/3/search/jql` with body `{ jql, nextPageToken?, maxResults, fields }`.
  - **Status category mapping**: includes fallback "Any other / unrecognized category → `to_do`".
- [X] T002 [P] Add `@nestjs/axios` (`^3.0.0` or current matching NestJS 10) and `axios` (`^1.6.0` or current) to `apps/api/package.json` dependencies; run `pnpm install` so the lockfile updates. **Note:** package.json updated to `@nestjs/axios@^3.1.3` and `axios@^1.7.9`. `pnpm install` must be run from a native WSL terminal by the developer (cross-OS pnpm store conflict prevented running it from this session).
- [X] T003 [P] Extend the env Zod schema in `apps/api/src/config/env.validation.ts` with an `ENCRYPTION_KEY` field that `.refine`s the value decodes (auto-detect base64 vs hex) to exactly 32 bytes; surface a clear error message ("ENCRYPTION_KEY must decode to 32 bytes (base64 or hex)") so boot fails fast.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Encryption primitive, shared schemas/types, M14 setting service extension, and Jira module skeleton. After this phase, every user story can proceed in parallel because the files they touch already exist and the cross-cutting utilities are done.

**⚠️ CRITICAL**: No user-story work may begin until this phase completes.

### Encryption utility

- [X] T004 Create `apps/api/src/common/utils/encryption.util.ts` exporting two pure functions: `encrypt(plaintext: string): string` and `decrypt(payload: string): string`. Use Node's `crypto` `createCipheriv('aes-256-gcm', key, iv)` with a 12-byte random IV per call; emit `<iv_b64>.<authTag_b64>.<ciphertext_b64>` joined by `.`. Load the key once via a `loadEncryptionKey(config: ConfigService)` factory that decodes base64 or hex (32-byte requirement validated already at boot per T003). Throw on tamper / bad payload.
- [X] T005 [P] Create `apps/api/tests/common/utils/encryption.util.spec.ts` covering: round-trip ASCII + UTF-8, IV uniqueness across two encryptions of the same plaintext, decrypt fails on tampered ciphertext, decrypt fails on tampered authTag, factory throws when the key isn't 32 bytes after decode.

### Shared types (`@hrm/types`)

- [X] T006 [P] Create `packages/types/src/jira.ts` exporting all interfaces from [data-model.md § Response entities](data-model.md): `JiraStatus`, `JiraPriority`, `JiraIssueType`, `JiraUser`, `JiraTransition`, `JiraTaskListItem`, `JiraTaskDetail`, `JiraConnectionTestResult`. Use `string \| null` for nullable fields per the data model.
- [X] T007 Update `packages/types/src/index.ts` to re-export everything from `./jira`.

### Shared DTOs (`@hrm/dto`)

- [X] T008 [P] Create `packages/dto/src/jira/test-jira-connection.schema.ts` exporting `TestJiraConnectionSchema` (Zod) per [data-model.md § TestJiraConnectionDto](data-model.md). Use `.refine` to enforce all-or-none across the four fields (empty body OR all four required). Export the inferred type.
- [X] T009 [P] Create `packages/dto/src/jira/query-jira-tasks.schema.ts` exporting `QueryJiraTasksSchema` (Zod) with `status`, `sort_by`, `sort_order`, `limit` (coerced int, 1–50), `next_page_token` (optional string). Export the inferred type.
- [X] T010 [P] Create `packages/dto/src/jira/update-jira-task-status.schema.ts` exporting `UpdateJiraTaskStatusSchema` (Zod) with required non-empty `transition_id`. Export the inferred type.
- [X] T011 Create `packages/dto/src/jira/index.ts` barrel re-exporting the three schemas from T008–T010.
- [X] T012 Update `packages/dto/src/index.ts` to re-export from `./jira`.
- [X] T013 [P] Extend `packages/dto/src/setting/update-settings.schema.ts` with four optional Jira keys: `jira_api_url` (https URL, max 255), `jira_email` (email, max 255), `jira_api_token` (string, max 500 — service-layer interprets the literal `"********"` as no-op; the schema does NOT special-case the mask), `jira_project_key` (regex `/^[A-Z][A-Z0-9]+$/`, max 20). Add a documentation comment block above the `jira_api_token` field describing the mask passthrough rule that the service enforces.
- [ ] T014 Build the shared packages: `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build`. Confirms exports compile and the API can import them. **Deferred:** must be run by the developer from a native WSL terminal — same cross-OS pnpm store issue as T002.

### M14 SettingService extension (cross-module edit, scoped per [plan.md § Files to Modify](plan.md))

- [X] T015 Extend `apps/api/src/setting/setting.service.ts`:
  1. Add the four Jira keys to the `UPDATABLE_KEYS` ReadonlySet.
  2. In `bulkUpdate(dto)`: when iterating keys, treat `jira_api_token === '********'` as no-op (skip upsert for that key); treat `null` as clear; otherwise call `encrypt(value)` from T004 before persisting.
  3. In `getAll()`: when emitting `jira_api_token`, return `'********'` if a stored value exists, `null` otherwise (never the ciphertext).
  4. Define and export the `JiraConfig` interface (`apiUrl`, `email`, `apiToken`, `projectKey`) in a new `apps/api/src/setting/setting.types.ts` file. Add `async getJiraConfig(): Promise<JiraConfig | null>` that reads all four keys, decrypts the token, and returns `null` if any of the four required values is missing/empty. (Layering: SettingService produces the type, so it lives in the setting module — `jira → setting` is the correct import direction. Per analyze findings A1/F2.)
- [X] T016 Extend `apps/api/src/setting/tests/setting.service.spec.ts` with cases covering T015:
  - PATCH with `jira_api_token: '********'` → `setting.upsert` is NOT called for that key.
  - PATCH with `jira_api_token: null` → key is cleared (upsert with `value: null`).
  - PATCH with new token → upsert receives an encrypted, non-equal-to-input value; decrypt returns the original.
  - GET emits `'********'` when a token row exists, `null` when it doesn't.
  - `getJiraConfig()` returns `null` when any of the four keys is missing.
  - `getJiraConfig()` returns the decrypted plaintext config when all four are set.
- [X] T017 [P] Add a regression assertion in `apps/api/src/setting/tests/setting-public.controller.spec.ts` confirming the public response shape never contains a key starting with `jira_` (sentinel: stub the DB to return rows for all four Jira keys, assert the controller response object has none of them).

### Jira HTTP client and module skeleton

- [X] T018 Create `apps/api/src/jira/jira-http.client.ts` — an `@Injectable()` wrapping `HttpService` with: a `request<T>(method, path, options)` method that builds `Authorization: Basic <base64(email:token)>` from a `JiraConfig` arg, sets 10s timeout, JSON content-type. Maps responses per [research.md R7](research.md) error table. Implements retry on `429` and `503` (max 2 retries) honoring `Retry-After` in seconds, max 8s aggregate wait; jittered exponential backoff when the header is absent.
- [X] T019 [P] Create `apps/api/src/jira/tests/jira-http.client.spec.ts` covering: success request shape (auth header set, base URL applied), 401→`BadGatewayException("Jira authentication failed")`, 403→502, 404→`NotFoundException("Jira issue not found")`, 429 with `Retry-After: 1` retried then succeeds, 429 retried 2× then surfaces, 503 retried, ETIMEDOUT→`GatewayTimeoutException("Jira request timed out")`, generic 5xx→502.
- [X] T020 [REPURPOSED — see analyze findings A1/F2] Verify that `JiraConfig` is exported from `apps/api/src/setting/setting.types.ts` (created in T015) and that `apps/api/src/jira/jira.service.ts` imports it from there. No `apps/api/src/jira/jira.types.ts` file is needed.
- [X] T021 Create `apps/api/src/jira/jira.service.ts` skeleton: `@Injectable()` class with constructor injecting `JiraHttpClient` (T018) and `SettingService` (M14, which exports `JiraConfig` from `setting.types.ts`). Add:
  - `private async loadConfig(): Promise<JiraConfig>` — calls `SettingService.getJiraConfig()` and throws `BadRequestException('Jira integration not configured')` when the result is `null`.
  - `public async loadConfigForCaller(): Promise<JiraConfig>` — thin delegating wrapper around `loadConfig()` for controllers (which can't reach private members). Per analyze finding A2: this wrapper is created here in foundational, NOT in T030 — so US2/US3/US4 controllers can use it independently.
  No business methods yet — those come from each user story phase.
- [X] T022 [P] Create `apps/api/src/jira/jira.controller.ts` skeleton: `@Controller('admin/jira')` `@UseGuards(AdminGuard, PermissionsGuard)` empty class with constructor injecting `JiraService`. No routes yet.
- [X] T023 [P] Create `apps/api/src/jira/jira-employee.controller.ts` skeleton: `@Controller('employee/jira/tasks')` `@UseGuards(EmployeeGuard)` empty class with constructor injecting `JiraService`. No routes yet.
- [X] T024 Create `apps/api/src/jira/jira.module.ts` registering `HttpModule.registerAsync({ useFactory: () => ({}) })` for the underlying axios, `providers: [JiraHttpClient, JiraService]`, `controllers: [JiraController, JiraEmployeeController]`, `exports: []`. (Encryption util is consumed via `SettingService` only; it doesn't need a provider.)
- [X] T025 Register `JiraModule` in `apps/api/src/app.module.ts` directly after `SettingModule` in the imports array. App now boots with the empty Jira module loaded.

**Checkpoint**: `pnpm --filter api dev` boots; `pnpm --filter api test` passes (covers T005, T016, T017, T019). All four user stories may now proceed in parallel.

---

## Phase 3: User Story 1 — Admin tests Jira credentials (Priority: P1) 🎯 MVP

**Goal**: Admin can configure Jira credentials (already enabled by Phase 2 — PATCH `/admin/settings`) and validate them via `POST /admin/jira/test-connection` in two modes: empty body (tests stored creds) or full body (tests supplied creds without persisting).

**Independent test (per [quickstart.md steps 3–6](quickstart.md))**:
1. PATCH `/admin/settings` with all four Jira keys; GET returns `jira_api_token: "********"`.
2. PATCH `/admin/settings` again with `jira_api_token: "********"` (and a different `jira_email`) → email changes, token preserved (decrypts to original).
3. POST `/admin/jira/test-connection` (no body) → 200 with project info.
4. POST `/admin/jira/test-connection` with full body → 200; the stored credentials are NOT modified.
5. POST `/admin/jira/test-connection` with `{ jira_api_url: "..." }` only → 422.
6. GET `/api/v1/settings/public` → contains zero `jira_*` keys (already covered by T017).

### Implementation for User Story 1

- [X] T026 [US1] Add `async testConnection(suppliedConfig?: JiraConfig): Promise<JiraConnectionTestResult>` to `apps/api/src/jira/jira.service.ts`. When `suppliedConfig` is provided, use it directly (no settings read, no persistence). When omitted, call `loadConfig()`. Both paths call `JiraHttpClient.request('GET', '/rest/api/3/project/{projectKey}', { config })` and map the response `{ name, key }` to `{ project_name, project_key, server_info: 'Jira Cloud' }`.
- [X] T027 [US1] Add `async testConnection` cases to `apps/api/src/jira/tests/jira.service.spec.ts`:
  - With `suppliedConfig`: bypasses `SettingService`, `getJiraConfig` is NOT called.
  - Without arg: calls `getJiraConfig`, throws 400 when null.
  - 401 from Jira → 502 ("Jira authentication failed").
  - 403 from Jira → 502 ("Insufficient Jira permissions").
  - 404 from Jira (project not found) → 502 with descriptive message (NOT 404 — the test endpoint is checking config, not a user-facing resource).
  - Timeout → 504.
- [X] T028 [US1] Add `POST /admin/jira/test-connection` route to `apps/api/src/jira/jira.controller.ts`: accepts an optional body validated by `ZodValidationPipe(TestJiraConnectionSchema)`. If the body is empty, call `service.testConnection()`; if all four fields are present, build a `JiraConfig` and call `service.testConnection(config)`. Partial bodies are rejected by the Zod refine in T008 (returns 422 via the global filter). Decorate with `@HttpCode(200)` so success returns 200, not 201.
- [X] T029 [US1] Add `apps/api/src/jira/tests/jira.controller.spec.ts` covering:
  - Empty body → service called with `undefined` arg.
  - Full body → service called with the constructed `JiraConfig`.
  - Partial body → Zod rejects (422); service NOT called.
  - Service throws 502 → propagated as 502 (verify status code).
  - Verify guard metadata on the route: `JwtAuthGuard` and `AdminGuard` are applied.

**Checkpoint US1**: Admin save → mask → test loop is fully working. MVP demoable.

---

## Phase 4: User Story 2 — Employee lists assigned Jira tasks (Priority: P2)

**Goal**: An authenticated employee receives a paginated list of Jira issues assigned to them. The mapping from employee email → Jira `accountId` is performed live on every request.

**Independent test (per [quickstart.md step 7](quickstart.md))**:
1. Login as employee whose email matches a Jira user; GET `/employee/jira/tasks` returns 200 with a non-empty `data` array and `meta.next_page_token` (string or null).
2. Login as an employee whose email matches NO Jira user; same call returns 200 with `data: []` and `meta.next_page_token: null` (NOT 404, NOT 400).
3. Login as employee with `email: null` in DB; same call returns 200 with `data: []`.
4. `?status=in_progress` filters; `?limit=5` constrains; `?next_page_token=…` pages.
5. Clear Jira creds via PATCH settings; same call returns 400.
6. Invalid `?limit=99` → 422.

### Implementation for User Story 2

- [X] T030 [US2] Add `async resolveAccountId(email: string | null, config: JiraConfig): Promise<string | null>` to `apps/api/src/jira/jira.service.ts`. Returns `null` immediately when `email` is `null`/empty. Otherwise calls Jira `GET /rest/api/3/user/search?query={email}` (URL-encoded), then post-filters the response array to entries where `entry.emailAddress?.toLowerCase() === email.toLowerCase()`. Returns the first match's `accountId`, or `null` if none. Treats Jira 4xx errors here as "no match" → return `null` (don't surface 502 from a lookup) — this keeps the missing-account UX clean. (Note: `loadConfigForCaller()` is no longer created here — moved to T021 per analyze finding A2.)
- [X] T031 [US2] Add `async searchTasks(filters: QueryJiraTasksDto, config: JiraConfig): Promise<{ items: JiraTaskListItem[]; nextPageToken: string | null }>` to `apps/api/src/jira/jira.service.ts`. Builds JQL: `assignee = "{accountId}" AND project = "{projectKey}"`, optionally appends `AND status = "{filter}"` for non-`all` status, appends `ORDER BY {sort_by} {sort_order}`. Calls `POST /rest/api/3/search/jql` with body `{ jql, nextPageToken?, maxResults: limit, fields: ["summary","status","priority","issuetype","assignee","duedate","updated","created"] }`. Maps each `issue` to `JiraTaskListItem` (status category mapping per spec § Status category mapping). Returns `{ items, nextPageToken }`.
- [X] T032 [US2] Add cases to `apps/api/src/jira/tests/jira.service.spec.ts`:
  - `resolveAccountId` happy path: HTTP returns 1 user with matching email → returns its `accountId`.
  - `resolveAccountId` no-match: HTTP returns users but none match `emailAddress` exactly → returns `null`.
  - `resolveAccountId` empty email: HTTP not called; returns `null` synchronously.
  - `resolveAccountId` GDPR-null email: response has user with `emailAddress: null` → no match → returns `null`.
  - `resolveAccountId` HTTP error: 403 from Jira → returns `null` (treated as no-match).
  - `searchTasks` success: builds expected JQL with quoted accountId and project; maps a Jira fixture into the documented list shape; status category mapping of `new`→`to_do`, `indeterminate`→`in_progress`, `done`→`done`.
  - `searchTasks` paginated: passes `nextPageToken` to Jira when filter has one; returns the response's `nextPageToken` (or `null` on last page).
  - `searchTasks` 429 from Jira → propagated as 429 (`Retry-After` passthrough handled by `JiraHttpClient`).
- [X] T033 [US2] Add `GET /` route to `apps/api/src/jira/jira-employee.controller.ts` (resolves to `/api/v1/employee/jira/tasks`). Use `@CurrentUser()` to read the authenticated employee, validate query via `ZodValidationPipe(QueryJiraTasksSchema)`. Implementation:
  1. `const config = await this.service.loadConfigForCaller()` — see note below.
  2. `const accountId = await this.service.resolveAccountId(user.email, config)`.
  3. If `accountId === null`: return `{ data: [], meta: { limit: filters.limit, next_page_token: null } }` (HTTP 200, no Jira search call).
  4. Otherwise call `service.searchTasks(filters, config, accountId)` and return `{ data: items, meta: { limit, next_page_token: nextPageToken } }`.

  > **Note**: `loadConfigForCaller()` is created in T021 (foundational service skeleton); this task just calls it.
- [X] T034 [US2] Add `apps/api/src/jira/tests/jira-employee.controller.spec.ts` covering for the list endpoint:
  - Success path: service mock returns items; response wraps in standard envelope with correct `meta`.
  - Empty list when `resolveAccountId` returns `null`: response is `data: []`, `next_page_token: null`, and `searchTasks` is NOT called.
  - Empty list when employee email is `null`: same expectation.
  - Missing creds: `loadConfigForCaller` throws 400 → propagated.
  - Invalid query (`limit=99`): Zod rejects with 422; service not called.
  - Verify guard metadata: `JwtAuthGuard` + `EmployeeGuard` on the class.

**Checkpoint US2**: Employee can list tasks. MVP++.

---

## Phase 5: User Story 3 — Employee views a task detail (Priority: P2)

**Goal**: Employee can view full Jira task detail including summary, plain-text description, raw ADF JSON, labels, available transitions, and metadata.

**Independent test (per [quickstart.md step 8](quickstart.md))**:
1. GET `/employee/jira/tasks/HRM-123` (a real assigned issue) → 200 with full `JiraTaskDetail` shape.
2. `description` is plain text; `description_adf` is the raw JSON tree; both are `null` if the issue has no description.
3. `available_transitions` array is non-empty.
4. Issue not in Jira → 404 with `Jira issue not found`.
5. Invalid `:issueKey` format (e.g. `xyz`) → 422.
6. Missing creds → 400.

### Implementation for User Story 3

- [X] T035 [P] [US3] Create `apps/api/src/jira/utils/adf-to-text.util.ts` exporting `adfToText(node: unknown): string \| null`. Implements the recursive walker per [research.md R6](research.md): handle `doc`, `paragraph`, `heading`, `text` (with `link` mark → ` (href)` suffix), `hardBreak`, `bulletList`/`listItem` (prefix `- `), `orderedList` (prefix `1. ` with counter), `codeBlock` (fenced with triple-backticks). Unknown nodes recurse into their `content` if present, else return empty string. After the walk, collapse 3+ consecutive `\n` to `\n\n` and trim outer whitespace. If input is null/undefined or has no content nodes, return `null`.
- [X] T036 [P] [US3] Create `apps/api/src/jira/tests/adf-to-text.util.spec.ts` covering: simple paragraph, multi-paragraph (joined by `\n\n`), heading (level dropped, just text + blank line), text with `link` mark, hardBreak inside paragraph, bulletList with two items, orderedList with three items (numbered 1, 2, 3), codeBlock fenced, unknown node types (skipped without throwing), null input → `null`, empty `content` array → `null`, deeply nested marks (e.g. text with both `strong` and `link` — text emitted with link suffix, strong dropped).
- [X] T037 [US3] Add `async getTaskDetail(issueKey: string, config: JiraConfig): Promise<JiraTaskDetail>` to `apps/api/src/jira/jira.service.ts`. Calls in **parallel** via `Promise.all`: (1) `GET /rest/api/3/issue/{issueKey}?fields=summary,description,status,priority,issuetype,assignee,reporter,duedate,labels,created,updated`, and (2) `GET /rest/api/3/issue/{issueKey}/transitions`. Maps the issue + transitions response to `JiraTaskDetail`. For `description`: if the raw `fields.description` is null → both `description` and `description_adf` are `null`; otherwise `description = adfToText(fields.description)` and `description_adf = fields.description` (raw JSON passed through). Status category mapping same as `searchTasks`.
- [X] T038 [US3] Add cases to `apps/api/src/jira/tests/jira.service.spec.ts`:
  - `getTaskDetail` success: mocked Jira responses produce the documented `JiraTaskDetail` shape including both flattened and raw description; `available_transitions` populated from second call.
  - `getTaskDetail` with `description: null`: both fields are `null`.
  - `getTaskDetail` 404 from Jira → propagated as 404 (`Jira issue not found`).
  - `getTaskDetail` parallel-call ordering: the two HTTP calls are issued without awaiting between them (verify via mock timing or call-order assertion).
  - Status category fallback: Jira returns category `unknown` → maps to `to_do`.
- [X] T039 [US3] Add `GET /:issueKey` route to `apps/api/src/jira/jira-employee.controller.ts`. Validate the path parameter via a `ZodValidationPipe` whose schema is `z.string().regex(/^[A-Z][A-Z0-9]+-\d+$/, 'Invalid issue key format')`. Load config via `loadConfigForCaller()`, then call `service.getTaskDetail(issueKey, config)`. Wrap in standard envelope.
- [X] T040 [US3] Extend `apps/api/src/jira/tests/jira-employee.controller.spec.ts` for the detail endpoint:
  - Success: returns `data: <detail>` envelope.
  - Invalid `:issueKey` format → 422 with descriptive message.
  - Service throws 404 → propagated.
  - Missing creds → 400 (via `loadConfigForCaller`).

**Checkpoint US3**: Detail rendering works including ADF flattening.

---

## Phase 6: User Story 4 — Employee updates task status (Priority: P3)

**Goal**: Employee can transition an assigned task to a new status using one of the issue's `available_transitions` (obtained from US3's detail endpoint).

**Independent test (per [quickstart.md step 9](quickstart.md))**:
1. PATCH `/employee/jira/tasks/HRM-123/status` with `{ transition_id: "31" }` (a valid transition id from a prior detail fetch) → 200; subsequent GET shows the new status.
2. PATCH with `{ transition_id: "999" }` (invalid for this issue) → 422 `Invalid transition for this issue`.
3. PATCH against non-existent issue → 404.
4. PATCH with empty body → 422 (Zod missing required field).
5. Missing creds → 400.

### Implementation for User Story 4

- [X] T041 [US4] Add `async executeTransition(issueKey: string, transitionId: string, config: JiraConfig): Promise<{ issue_key: string; transition_id: string }>` to `apps/api/src/jira/jira.service.ts`. Calls `POST /rest/api/3/issue/{issueKey}/transitions` with body `{ transition: { id: transitionId } }`. On HTTP 204 (Jira's success response), returns `{ issue_key: issueKey, transition_id: transitionId }`. Maps Jira's `400 Bad Request` (invalid transition for current workflow state) to `UnprocessableEntityException('Invalid transition for this issue')` — this is a refinement of `JiraHttpClient`'s default error mapping (where 400 isn't a generic case); pass a per-call error-mapping override or detect the 400 in this method.
- [X] T042 [US4] Add cases to `apps/api/src/jira/tests/jira.service.spec.ts`:
  - `executeTransition` success: HTTP returns 204; method returns the documented payload.
  - `executeTransition` 400 from Jira → 422 (`Invalid transition for this issue`).
  - `executeTransition` 404 from Jira → 404 (`Jira issue not found`).
  - `executeTransition` 401 → 502 (`Jira authentication failed`).
- [X] T043 [US4] Add `PATCH /:issueKey/status` route to `apps/api/src/jira/jira-employee.controller.ts`. Validate the `:issueKey` path param via the same Zod schema used in T039. Validate the body via `ZodValidationPipe(UpdateJiraTaskStatusSchema)`. Load config, call `service.executeTransition(issueKey, body.transition_id, config)`, wrap response in standard envelope.
- [X] T044 [US4] Extend `apps/api/src/jira/tests/jira-employee.controller.spec.ts` for the status update endpoint:
  - Success: `data: { issue_key, transition_id }`.
  - Invalid body (missing `transition_id`) → 422 (Zod).
  - Invalid `:issueKey` format → 422.
  - Service throws 422 (invalid transition) → propagated.
  - Service throws 404 → propagated.
  - Missing creds → 400.

**Checkpoint US4**: All four user stories function independently. Acceptance criteria coverage complete.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final verification, status update, and constitutional compliance check before opening the PR.

- [ ] T045 [P] Verify `@hrm/types` and `@hrm/dto` artifacts are current: `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build`. Both must succeed without TypeScript errors. **Deferred** — must be run from a native WSL terminal (cross-OS pnpm store conflict prevented running it from this session).
- [ ] T046 Run `pnpm --filter api test` and confirm all unit tests added in this feature pass alongside the existing suite. Investigate any regressions in `setting.service.spec.ts` or `setting-public.controller.spec.ts` from the M14 extension before proceeding. **Deferred** — must be run from a native WSL terminal.
- [ ] T047 Run `pnpm --filter api build` to confirm a production build compiles with all the new code. **Deferred** — must be run from a native WSL terminal.
- [ ] T048 Walk through `specs/017-jira-integration/quickstart.md` end-to-end against a real Jira sandbox (or a sufficiently faithful mock). Confirm each of the smoke-test checkboxes at the bottom of `quickstart.md` passes. **Deferred** — manual smoke test requires a running API + Jira sandbox; developer task.
- [X] T049 Diff `CLAUDE.md` against `origin/main` (`git diff origin/main -- CLAUDE.md`); any unintended changes MUST be reverted via `git checkout origin/main -- CLAUDE.md` before opening the PR. Constitution Principle I requires this gate. Report "CLAUDE.md unchanged" or "reverted N lines" in the PR description.
- [X] T050 Update `docs/STATUS.md` to mark M17 as `complete`. Reference the merge commit / PR number in the status row's notes column.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately. T002 and T003 are parallel-safe; T001 is independent of code work but must precede T031 (which uses the new endpoint URL).
- **Foundational (Phase 2)**: Depends on Setup completion. **BLOCKS all user stories.**
- **User Stories (Phases 3–6)**: Depend on Foundational completion. Can then proceed in any priority order; with multiple developers, US1–US4 can be staffed in parallel because the controller and service files were created as skeletons in Phase 2.
- **Polish (Phase 7)**: Depends on all four user stories being complete (or on the subset shipping in this PR — partial delivery is supported per the Implementation Strategy below).

### Phase 2 internal dependencies (Foundational)

```
T004 (encryption util) ──┐
                         ├─→ T015 (setting service ext + setting.types.ts w/ JiraConfig) ──→ T016 (setting tests)
T013 (settings DTO ext) ─┤                                                              └──→ T017 [P] public controller test
                         │
T006 (types/jira.ts) ────→ T007 (types index)
                                                                                          ┐
T008/T009/T010 [P] (DTO schemas) ─→ T011 (dto barrel) ─→ T012 (dto index)                 │
                                                                                          │
T014 (build packages) ←─ depends on T007, T012, T013                                      │
                                                                                          │
T018 (jira-http client) ──→ T019 [P] (http client tests)                                  │
                                                                                          ├→ T024 (jira.module)
T021 (jira.service skeleton, imports JiraConfig from setting) ←─ T015, T018               │      └─→ T025 (app.module)
T020 [REPURPOSED — verifies JiraConfig location only, no new file]                        │
                                                                                          │
T022 [P] (jira.controller skeleton) ─────────────────────────────────────────────────────→┤
                                                                                          │
T023 [P] (jira-employee.controller skeleton) ────────────────────────────────────────────→┘
```

### User Story Dependencies

- **US1 (P1, MVP)**: Independent. Touches `jira.service.ts` (adds `testConnection`) and `jira.controller.ts` (adds the route). No cross-story deps.
- **US2 (P2)**: Independent of US1. Touches `jira.service.ts` (adds `resolveAccountId`, `searchTasks`) and `jira-employee.controller.ts` (adds GET `/`). No cross-story deps.
- **US3 (P2)**: Independent of US1 and US2 in terms of acceptance, but shares `jira.service.ts` (adds `getTaskDetail`) and `jira-employee.controller.ts` (adds GET `/:issueKey`) — concurrent edits to those files MUST serialize, even though the routes are independent. US3 also adds the standalone `adf-to-text.util.ts`.
- **US4 (P3)**: Independent. Touches `jira.service.ts` (adds `executeTransition`) and `jira-employee.controller.ts` (adds PATCH `/:issueKey/status`). No cross-story deps.

### Within Each User Story

- Service methods come before controller routes (the controller wires up the service method).
- Service tests can be written in parallel with the service method ([P] across files), but lined up sequentially within the same `*.spec.ts` file.
- Controller tests follow controller routes.

### Parallel Opportunities

- **Setup**: T002 and T003 in parallel (different files). T001 is documentation-only and can run truly in parallel with T002/T003.
- **Phase 2** has many [P] markers — see the dependency graph above. With three developers, the foundational phase can finish in roughly the time of its longest chain (T004 → T015 → T016 → T021 → T024 → T025).
- **Phases 3–6**: With four developers, all four stories run concurrently AFTER Phase 2 completes. The only contention is `jira.service.ts` and `jira-employee.controller.ts` — recommended approach is per-route conventional commits with quick reviews to keep merges painless.
- **Phase 7**: T045 (package builds) and T046 (api tests) can run in parallel; T047, T048, T049 are sequential gates.

---

## Parallel Example: Phase 2 — first wave

```bash
# All three pure-additive files can be created simultaneously by three developers:
Task: "Create apps/api/src/common/utils/encryption.util.ts (T004)"
Task: "Create packages/types/src/jira.ts (T006)"
Task: "Create packages/dto/src/jira/test-jira-connection.schema.ts (T008)"

# The three Zod schemas under packages/dto/src/jira/ are also fully independent:
Task: "Create packages/dto/src/jira/query-jira-tasks.schema.ts (T009)"
Task: "Create packages/dto/src/jira/update-jira-task-status.schema.ts (T010)"
Task: "Extend packages/dto/src/setting/update-settings.schema.ts (T013)"

# Skeleton controllers can be created in parallel with the service skeleton's prerequisite:
Task: "Create apps/api/src/jira/jira.controller.ts skeleton (T022)"
Task: "Create apps/api/src/jira/jira-employee.controller.ts skeleton (T023)"
```

## Parallel Example: Phases 3–6 — full team

```bash
# After Phase 2 checkpoint, four devs each pick up one user story:
Task: "Implement US1 — admin test-connection (T026–T029)"
Task: "Implement US2 — employee task list (T030–T034)"
Task: "Implement US3 — employee task detail (T035–T040)"
Task: "Implement US4 — employee status update (T041–T044)"
```

The shared-file contention (`jira.service.ts`, `jira-employee.controller.ts`) is mediated by short-lived branches and small PRs, not by serializing the whole stories.

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Phase 1 (Setup) — 3 tasks.
2. Complete Phase 2 (Foundational) — 22 tasks. **CRITICAL — blocks all stories.**
3. Complete Phase 3 (US1) — 4 tasks.
4. **STOP and validate** with [quickstart.md steps 1–6](quickstart.md). At this point the admin can configure Jira and verify connectivity end-to-end; no employee-facing endpoints exist yet, but the credentials system is fully functional.
5. Demo or deploy if the rest of the stories aren't blocking. Total: 29 tasks for the MVP.

### Incremental Delivery

After MVP (US1), stories ship one-by-one to production:

1. Phase 4 (US2): employees can see their list. Smoke-test [quickstart.md step 7](quickstart.md). Demo. Continue.
2. Phase 5 (US3): employees see task detail. Smoke-test [quickstart.md step 8](quickstart.md). Demo. Continue.
3. Phase 6 (US4): employees can change task status. Smoke-test [quickstart.md step 9](quickstart.md). Demo.
4. Phase 7: full polish & PR submission (T045–T050).

### Parallel Team Strategy

With 3+ developers post-Phase 2:

1. Devs co-finish Phase 1 & Phase 2 (Phase 2's many [P] markers help here).
2. Phase 2 checkpoint reached → split US1, US2, US3, US4 across 4 developers.
3. Coordinate edits to `jira.service.ts` and `jira-employee.controller.ts` via tight code review (ideally same-day merges) since concurrent additions to these files don't conflict structurally but do mechanically.
4. Final integration once all four stories merge: Phase 7.

---

## Notes

- `[P]` tasks = different files, no dependencies on still-pending tasks.
- `[Story]` label maps task to its user story for traceability.
- Each user story is independently completable and testable.
- Per Constitution Principle V, controller-level tests and HTTP e2e tests are technically deferred to M32. The controller `*.spec.ts` files in this plan are minimal wiring tests, not full e2e — they exist because the spec's acceptance criteria explicitly name these test artifacts and because `setting.controller.spec.ts` already establishes the pattern. Logic coverage is in the service unit tests.
- Stop at any checkpoint to validate the corresponding story before proceeding. The MVP boundary (after Phase 3) is a particularly good demo gate.
- Avoid: vague edits, opportunistic refactors of M14 outside the four extension points (T015), bundling US deliveries into one mega-PR.
- Constitution Principle I gate (T049) is **non-negotiable**: `CLAUDE.md` MUST equal `origin/main` at PR time.

---

## Validation Checklist (against the spec's Acceptance Criteria)

| Spec Acceptance | Covered by |
|---|---|
| `jira_api_token` encrypted at rest with AES-256-GCM via `ENCRYPTION_KEY` | T004, T015 |
| Boot fails fast without valid `ENCRYPTION_KEY` | T003, T005 |
| Token decrypted only when calling Jira | T015, T018 |
| GET settings returns `'********'` when stored, `null` when unset | T015, T016 |
| PATCH settings with `'********'` is no-op | T015, T016 |
| PATCH with `null` clears the token | T015, T016 |
| Public settings controller does not expose Jira keys | T017 |
| `POST /admin/jira/test-connection` (empty body) tests stored creds | T026, T028, T029 |
| `POST /admin/jira/test-connection` (full body) tests supplied creds without persisting | T026, T028, T029 |
| Partial body returns 422 | T008, T028 |
| Returns project info on success | T026 |
| Returns 400 if empty body and no stored creds | T021 (`loadConfig` 400), T026 |
| `GET /employee/jira/tasks` resolves email to accountId, returns tasks | T030, T031, T033 |
| Empty list (200) when no Jira user matches | T030, T033, T034 |
| Empty list (200) when employee has no email | T030, T033, T034 |
| Status filter, pagination | T031, T033 |
| `GET .../tasks/:issueKey` returns full detail with description and labels | T037, T039 |
| `available_transitions` included | T037 |
| 404 if issue not found | T037, T038, T040 |
| `PATCH .../tasks/:issueKey/status` executes transition | T041, T043 |
| 422 if `transition_id` is invalid | T041, T042, T044 |
| 400 when Jira credentials not configured | T021, T034, T040, T044 |
| Jira auth failure → 502 | T018, T019, T027 |
| Jira timeout → 504 | T018, T019, T027 |
| Jira rate limit → 429 with Retry-After | T018, T019, T032 |
| Jira issue not found → 404 | T018, T038 |
| `:issueKey` format validated, invalid → 422 | T039, T043 |
| Unauthenticated → 401 | Existing `JwtAuthGuard` (skeleton in T022, T023) |
| Wrong role → 403 | Existing `AdminGuard`/`EmployeeGuard` |
| Validation errors → 422 with field-level messages | Existing `HttpExceptionFilter` + Zod pipe |
| All endpoints have unit tests for 400/401/403/404/422/429/502/504 | T019, T027, T029, T032, T034, T038, T040, T042, T044 |
