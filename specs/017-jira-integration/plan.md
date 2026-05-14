# Implementation Plan: M17 — Jira Integration API

**Branch**: `feature/017-Jira-Integration` (operational; per-spec dir is `017-jira-integration/`)
**Date**: 2026-04-27
**Spec**: [spec.md](spec.md)
**Research**: [research.md](research.md) · **Data model**: [data-model.md](data-model.md) · **Contracts**: [contracts/jira-api.openapi.yaml](contracts/jira-api.openapi.yaml) · **Quickstart**: [quickstart.md](quickstart.md)

---

## Summary

Backend module exposing two surfaces:
1. **Admin** — extends M14's settings endpoint to accept four new Jira keys (with `jira_api_token` encrypted via AES-256-GCM at rest and masked on read), and adds a `POST /admin/jira/test-connection` endpoint that can validate either stored credentials (empty body) or supplied-but-not-persisted credentials (full body).
2. **Employee** — three live-fetch endpoints (`GET /employee/jira/tasks`, `GET .../tasks/:issueKey`, `PATCH .../tasks/:issueKey/status`) that proxy to Jira Cloud REST API v3 using the configured service account, filtered by the authenticated employee's email mapped to a Jira `accountId`.

Technical approach is fully resolved in [research.md](research.md): one new module (`apps/api/src/jira/`), one cross-cutting utility (`apps/api/src/common/utils/encryption.util.ts`), one new dependency (`@nestjs/axios` + `axios`), one new env var (`ENCRYPTION_KEY`), and surgical extensions to the M14 setting service/DTO. No new Prisma models, no migrations.

A single deviation from the spec is recorded for resolution during `/speckit-tasks`: the Jira `/rest/api/3/search` endpoint shut down in late 2025; we use `/rest/api/3/search/jql` instead, which forces cursor-based pagination (`next_page_token`) in our public list endpoint. The change is contained to the `QueryJiraTasksDto` and the list response `meta` block; downstream consumers (frontend) will use the cursor.

---

## Technical Context

**Language/Version:** TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies:** NestJS 10, Prisma 5, `@nestjs/config`, `@nestjs/event-emitter`, `@nestjs/throttler` (all already in `apps/api`); **adds `@nestjs/axios` + `axios`**
**Storage:** PostgreSQL 15 via Prisma — only the existing `settings` table is touched; no migrations.
**Testing:** Jest 29 + ts-jest. Unit tests with direct `new Service(mock, mock)` instantiation per the established pattern in `setting.service.spec.ts`. No e2e harness at module level (M32 deferred — recorded in spec follow-up per Constitution Principle V).
**Target Platform:** Single deployment per client (PaaS). Backend runs on Node 20 in a Linux container behind the existing API ingress.
**Project Type:** web-service — backend module inside a Turborepo monorepo (`apps/api/`). No frontend deliverables in this module (frontend integration is covered by the Employee Portal UI modules).
**Performance Goals:** Each Jira-backed endpoint should complete in p95 ≤ 1.5s under typical Jira Cloud latency (~300–800ms per call) plus our user-search resolution overhead (~50ms). Boot time MUST not regress: ENCRYPTION_KEY validation is O(1).
**Constraints:**
- Live fetch only — no local caching of Jira data (Business Rule 4).
- 10s timeout per Jira call; up to 2 retries on `429`/`503` with `Retry-After` honored ([research.md R7](research.md)).
- `jira_api_token` MUST never appear in plaintext or as ciphertext on any API response (Business Rule 10).
- The `setting-public.controller.ts` MUST NOT expose any `jira_*` key (Business Rule 10).
- Boot MUST fail fast if `ENCRYPTION_KEY` is missing or doesn't decode to 32 bytes ([research.md R2](research.md)).
**Scale/Scope:** Single deployment ≤ 200 employees; expected peak ≈ 100 Jira API calls/min from the service account. Well under Jira Cloud's per-account rate limit.

No remaining `NEEDS CLARIFICATION`.

---

## Constitution Check

*Initial gate (pre-Phase-0). Re-evaluated post-Phase-1 — see "Post-Design Constitution Re-Check" section near the end.*

| Principle | Compliance | Notes |
|---|---|---|
| **I. CLAUDE.md Integrity (NON-NEGOTIABLE)** | ✅ | This plan does NOT modify `CLAUDE.md`. Phase 1 step 3 of the speckit-plan skill normally runs `update-agent-context.sh claude` which would mutate `CLAUDE.md`; that step is **explicitly skipped** here per Principle I and the constitution's Sync Impact Report (deferred TODO `SPECKIT_PLAN_HOOK`). The spec already added the new `@nestjs/axios` dependency tag to its own `## Active Technologies` block; no global guidance change is needed. |
| **II. Spec-Driven Development** | ✅ | Spec exists with 5 ratified clarifications under `## Clarifications` (Session 2026-04-27). Plan, research, data-model, contracts, quickstart all live in `specs/017-jira-integration/`. The pagination deviation flagged in [research.md R4](research.md) is documented for follow-up clarification rather than buried in plan; will be added to spec's Clarifications section as Q6/A6 during `/speckit-tasks`. |
| **III. Module Scope Discipline** | ✅ with note | M17 owns: the new `jira/` module, the new encryption utility, and the new `ENCRYPTION_KEY` env wiring. The cross-module edits to M14 (`SettingService`, `setting-public.controller.ts`, `UpdateSettingsSchema`) are **direct consequences of M17's contract** (Principle III: "M05 may tighten M04's `EmployeeService.create()`…") and are explicitly scoped under "Files to Modify" below. No M14 internals are refactored opportunistically. |
| **IV. Architectural Conventions Are Normative** | ✅ | Strict adherence: Controller → DTO → Service → Prisma; Zod via `@hrm/dto`; `JwtAuthGuard` + `AdminGuard`/`EmployeeGuard`; ResponseInterceptor + HttpExceptionFilter; UUID PKs (N/A — no new tables); no `tenant_id`; httpOnly cookies (existing). The new HTTP client is wrapped via `HttpModule.registerAsync` so it slots into NestJS DI cleanly. |
| **V. Service-Layer Test Coverage** | ✅ | Spec acceptance criteria require unit + e2e tests with mocked Jira API. Per Principle V, e2e is deferred to M32 — we satisfy the criteria with service-level unit tests covering each branching path (success + 400/401/403/404/422/429/502/504), recorded in [research.md R9](research.md). The `tasks.md` (next phase) will list one unit test per branching method. |

**Gate result:** PASS. No Complexity Tracking entries required.

---

## Project Structure

### Documentation (this feature)

```text
specs/017-jira-integration/
├── plan.md              ← this file
├── spec.md              ← (with /speckit-clarify Session 2026-04-27)
├── research.md          ← Phase 0 output
├── data-model.md        ← Phase 1 output
├── quickstart.md        ← Phase 1 output
├── contracts/
│   └── jira-api.openapi.yaml  ← Phase 1 output
└── tasks.md             ← Phase 2 output (NOT created here; via /speckit-tasks)
```

### Source code (within the existing monorepo)

```text
apps/api/                           ← NestJS API (only app touched by this feature)
├── src/
│   ├── common/
│   │   └── utils/
│   │       └── encryption.util.ts          ← NEW (AES-256-GCM)
│   ├── config/
│   │   └── env.validation.ts               ← MODIFIED (add ENCRYPTION_KEY)
│   ├── modules/
│   │   ├── jira/                           ← NEW MODULE
│   │   │   ├── jira.module.ts
│   │   │   ├── jira.service.ts
│   │   │   ├── jira.controller.ts          ← admin (test-connection)
│   │   │   ├── jira-employee.controller.ts ← employee (3 routes)
│   │   │   ├── jira-http.client.ts            ← thin axios wrapper w/ auth + retry
│   │   │   ├── utils/
│   │   │   │   └── adf-to-text.util.ts        ← ADF flattener
│   │   │   └── tests/
│   │   │       ├── jira.service.spec.ts
│   │   │       ├── jira-http.client.spec.ts
│   │   │       ├── jira.controller.spec.ts
│   │   │       ├── jira-employee.controller.spec.ts
│   │   │       └── adf-to-text.util.spec.ts
│   │   └── setting/                        ← MODIFIED (M14)
│   │       ├── setting.service.ts          ← MODIFIED (encrypt/mask Jira keys, getJiraConfig)
│   │       ├── setting.types.ts            ← NEW (exports JiraConfig — analyze A1/F2)
│   │       └── tests/setting.service.spec.ts ← MODIFIED (add Jira-key cases)
│   └── app.module.ts                       ← MODIFIED (register JiraModule)
└── tests/
    └── common/utils/encryption.util.spec.ts ← NEW

packages/dto/
└── src/
    ├── jira/                               ← NEW
    │   ├── update-jira-task-status.schema.ts
    │   ├── query-jira-tasks.schema.ts
    │   ├── test-jira-connection.schema.ts
    │   └── index.ts
    ├── setting/
    │   └── update-settings.schema.ts       ← MODIFIED (4 Jira keys + mask passthrough)
    └── index.ts                            ← MODIFIED (re-export jira/*)

packages/types/
└── src/
    ├── jira.ts                             ← NEW (JiraTaskListItem, JiraTaskDetail, etc.)
    └── index.ts                            ← MODIFIED (re-export jira)
```

**Structure decision:** Single existing app (`apps/api`) plus shared packages (`@hrm/dto`, `@hrm/types`). The web app (`apps/web`) is not modified by this feature. This matches the spec's "backend only" annotation.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `JwtAuthGuard` | `apps/api/src/common/guards/jwt-auth.guard.ts` | JWT cookie/Bearer auth | All four new HTTP endpoints |
| `AdminGuard` | `apps/api/src/common/guards/admin.guard.ts` | `user.type === 'admin'` enforcement | `JiraController` (admin test-connection) |
| `EmployeeGuard` | `apps/api/src/common/guards/employee.guard.ts` | `user.type === 'employee'` enforcement | `JiraEmployeeController` (3 routes) |
| `@CurrentUser()` | `apps/api/src/common/decorators/current-user.decorator.ts` | Inject auth user into handler | `JiraEmployeeController` (uses `user.email`) |
| `ResponseInterceptor` | `apps/api/src/common/interceptors/response.interceptor.ts` | `{ status, message, data }` wrap | All endpoints (global) |
| `HttpExceptionFilter` | `apps/api/src/common/filters/http-exception.filter.ts` | `{ status: false, message, errors }` error shape | All endpoints (global) |
| `ZodValidationPipe` | `apps/api/src/common/pipes/zod-validation.pipe.ts` | Zod-driven body/query validation | Per-route in both controllers |
| `SettingService.bulkUpdate()` | `apps/api/src/setting/setting.service.ts` | Transactional upsert across keys | Extended (not duplicated) for Jira keys |
| `SettingService.getAll()` | same | Aggregated read of settings | Extended to mask `jira_api_token` |
| `setting-public.controller.ts` allow-list | `apps/api/src/setting/setting-public.controller.ts` | Public settings filtered to safe keys | No code change needed; new test asserts Jira keys remain hidden |
| `UpdateSettingsSchema` | `packages/dto/src/setting/update-settings.schema.ts` | Settings input validation | Extended with 4 Jira keys + mask passthrough |
| `ConfigService` (`@nestjs/config`) | `apps/api/src/config/` | Typed env access | Reads `ENCRYPTION_KEY` once at boot for `EncryptionUtil`; Jira creds loaded from settings, not env |
| `PrismaService` | `apps/api/src/prisma/prisma.service.ts` (assumed location) | DB access | Indirect — only via `SettingService` |
| `Setting` Prisma model | `apps/api/prisma/schema.prisma` | Key-value setting storage | Holds 4 new keys (no schema change) |
| Test pattern: factory mocks + direct service instantiation | `apps/api/src/setting/tests/setting.service.spec.ts` | Reference for new tests | `jira.service.spec.ts`, `jira-employee.controller.spec.ts`, `encryption.util.spec.ts` |
| `firstValueFrom` Observable→Promise | `rxjs` (existing transitive dep) | Convert `HttpService` Observables | Inside `JiraHttpClient` |

---

## File Inventory

### Files to Create

**Backend (`apps/api/`)**

- `apps/api/src/common/utils/encryption.util.ts` — AES-256-GCM `encrypt`/`decrypt` pure functions, key loaded once via factory pattern.
- `apps/api/src/jira/jira.module.ts` — registers controllers, service, `HttpModule.registerAsync`.
- `apps/api/src/jira/jira.service.ts` — orchestrates: read settings → resolve accountId → JQL search → ADF flatten → response shape.
- `apps/api/src/jira/jira.controller.ts` — admin endpoint `POST /api/v1/admin/jira/test-connection` with `JwtAuthGuard`+`AdminGuard`.
- `apps/api/src/jira/jira-employee.controller.ts` — employee endpoints under `/api/v1/employee/jira/*` with `JwtAuthGuard`+`EmployeeGuard`.
- `apps/api/src/jira/jira-http.client.ts` — `HttpService` wrapper: base URL, basic-auth header, 10s timeout, error mapping, retry on 429/503 with `Retry-After`.
- (No feature-local DTO/entity shim files — per analyze finding D1. Controllers and services import schemas/types directly from `@hrm/dto/jira` and `@hrm/types`.)
- `apps/api/src/jira/utils/adf-to-text.util.ts` — recursive ADF flattener per [research.md R6](research.md).
- `apps/api/src/jira/tests/jira.service.spec.ts` — service unit tests covering each branching path.
- `apps/api/src/jira/tests/jira.controller.spec.ts` — admin controller wiring + test-connection paths (empty body, full body, partial body 422).
- `apps/api/src/jira/tests/jira-employee.controller.spec.ts` — employee controller wiring + missing-credentials 400.
- `apps/api/src/jira/tests/adf-to-text.util.spec.ts` — node-type-by-node-type flattener tests.
- `apps/api/tests/common/utils/encryption.util.spec.ts` — encrypt/decrypt round-trip + tamper-detection + bad-key rejection.

**Shared packages**

- `packages/dto/src/jira/test-jira-connection.schema.ts` — Zod schema with all-or-none refine.
- `packages/dto/src/jira/query-jira-tasks.schema.ts` — Zod schema with enum + cursor + bounded limit.
- `packages/dto/src/jira/update-jira-task-status.schema.ts` — Zod schema, single required field.
- `packages/dto/src/jira/index.ts` — barrel export.
- `packages/types/src/jira.ts` — `JiraStatus`, `JiraPriority`, `JiraIssueType`, `JiraUser`, `JiraTransition`, `JiraTaskListItem`, `JiraTaskDetail`, `JiraConnectionTestResult`.

**Specs (already created — listed for completeness)**

- `specs/017-jira-integration/research.md`
- `specs/017-jira-integration/data-model.md`
- `specs/017-jira-integration/quickstart.md`
- `specs/017-jira-integration/contracts/jira-api.openapi.yaml`

### Files to Modify

**Backend**

- `apps/api/src/app.module.ts` — register `JiraModule` (after `SettingModule`).
- `apps/api/src/config/env.validation.ts` — add `ENCRYPTION_KEY: z.string().refine(decodesTo32Bytes, …)`.
- `apps/api/src/setting/setting.service.ts`
  - `bulkUpdate()`: extend `UPDATABLE_KEYS` with the four Jira keys; for `jira_api_token`, treat incoming `"********"` as no-op, `null` as clear, any other string as `encrypt(value)` then store.
  - `getAll()`: when emitting `jira_api_token`, return `"********"` if a value exists, `null` otherwise. Never leak ciphertext.
  - Add `getJiraConfig(): Promise<JiraConfig | null>` — reads all four keys, decrypts the token, returns `null` if any required field is missing.
- `apps/api/src/setting/tests/setting.service.spec.ts` — add cases:
  - PATCH with `jira_api_token: "********"` → no upsert for that key; existing ciphertext preserved.
  - PATCH with `jira_api_token: null` → clears the value.
  - PATCH with new token string → encrypted before store; decryption round-trips.
  - GET returns mask when set, null when unset.
  - `getJiraConfig()` returns null when any key is missing; returns decrypted config when all four set.
- `apps/api/src/setting/tests/setting-public.controller.spec.ts` — add assertion that the public response shape never contains keys starting with `jira_`.
- `apps/api/package.json` — add `@nestjs/axios` and `axios` to dependencies.

**Shared packages**

- `packages/dto/src/setting/update-settings.schema.ts` — extend the schema with four optional Jira fields. For `jira_api_token`: accept `string` (max 500), with no special schema-level treatment for the mask (the service interprets it; the schema just validates the shape). Document the mask semantics in a comment block above the field.
- `packages/dto/src/index.ts` — re-export the new `jira/*` schemas.
- `packages/types/src/index.ts` — re-export the new `jira.ts` types.

### Files to Delete

(none)

---

## Active Technologies (delta added by this feature)

The spec already lists these under its `## Active Technologies` block:

- `@nestjs/axios` (NEW dependency)
- `axios` (NEW dependency, transitive of `@nestjs/axios`)
- AES-256-GCM via Node `crypto` (already shipped with Node 20 LTS — no new dep)

These are reflected in the spec, not in `CLAUDE.md`, per Constitution Principle I.

---

## Implementation Phases (post-plan)

1. `/speckit-tasks` — generates `tasks.md` with concrete TODOs ordered by dependency (utility first, then service, then controllers, then wiring).
2. `/speckit-analyze` — must return zero CRITICAL findings before implementation begins.
3. `/speckit-implement` — executes tasks. The sequence will be:
   - 3a. Add the deviation as Q6/A6 in spec's Clarifications (cursor pagination + `/search/jql` URL change).
   - 3b. Add `ENCRYPTION_KEY` to env schema; create `encryption.util.ts` + tests.
   - 3c. Create the four Zod schemas in `@hrm/dto`; build the package.
   - 3d. Extend M14 (`SettingService` + `update-settings.schema.ts`) + tests.
   - 3e. Create the JiraModule (HTTP client, service, controllers, ADF util) + tests.
   - 3f. Register the module in `AppModule`.
   - 3g. Run `pnpm --filter api test` and walk through `quickstart.md` end-to-end.

---

## Post-Design Constitution Re-Check

(Performed after writing all Phase-0 and Phase-1 artifacts.)

| Principle | Re-check | Notes |
|---|---|---|
| **I. CLAUDE.md Integrity** | ✅ Still compliant | Plan, research, data-model, contracts, quickstart all live under `specs/017-jira-integration/`. None of them updated `CLAUDE.md`. The Phase-1 `update-agent-context.sh` step was deliberately skipped as documented above. |
| **II. Spec-Driven Development** | ✅ Compliant with caveat | The cursor-pagination deviation is documented in [research.md R4](research.md) as a planned follow-up clarification. It MUST be added to spec's Clarifications section as Q6/A6 before implementation begins (this is the first step of `/speckit-implement` per the phases list above). Failure to do so would be a Principle II violation. |
| **III. Module Scope Discipline** | ✅ Compliant | M14 edits enumerated in "Files to Modify" are surgical: encryption-aware mask/passthrough on the Jira keys, plus a new `getJiraConfig()` accessor. No unrelated M14 refactors. No other modules touched. |
| **IV. Architectural Conventions** | ✅ Compliant | Controller→DTO→Service→Prisma preserved (the Prisma layer is reached transitively via `SettingService`). Zod via `@hrm/dto`. Guards used correctly. New HTTP client wrapped behind a service-layer abstraction so business logic doesn't leak axios. UUID PKs N/A. No `tenant_id` introduced. |
| **V. Service-Layer Test Coverage** | ✅ Compliant | Each branching method in `JiraService` and the `SettingService` extension is covered by a dedicated unit-test scenario in the file inventory. The deferral of e2e to M32 is recorded both here and (will be) in `tasks.md` so reviewers can see it. |

**Re-check result:** PASS. Ready for `/speckit-tasks`.

---

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| (none) | — | — |

No constitutional deviations. The cursor-pagination change is a spec-level deviation (handled via `/speckit-clarify` follow-up Q6/A6), not a constitutional one.
