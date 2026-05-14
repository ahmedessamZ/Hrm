# M17 Jira Integration — Research

**Phase:** 0 (Outline & Research)
**Date:** 2026-04-27
**Spec:** [spec.md](spec.md)

This document resolves all open implementation unknowns identified during planning, so that Phase 1 (data model, contracts, quickstart) can proceed with no ambiguity.

The spec was already clarified through `/speckit-clarify` (5 ratified Q/As under `## Clarifications` in [spec.md](spec.md)). Research here is exclusively about *how* to implement those decisions inside the existing NestJS codebase and against Jira Cloud REST API v3 as it stands in early 2026.

---

## R1. AES-256-GCM utility — file location and API shape

**Decision:** Create `apps/api/src/common/utils/encryption.util.ts` with two pure functions:

```text
encrypt(plaintext: string): string   // returns "<iv_b64>.<authTag_b64>.<ciphertext_b64>"
decrypt(payload: string): string     // throws on tamper / bad key
```

Key is read once on module init from `ConfigService.get('ENCRYPTION_KEY')` and validated to be exactly 32 bytes after base64/hex decoding (auto-detect: base64 = 44 chars with `=` padding; hex = 64 chars `[0-9a-f]`). IV is 12 random bytes per encryption. Output is a single string with `.` as separator (URL/printable-safe, easy to store in `Setting.value` TEXT column).

**Rationale:** No encryption helper exists in the repo today (codebase survey confirmed — see R3). Inlining the cipher in `JiraService` would couple the cipher to one feature; M16 (Audit) and any future secret-bearing module will want the same primitive. A pure utility avoids an `@Injectable()` boundary while still being trivially unit-testable. The dotted-string format is preferred over JSON because it stays under 500 chars (the existing DTO `maxLength` for `jira_api_token`) even with overhead, and avoids JSON-in-TEXT edge cases.

**Alternatives considered:**
- *Use a third-party package (`crypto-js`, `node-forge`)*: rejected — Node 20 LTS ships AES-256-GCM in `node:crypto`; adding a dep for one cipher is overkill.
- *Wrap as `@Injectable() EncryptionService`*: rejected — the function is stateless after key load. ConfigService injection happens once at boot via a small factory; no DI needed at call sites.
- *Per-record salt/HKDF derivation (Option D from clarification round)*: rejected during clarification — the operator already has a single deployment-scoped key; per-record derivation adds complexity without changing the threat model (DB compromise + key leak both still required for plaintext exposure).

---

## R2. Boot-time `ENCRYPTION_KEY` validation

**Decision:** Extend `apps/api/src/config/env.validation.ts` (Zod schema) with:

```text
ENCRYPTION_KEY: z.string().refine(decodesTo32Bytes, "ENCRYPTION_KEY must decode to 32 bytes (base64 or hex)")
```

`@nestjs/config`'s `validate` hook runs the schema at app boot, so missing/short keys cause `Nest application failed to start` with a clear message — fail-fast as required by Business Rule 1.

**Rationale:** The repo already centralizes env validation through `ConfigModule` + a Zod schema (codebase survey, R3.6). Adding the new key here is the idiomatic path; it also surfaces in any future `pnpm api typecheck` or env-doc generators that read the schema.

**Alternatives considered:**
- *Validate inside `EncryptionUtil` lazy-init*: rejected — defers the failure to first encrypt call, which may be hours after boot. Constitution Principle IV says "validate at system boundaries" and boot is the right boundary.

---

## R3. Codebase survey — what already exists vs. what M17 must add

(Findings from a focused exploration of `apps/api/src/`.)

| Area | Today | M17 action |
|---|---|---|
| Setting Prisma model | `Setting { key (unique varchar 255), value (text), createdAt, updatedAt }` — key/value table | No schema change. Add four keys via service. |
| `SettingService` | `getAll()`, `bulkUpdate(dto)`, `uploadLogo`, `deleteLogo`, `getPublic()`. `bulkUpdate` filters DTO keys against a `UPDATABLE_KEYS` ReadonlySet. No encryption awareness. | Extend `UPDATABLE_KEYS` with the four Jira keys. Add `getJiraConfig(): { url, email, token, projectKey } \| null` for internal use by `JiraService` (decrypts token). Add transform on `getAll()`/`bulkUpdate` to mask/preserve token (Business Rule 10). |
| `SettingPublicController` | Returns 4 branding keys only (`company_name`, `logo_light_url`, `logo_dark_url`, `primary_color`) via explicit allow-list. | No change required — Jira keys are not in the allow-list, so they remain hidden. The plan adds an explicit assertion in the M14 spec test to prevent regressions. |
| `UpdateSettingsSchema` (`packages/dto/src/setting/update-settings.schema.ts`) | Zod schema, 5 keys. Unknown keys silently stripped. | Extend with the four Jira keys + the `"********"`-pass-through rule for `jira_api_token` (Zod `.refine` at the schema level keeps mask values valid; the service interprets the mask as no-op). |
| `apps/api/src/common/` | Guards (`JwtAuthGuard`, `AdminGuard`, `EmployeeGuard`, `RolesGuard`, `PermissionsGuard`), interceptors (`ResponseInterceptor`, `LoggingInterceptor`), filter (`HttpExceptionFilter`), decorators (`@Public`, `@Roles`, `@Permissions`, `@CurrentUser`), `ZodValidationPipe`. No `utils/` subfolder yet. | Create `apps/api/src/common/utils/encryption.util.ts`. |
| HTTP client | None. No `@nestjs/axios`, axios, undici, or fetch usage in any service. Firebase Admin is the only external SDK in use. | Add `@nestjs/axios` + `axios` to `apps/api/package.json` and register `HttpModule` inside `JiraModule`. |
| ConfigModule | Global, Zod-validated env at boot. | Add `ENCRYPTION_KEY` (per R2). |
| Test harness | Service tests use `new SettingService(mockPrisma, mockStorage)` direct instantiation with `jest.fn()` mocks. No `Test.createTestingModule` for unit-level service tests. | Follow existing pattern. Provide `MockHttpService` for `JiraService` tests. |
| AppModule order | …NotificationModule, SettingModule. APP_GUARDs: `ThrottlerGuard`, `JwtAuthGuard`. | Register `JiraModule` after `SettingModule`. |

---

## R4. Jira REST API surface — version, endpoints, auth

**Decision:** Use Jira Cloud REST API v3, **`/rest/api/3/search/jql` (the new endpoint)**, Basic auth (`Authorization: Basic base64("email:token")`). Service account email + API token come from M14 settings.

**Rationale:**
- **Search endpoint:** The legacy `/rest/api/3/search` was progressively shut down through October 2025 and is now unsupported. The replacement `/rest/api/3/search/jql` uses cursor pagination via `nextPageToken` (no `total` count) and requires explicit `fields` parameter (default is `id` only). Confirmed via Atlassian community migration guide.
- **Auth:** Basic auth with API token remains supported for server-to-server scripted integrations. Caveat: Atlassian started enforcing **API token expiration lifecycles in 2025** — admins must rotate tokens. The connection-test endpoint (Business Rule 2) gives operators a self-service way to verify rotation worked.
- **Other endpoints used:** `/rest/api/3/user/search`, `/rest/api/3/issue/{key}`, `/rest/api/3/issue/{key}/transitions`, `/rest/api/3/project/{key}` — all stable as of 2026-04.

**Implication for spec:** Spec's `## Jira REST API Endpoints Used` table lists `/rest/api/3/search` — this MUST be updated to `/rest/api/3/search/jql` during implementation (called out explicitly in `tasks.md` work-item).

**Implication for pagination:** Spec Business Rule 8 says "map page/limit to startAt/maxResults". The new endpoint has no `startAt`. Options:
1. Translate page-based pagination to cursor-based by maintaining a server-side cursor cache (complex, stateful).
2. Switch the public API to cursor-based pagination too (`?next_page_token=...`).
3. Fetch all pages from Jira up to `(page * limit)` and slice client-side (works for low limits, breaks for deep pages).

**Decision:** Adopt option **2** — change the public list endpoint contract to **cursor pagination** (`next_page_token` query param + `next_page_token` in response meta). This is a deviation from spec Business Rule 8 — recorded as a follow-up clarification in `spec.md` during implementation, per Constitution Principle II.

**Alternatives considered:**
- *Stick with legacy `/rest/api/3/search`*: rejected — the endpoint is no longer reliable; production calls would 410/403 after the shutdown.
- *Server-side cursor cache to preserve page/limit API*: rejected — adds Redis dependency and stale-cursor edge cases for marginal UX gain. Cursor pagination is also Jira's native model now.

---

## R5. Employee → Jira `accountId` resolution

**Decision:** Two-step resolution per spec Clarification #3.
1. `GET /rest/api/3/user/search?query={employee.email}` — returns up to 50 users matching by prefix on `displayName` + `emailAddress`.
2. Filter the response to entries where `emailAddress === employee.email` (case-insensitive). Take the first match's `accountId`.
3. If no match (or employee has no `email`), short-circuit to empty list response.

**Rationale:**
- `query` is **prefix-match**, not exact, so a sub-string match could yield false positives (e.g., `john@a.com` and `john@b.com` both prefixed by `john`). The post-fetch exact-email filter closes this.
- The endpoint requires the **"Browse users and groups"** global permission on the service account. If absent, response is empty (not 403). This is acceptable — empty list is the same UX as "no Jira user matches", and admins can detect missing permissions via the test-connection endpoint failing.
- Atlassian privacy can null out `emailAddress` for users with hidden email visibility. In that case our exact match fails → empty list. Documented as a known limitation in the spec follow-up.

**Caching:** Per Clarification #3 and Business Rule 4 ("live fetch, no caching"), this lookup is performed on every list-tasks call. At expected employee scale (single-deployment HRM, dozens to low-hundreds of employees), the extra ~50ms per request is acceptable. Future optimization (storing `employee.jira_account_id` in M04) is explicitly out of scope.

---

## R6. ADF (Atlassian Document Format) flattening to plain text

**Decision:** Hand-write a minimal recursive walker in `apps/api/src/jira/utils/adf-to-text.util.ts`. No third-party ADF library.

**Algorithm (DFS over `node.content`):**
- `doc`: recurse children; join top-level blocks with `\n\n`.
- `paragraph`: recurse children, no extra markup; trailing newline.
- `heading`: recurse text; emit `text + "\n\n"` (drop level — plain text).
- `text`: emit `node.text`. If `node.marks` includes `link`, append ` (href)` after the text.
- `hardBreak`: emit `\n`.
- `bulletList` / `orderedList`: for each `listItem` child, prefix with `- ` (bullet) or `1. ` (ordered, 1-based counter), recurse into the item's children, then `\n`.
- `codeBlock`: recurse children (text only) into a block; wrap with triple-backtick fences.
- Any unknown node type: recurse `content` if present; else skip.
- Final pass: collapse 3+ consecutive `\n` to `\n\n`; trim outer whitespace.

**Rationale:** `@atlaskit/adf-utils` (~550kB, tree-shake-unfriendly) is overkill for ~7 node types. `adf-to-md` targets Markdown specifically and adds a non-trivial dep we don't need. ~80 lines of TypeScript with full unit-test coverage is the cleanest path. Per Clarification #2 we also return `description_adf` raw, so consumers who need formatting can render it themselves.

**Alternatives considered:**
- *`simple-adf-formatter`* (~2kB, plugin-based): viable, but the per-node functions are still ours to write and the abstraction adds an unnecessary import.
- *Regex-flatten-strings on the JSON*: rejected — would mishandle nested marks, code blocks, and link text.

---

## R7. Jira HTTP error handling & retries

**Decision:** Wrap all Jira calls in a small `JiraHttpClient` helper inside `JiraService` that:
1. Sets `Authorization: Basic …` from decrypted credentials.
2. Sets `timeout: 10_000` (Business Rule per spec impl-step 5).
3. Maps Jira responses to NestJS exceptions per spec Business Rule 7.
4. On `429` and `503`: respects `Retry-After` header (seconds), retries up to 2 times with capped backoff (max 8s total wait). On exhaustion, surfaces the original status with the spec-mapped message.
5. Logs each Jira call (URL, status, latency) at `debug` level for observability.

Status mapping (extends spec Business Rule 7):

| Jira status | Translated to | Message |
|---|---|---|
| 401 | 502 (BadGatewayException) | "Jira authentication failed" |
| 403 | 502 | "Insufficient Jira permissions" |
| 404 | 404 (NotFoundException) | "Jira issue not found" |
| 400 (invalid transition) | 422 (UnprocessableEntityException) | "Invalid transition for this issue" |
| 429 | 429 (ThrottlerException with Retry-After header passthrough) | "Jira rate limit exceeded, try again later" |
| 502/503/504 | 502 | "Jira service unavailable" |
| ETIMEDOUT/ECONNABORTED | 504 (GatewayTimeoutException) | "Jira request timed out" |

**Rationale:** Spec already specifies the externally-visible mapping. The retry budget on 429/503 keeps us a polite citizen of Jira's rate limit (spec out-of-scope for sophisticated circuit-breaker, but a 2-attempt retry costs nothing and prevents transient-failure flapping for end users).

**Sources:** Atlassian rate-limiting docs ([https://developer.atlassian.com/cloud/jira/platform/rate-limiting/](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/)). `Retry-After` is reliably present on 429 and "may be present" on 503.

---

## R8. HTTP client choice: `@nestjs/axios` vs native `fetch` vs `undici`

**Decision:** Use **`@nestjs/axios`** (`HttpService` wrapper around axios).

**Rationale:** For ~6 call sites with NestJS DI in place, `HttpService`:
- Slots in via constructor injection — same pattern as `PrismaService`.
- Lets us configure base URL, basic-auth header, and timeout in one place via `HttpModule.registerAsync` factory.
- Easy to mock in unit tests (provide `HttpService` mock; the `axios.AxiosInstance` shape is well-documented).
- Returns Observables; standard NestJS pattern is `firstValueFrom(http.get(...))` — used widely in NestJS examples.

**Alternatives considered:**
- *Native `fetch` (Node 20)*: works, but we'd hand-roll auth-header injection, error-mapping interceptor, and tests need MSW or `nock`. No real win for ~6 call sites.
- *`undici`*: high-perf, but call volume here is single-digit RPS; tuning HTTP/2 keep-alive isn't on the table. Rejected.

---

## R9. Test strategy alignment

**Decision:** Per Constitution Principle V, every `JiraService` method with branching logic ships with at least one Jest unit test using a mocked `HttpService`. No e2e harness is set up at the module level (M32 deferred). Spec Acceptance Criteria mention "e2e tests with mocked Jira API" — these become **service-level unit tests** that mirror the e2e paths (success + 400/401/403/404/422/429/502/504), and the deferral from e2e to service-level is recorded in spec follow-up per Principle V.

Test file plan:
- `jira.service.spec.ts` — covers `searchTasks`, `getTaskDetail`, `executeTransition`, `testConnection`, `resolveAccountId` × all error mappings.
- `jira.controller.spec.ts` — admin route wiring (test-connection with empty body & full body, partial body 422).
- `jira-employee.controller.spec.ts` — employee route wiring + missing-credentials → 400.
- `adf-to-text.util.spec.ts` — node-type-by-node-type coverage including unknown nodes.
- `encryption.util.spec.ts` — encrypt/decrypt round-trip, tamper detection, bad-key boot failure.

This follows the `setting.service.spec.ts` direct-instantiation pattern (no `Test.createTestingModule()` for unit tests).

---

## R10. Description format for the list endpoint

**Decision:** The list endpoint (`JiraTaskListItem`) does **NOT** include `description` or `description_adf`. Only the detail endpoint exposes them.

**Rationale:** Clarification #2 specifies both fields on the detail response. Including them in the list would inflate every response by ~kilobytes per task and re-fetching the same content from the server is the standard list/detail split in REST APIs. Spec Resource Shapes section (lines 96-122) already shows the list shape without description.

---

## Summary of unknowns resolved

| Unknown | Resolved in |
|---|---|
| AES-256-GCM utility shape | R1 |
| Where `ENCRYPTION_KEY` is validated | R2 |
| Whether an encryption helper already exists | R3 (no) |
| Whether `@nestjs/axios` is installed | R3 (no — must add) |
| Jira search endpoint to use (legacy vs new) | R4 (`/search/jql`) |
| Pagination shape (page/limit vs cursor) | R4 (cursor — deviation from spec) |
| accountId lookup behavior on prefix-match | R5 |
| ADF flattening strategy | R6 |
| Retry policy on 429/503 | R7 |
| HTTP client choice | R8 |
| Whether description appears on list responses | R10 (no, detail only) |

**Deviations from spec requiring follow-up clarification:**
1. Pagination model changes from `page/limit` (Business Rule 8) to cursor (`next_page_token`) — driven by Atlassian's `/search/jql` endpoint replacing `/search`. To be recorded in `spec.md` Clarifications during `/speckit-tasks` or implementation phase.
2. Search endpoint URL changes from `/rest/api/3/search` to `/rest/api/3/search/jql`. Same follow-up.

**No remaining NEEDS CLARIFICATION.** Phase 1 may proceed.
