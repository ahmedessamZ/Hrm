# Phase 0 — Research: M027 Settings & Analytics Pages

## 1. Chart deferral

- **Decision**: Drop AttendanceChart and RequestChart from M027 scope. Defer to a follow-up module that adds both the M15 endpoints and the chart components together.
- **Rationale**: `AdminOverviewData` (the single payload from `GET /admin/analytics/overview`) is a snapshot — no daily series, no request breakdown. M027 is `Layer: frontend` and the spec's Out-of-scope section forbids backend work. Building the charts here is impossible without violating either the spec's scope rule or the constitution's Module Scope Discipline (Principle III).
- **Alternatives considered**:
  - *Extend M15 in this PR* — permitted by Principle III as a cross-module edit, but the spec explicitly puts backend work out of scope. Honoring the spec wins.
  - *Build degenerate charts* (flat line at the single overview value) — rejected; misleading UI is worse than no UI.

## 2. Component reuse from M19

- **Decision**: Reuse `HeroBand`, `StatGrid`, `UpcomingBirthdaysCard` from `apps/web/components/dashboard/overview/` exactly as M19 ships them. The spec's `StatCards` and `BirthdayList` are functionally satisfied by these existing components.
- **Rationale**: The four stat cards the spec names (headcount / active today / pending requests / open positions) are already in `StatGrid`. The 7-day upcoming birthday card already exists. Re-implementing under new names (`StatCards.tsx`, `BirthdayList.tsx`) would violate the "rule of three" (don't extract twice; reuse the existing one).
- **Alternatives considered**:
  - *Build the spec's named components and deprecate M19's* — rejected; busywork that risks regressing M19's home page.
  - *Move existing files to the spec's path* — rejected; CLAUDE.md prefers in-place editing, and this would balloon the diff.

## 3. Branding propagation

- **Decision**: `DashboardShellClient` subscribes to `usePublicSettings()` (NOT `useSettings()`). On data change, a single `useEffect` (a) sets `document.documentElement.style.setProperty('--primary', publicSettings.primary_color)` and (b) drives the sidebar logo via a `<SidebarMark>` re-render. No router refresh. All settings mutations invalidate both `['settings']` and `['public-settings']` so admin form state and shell branding stay in sync.
- **Rationale**: The `/admin/settings` endpoint requires `SETTINGS_VIEW`. Admins without that permission would 403 on every dashboard render if the shell subscribed to `useSettings()`. The public endpoint exists in M14 for exactly this need (and for the unauthenticated login page).
- **Alternatives considered**:
  - *`router.refresh()` after save* — rejected; round-trip to the server, slower feedback, and the layout would still need to re-read settings server-side.
  - *Server-side branding only (read in root layout)* — rejected; admin would need to reload after every branding save.
  - *Subscribe to `useSettings()` in the shell* — rejected; 403 for admins without `SETTINGS_VIEW`. Caught by `/speckit-analyze` finding F4.

## 4. Timezone selection

- **Decision**: Use `Intl.supportedValuesOf('timeZone')` and render via shadcn `Command` (search-as-you-type). No bundled IANA list.
- **Rationale**: Supported in all evergreen browsers and Node 18+. Avoids shipping a ~70 KB JSON list. The `Command` component handles fuzzy filtering out of the box.
- **Alternatives considered**:
  - *Bundle `iana-tz-data` JSON* — rejected; redundant with native API.
  - *Curated short list (10–20 common zones)* — rejected; loses flexibility for global deployments.

## 5. Dirty-state warning

- **Decision**: Browser `beforeunload` handler attached only when `formState.isDirty === true`. Covers tab close, hard refresh, and external links. Does NOT intercept App Router internal navigation (a known platform limitation).
- **Rationale**: A perfect "router-aware" guard requires a project-wide solution (intercepting `Link` clicks or `router.push`). Out of scope for M027. The beforeunload guard catches the most damaging cases.
- **Alternatives considered**:
  - *Custom `<Link>` wrapper that prompts on dirty forms* — rejected; cross-cutting concern, belongs to a global UI module.
  - *Disable navigation entirely when dirty* — rejected; user-hostile.

## 6. Logo upload mutation strategy

- **Decision**: One mutation per variant (`useUploadLogo({ variant, file })`). On success, invalidate `['settings']`. No optimistic update. Preview shows the local `URL.createObjectURL(file)` immediately for UX feedback; the actual settings query re-fetches the server-side URL after success.
- **Rationale**: Logo upload is rare and the round-trip is fast. Optimistic UI adds complexity (rollback on failure, stale preview) without meaningful benefit.
- **Alternatives considered**:
  - *Optimistic update with rollback* — rejected; not worth the code.
  - *Two simultaneous mutations (light + dark) in one form submit* — rejected; the API is per-variant POST, and admins typically change one at a time.

## 7. Color picker normalization

- **Decision**: Hex input accepts `XXXXXX` or `#XXXXXX`, case-insensitive. Stored as uppercase 7-char string (`#3B82F6`). Zod refinement: `/^#[0-9A-F]{6}$/i` post-normalization.
- **Rationale**: Matches the existing `SettingsResource.primary_color` format. Tolerant input reduces friction.
- **Alternatives considered**:
  - *Strict — require leading `#`* — rejected; common UX expects either form.
  - *RGB/HSL inputs in addition* — rejected; out of scope, swatches + hex cover 99% of admin use.

## 8. i18n number/date formatting

- **Decision**: Reuse the existing `apps/web/lib/format.ts` (`formatNumber`, `formatCurrency`) and `apps/web/lib/date.ts` (`formatDate`, `formatDateTime`) helpers. They already wrap `Intl.NumberFormat(locale)` / `Intl.DateTimeFormat(locale)`, which produce Arabic-Indic numerals (`٠–٩`) and Arabic month names automatically when `locale === 'ar'`.
- **Rationale**: M19 already uses these helpers, so reusing them keeps the StatGrid + BirthdayList AR/EN behavior consistent. Constitution Principle VI is satisfied by the existing infrastructure.
- **Alternatives considered**:
  - *Direct `Intl.*` calls inline* — rejected; rule-of-three already crossed.
  - *Custom Arabic numeral converter* — rejected; native API handles it.

## 9. Tests for this PR

- **Decision**: Ship one Vitest unit test for `lib/validators/logo-file.ts` (pure functions: `validateLogoSize`, `validateLogoMime`). All other component tests are deferred to M32, consistent with M020–M026 precedent recorded in `docs/STATUS.md`.
- **Rationale**: The validator is a pure function with concrete inputs/outputs and zero dependencies. Constitution Principle V's "smallest budget that still catches regressions" applies — there is no excuse to defer a pure-function test.

## 10. Skipped agent-context update

- **Decision**: Phase 1 step 3 (`update-agent-context.sh claude`) is **not run**.
- **Rationale**: That script appends to `CLAUDE.md`, which Constitution Principle I forbids in feature work. The deferred TODO `SPECKIT_PLAN_HOOK` in `.specify/memory/constitution.md` records this incompatibility. This plan serves as the runtime guidance for the implementer.
