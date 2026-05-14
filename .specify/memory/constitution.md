<!--
Sync Impact Report — Constitution Amendment v1.1.0
==================================================

Version change: 1.0.0 → 1.1.0
Bump rationale: New principle (VI. Bilingual Platform) added in response to a
near-miss where the i18n requirement (en + ar) was almost missed in the API layer
even though it was documented in CLAUDE.md and frontend specs. MINOR bump because
a new principle is introduced; no existing principle is modified.

Modified principles: n/a (existing principles unchanged)

Added principles:
  VI.  Bilingual Platform (en + ar) — NON-NEGOTIABLE

Templates reviewed for consistency:
  ✅ .specify/templates/plan-template.md — generic Constitution Check gate; will
        pick up Principle VI at runtime via /speckit-plan.
  ✅ .specify/templates/spec-template.md — no constitution-specific references.
        Acceptance-criteria authors are expected to include i18n round-trip cases
        per Principle VI.
  ✅ .specify/templates/tasks-template.md — no edits required.

Runtime guidance docs reviewed:
  ✅ CLAUDE.md — already documents the i18n contract (interceptor-side translation,
        translation files at apps/api/src/i18n/{en,ar}, next-intl on the frontend).
        A prominent callout has been added to make the bilingual requirement
        impossible to miss.
  ✅ docs/architecture.md — has the "Internationalization (en + ar)" subsection.
        A top-level "Bilingual platform" callout has been added to System Overview.

Original Sync Impact Report (v1.0.0)
====================================

Version change: (unratified template) → 1.0.0
Bump rationale: Initial ratification of the HRM Platform constitution. All principles
are new; no prior ratified version existed.

Modified principles: n/a (initial version)

Added principles:
  I.   CLAUDE.md Integrity (NON-NEGOTIABLE) — triggered by user request during PR #10
       review, where an auto-generated agent-context update modified CLAUDE.md.
  II.  Spec-Driven Development
  III. Module Scope Discipline
  IV.  Architectural Conventions Are Normative
  V.   Service-Layer Test Coverage

Added sections:
  - Additional Constraints (tech stack, platform model)
  - Development Workflow (feature lifecycle, PR gates)
  - Governance

Removed sections: none

Templates reviewed for consistency:
  ✅ .specify/templates/plan-template.md — "Constitution Check" gate is generic
        ("[Gates determined based on constitution file]"); the /speckit-plan workflow
        will pick up new principles at runtime. No edit required.
  ✅ .specify/templates/spec-template.md — no constitution-specific references.
        No edit required.
  ✅ .specify/templates/tasks-template.md — task categories are generic and already
        align with Principle V (test tasks are OPTIONAL by template, MANDATORY for
        services under Principle V — surfaced by future /speckit-tasks runs). No edit
        required.
  ⚠ .claude/skills/speckit-plan/SKILL.md — Phase 1 step 3 of the plan workflow still
        calls `.specify/scripts/bash/update-agent-context.sh claude`, which appends to
        CLAUDE.md and therefore violates Principle I. Follow-up required — see
        "Deferred TODOs" below.

Runtime guidance docs reviewed:
  ✅ CLAUDE.md — is itself the runtime guidance and MUST not be amended by feature
        work per Principle I. This constitution is the governance layer that sits
        above CLAUDE.md.

Deferred TODOs:
  - TODO(SPECKIT_PLAN_HOOK): The speckit-plan skill currently invokes
    `update-agent-context.sh`, which writes to CLAUDE.md. Under Principle I, either
    (a) the step must be removed / guarded, or (b) every /speckit-plan run must
    finish with `git checkout origin/main -- CLAUDE.md` and mention it in the plan
    report. Track in a separate governance PR.
-->

# HRM Platform Constitution

This constitution governs the HRM PaaS platform monorepo. It is authoritative over all
feature work, PR reviews, and generated artifacts. Where this document conflicts with any
other guidance, the constitution prevails; the appropriate remedy is an amendment here,
not a silent override elsewhere.

## Core Principles

### I. CLAUDE.md Integrity (NON-NEGOTIABLE)

The file `CLAUDE.md` at the repository root is the **authoritative, architecture-only**
runtime guidance document. Feature work MUST NOT edit, update, append to, or delete
`CLAUDE.md`. This includes — but is not limited to — the following prohibited actions:

- Adding module-specific bullets (e.g. "## Recent Changes" entries) during a feature PR.
- Running any tool, script, or automation that mutates `CLAUDE.md` as a side effect of
  feature implementation. Examples include `update-agent-context.sh`, IDE
  "agent context" auto-updates, and skill-suggested context rewrites. If such a tool
  runs, its changes to `CLAUDE.md` MUST be reverted (`git checkout origin/main -- CLAUDE.md`)
  before the PR is submitted.
- Inlining plan-specific or spec-specific content into `CLAUDE.md`. Plans and specs live
  under `specs/NNN-feature/`.

`CLAUDE.md` may be modified **only** by a dedicated governance PR whose sole purpose is
updating architecture-wide conventions, and which is reviewed independently of feature
work. Such a PR MUST bump this constitution's version if the change also modifies a
ratified principle.

**Rationale:** `CLAUDE.md` is read by every agent session and every contributor as the
single source of truth for repo-wide conventions. Allowing feature branches to mutate it
causes (a) merge conflicts across parallel features, (b) drift between what the file
says and what the architecture actually is, and (c) review blindness — convention
changes slip in under the cover of unrelated feature diffs.

### II. Spec-Driven Development

Every feature MUST go through the Speckit workflow before implementation: `/speckit-specify`
(or hand-authored spec) → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` →
`/speckit-analyze` → `/speckit-implement`. The resulting artifacts (`spec.md`,
`plan.md`, `tasks.md`, plus any `research.md`, `data-model.md`, `contracts/`, `quickstart.md`,
`progress.md`) MUST live under `specs/NNN-feature-name/` and be committed alongside the
feature code. Code without a corresponding spec artifact set is not permitted on
`development` or the release branch.

Clarifications captured in `spec.md`'s `## Clarifications` section are ratified decisions.
Deviating from a ratified clarification during planning or implementation MUST be recorded
as an explicit follow-up clarification Q/A in the same spec, not as an unflagged deviation
buried in `plan.md`.

**Rationale:** The Speckit workflow is the project's governance and traceability layer.
Without enforced artifacts, reviewers cannot distinguish intentional trade-offs from
accidental ones, and cross-module dependencies become invisible.

### III. Module Scope Discipline

Each feature creates **only** the Prisma models, migrations, code, and docs that it owns.
Cross-module edits are permitted only when explicitly scoped in the feature's `plan.md`
under "Files to Modify" AND the edit is a direct consequence of the feature's contract
(e.g. M05 may tighten M04's `EmployeeService.create()` to reject inactive departments, but
may not refactor unrelated M04 code).

If a migration fails because a table owned by another module does not exist, the remedy is
**never** to create that table in the current feature's migration. The remedy is to
re-verify the feature's prerequisites (listed in `specs/NNN-.../spec.md`) and wait for the
owning module to ship.

**Rationale:** The PaaS deployment model means each client's database is migrated
independently. Overlapping migrations or scope creep between modules produce unrecoverable
states in production databases.

### IV. Architectural Conventions Are Normative

The conventions codified in `CLAUDE.md` are binding on all feature work and have the force
of ratified principles. Where this constitution is silent, `CLAUDE.md` governs. Key
normative rules include (non-exhaustive):

- **Backend**: Controller → DTO → Service → Prisma. No repository layer. Business logic
  lives in services. Zod schemas from `@hrm/dto` for all input validation. Guards
  (`JwtAuthGuard`, `AdminGuard`, `EmployeeGuard`, `PermissionsGuard`) for auth and RBAC.
  Global interceptors for response shape; global filter for error shape.
- **Data**: UUID primary keys. snake_case DB columns via Prisma `@map`. `created_at` /
  `updated_at` timestamps on every table. Soft-delete via nullable `deleted_at` where
  required. No `tenant_id` anywhere — this is a single-tenant-per-deployment platform.
- **Auth**: JWT in httpOnly cookies (web) AND `Authorization: Bearer` (mobile). Admin and
  Employee are separate tables with separate login endpoints.
- **Frontend**: Next.js 15 App Router + shadcn/ui + Tailwind. Logical CSS properties only
  (`ms-` / `me-` / `ps-` / `pe-` — never `ml-` / `mr-` / `pl-` / `pr-`). TanStack Query v5
  for server state. `@hrm/types` for shared API shapes between `apps/api` and `apps/web`.
- **Monorepo**: Turborepo + pnpm workspaces. Shared packages publish via `dist/` from
  `main`/`types` fields in `package.json`; Jest's `moduleNameMapper` points tests at
  source files directly.

Deviations require either (a) a constitution amendment at MINOR or higher bump, or
(b) an explicit, justified entry in the feature's `plan.md` "Complexity Tracking" table,
which a reviewer MUST explicitly approve.

**Rationale:** Uniform conventions are what keep the codebase navigable across 33
specified modules and multiple parallel feature branches. Ad-hoc deviations compound
into maintenance drag faster than they save time during implementation.

### V. Service-Layer Test Coverage

Every Nest service method with branching logic MUST ship with at least one Jest unit test
using a mocked `PrismaService`. "Branching logic" includes (but is not limited to)
validation failures, 404 / 409 / 422 exceptions, access-control checks, pagination math,
and computed fields.

Controller-layer tests and HTTP e2e tests are **not** required at the feature-module
level; they are the responsibility of the dedicated testing-infrastructure module (M32).
However:

- If a feature's spec explicitly names an e2e acceptance criterion, the tasks MUST either
  (a) include a service-level unit test that covers the same logic path, or (b) record
  the deferral in the spec's Clarifications section so reviewers can see it.
- Bug fixes SHOULD add a regression test even if the originally shipped module did not
  include one.

**Rationale:** This is the smallest testing budget that still catches the majority of
behavioral regressions. Controller-level testing duplicates validation-pipe coverage;
e2e testing is gated on test-infrastructure that doesn't yet exist. Service-level tests
are where the return on investment is highest.

### VI. Bilingual Platform — en + ar (NON-NEGOTIABLE)

The HRM platform ships **bilingual from day one**. Every user-facing string — admin
dashboard, employee portal, API success and error messages, validation errors, email
templates, push notifications — MUST resolve to both English (`en`) and Arabic (`ar`)
in their own translation file. There is no English-only fallback path; an Arabic user
must never see English text in the running application.

**API side** (binding rules):

- Translation files live at `apps/api/src/i18n/{en,ar}/<namespace>.json`. Both languages
  MUST be present and have identical key sets. CI fails the build if a key exists in one
  language but not the other.
- Controllers and services emit `messageKey` (a translation key) and optional
  `messageArgs` (interpolation values) — **never** literal English text. The global
  `ResponseInterceptor` and `HttpExceptionFilter` resolve the key against the active
  `I18nContext` (driven by `?lang=` → `x-lang:` → `Accept-Language:` → fallback `en`).
- `ZodValidationPipe` translates issue codes via `validation.json`. Schemas may opt into
  an explicit key with `{ message: 'i18n:<key>' }`.
- Adding a new feature module REQUIRES creating both `apps/api/src/i18n/en/<module>.json`
  AND `apps/api/src/i18n/ar/<module>.json` in the same PR. A spec review MUST flag
  missing Arabic translations as a CRITICAL finding.

**Frontend side** (binding rules):

- `next-intl` is the only translation source. Strings live in `apps/web/messages/en.json`
  and `apps/web/messages/ar.json`. Both files MUST have identical key sets; CI enforces
  parity.
- The base API client (`lib/api/client.ts`) MUST send `Accept-Language` matching the
  active locale on every request, so server-side translated messages flow back in the
  user's language.
- All Tailwind classes MUST use logical CSS properties (`ms-` / `me-` / `ps-` / `pe-`).
  Physical properties (`ml-` / `mr-` / `pl-` / `pr-`) are forbidden because they break
  RTL — an ESLint rule (or grep check) MUST run in CI.
- Root layout MUST set `<html dir>` and `<html lang>` from the active locale. The Arabic
  locale (`ar`) sets `dir="rtl"`; English (`en`) sets `dir="ltr"`.
- Fonts: Latin uses Inter; Arabic uses Noto Sans Arabic (or equivalent). Both MUST be
  loaded with `display: 'swap'`.

**Spec / acceptance rules** (binding):

- Every spec at `specs/NNN-feature/spec.md` whose acceptance criteria reference
  user-facing text — toasts, banners, validation errors, page copy — MUST include at
  least one criterion verifying both `en` and `ar` flows. The minimum form is: "Sample
  endpoint returns the localized `message` for `Accept-Language: ar` AND for
  `Accept-Language: en`."
- `/speckit-analyze` treats a missing i18n acceptance criterion (when the spec produces
  user-facing text) as a HIGH finding; treats a hardcoded English string in
  controller/service/component code as a CRITICAL finding.

**Rationale:** Arabic is the primary language for a meaningful share of deployments. A
near-miss during the M01–M17 implementation phase let the API ship with hardcoded English
messages despite CLAUDE.md and frontend specs documenting the requirement. The remedy
is to elevate "bilingual" from a convention to a ratified non-negotiable principle so
`/speckit-analyze` and PR review consistently catch it.

## Additional Constraints

**Technology stack (binding):** TypeScript 5 strict on Node.js 20 LTS. NestJS 10.
Prisma 5 + PostgreSQL 15. Next.js 15 App Router. Jest 29 + ts-jest. pnpm + Turborepo.

**Platform model:** One deployment per client (separate DB, separate container, separate
server). NO multi-tenancy. NO feature flags. NO plan tiers. Client identity (name, logo,
colors) is managed by the Settings module per deployment.

**Git workflow:** Branches target `development` (or the replacement base branch
when defined). Feature branches are named `feature/NNN-feature-name` or
`NNN-feature-name`. Engineers perform all git operations — automation MUST NOT run
`git add`, `git commit`, `git push`, `git reset --hard`, or `git checkout` against
tracked files except where explicitly instructed by a human in the same session.

## Development Workflow

1. Identify the target module (spec at `specs/NNN-feature-name/spec.md`).
2. Verify prerequisites listed under `Depends on:` are marked `complete` in
   `docs/STATUS.md`.
3. Run the Speckit workflow (`/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`,
   `/speckit-analyze`, `/speckit-implement`) in order. Skipping steps is permitted only
   for exploratory spikes and MUST be called out in the PR description.
4. `/speckit-analyze` MUST return **zero CRITICAL findings** before `/speckit-implement`
   begins. HIGH findings SHOULD be resolved or explicitly deferred with a recorded
   rationale.
5. Before opening a PR: (a) diff `CLAUDE.md` against `origin/main` and revert any
   unintended changes (Principle I); (b) build any shared package whose `.d.ts` was
   affected (`pnpm --filter @hrm/types build`, `pnpm --filter @hrm/dto build`);
   (c) run `pnpm --filter api test` for any API-side change.
6. PR description MUST list the deviations from Clarifications (if any), the migration
   file(s) added (if any), and any cross-module edits permitted under Principle III.
7. Reviewers check: Principle I compliance (CLAUDE.md unchanged), Principle III
   (scope), Principle V (test coverage), and any Complexity Tracking justifications.

## Governance

This constitution supersedes all other guidance. When any template, skill, script, or
prior convention conflicts with a ratified principle, the principle prevails and the
conflicting artifact MUST be amended or removed.

**Amendment procedure:**

1. Propose the change in a dedicated PR whose scope is *only* the constitution (and
   directly-propagated template updates). It MUST NOT be bundled with feature work.
2. Include a Sync Impact Report at the top of `.specify/memory/constitution.md` listing
   the version bump, modified principles, added/removed sections, and template
   propagation status.
3. Bump the version according to semver:
   - **MAJOR**: a principle is removed, inverted, or redefined in a backward-incompatible
     way; or governance rules change.
   - **MINOR**: a new principle or a materially expanded section is added.
   - **PATCH**: wording, typo, or clarifying refinement that does not change normative
     meaning.
4. Update the `Last Amended` date to the merge date (ISO format `YYYY-MM-DD`).
5. The PR requires an explicit approval from a human maintainer. Automation cannot
   self-approve a constitution change.

**Compliance review:**

- Every feature PR review MUST check the constitution for applicable principles and
  confirm compliance (a one-line "constitution: compliant" comment is sufficient when
  no violations are present).
- `/speckit-analyze` treats constitution conflicts as automatic CRITICAL findings.

**Runtime guidance:**

- `CLAUDE.md` remains the runtime development guidance (conventions, layout, Do/Don't).
- This constitution is the governance layer that sits above `CLAUDE.md`.
- When the two disagree, the constitution wins; the remedy is to amend `CLAUDE.md` in
  a separate governance PR that bumps this constitution's version if a principle is
  affected.

**Version**: 1.1.0 | **Ratified**: 2026-04-19 | **Last Amended**: 2026-04-28
