# Implementation Plan: M027 — Settings & Analytics Pages

**Branch**: `027-settings-analytics-pages` | **Date**: 2026-05-11 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/027-settings-analytics-pages/spec.md`

---

## Summary

Frontend-only module that delivers two HR Dashboard surfaces against the existing M14 and M15 admin APIs:

1. **Analytics dashboard** (`/`) — extends the existing M19 overview page with the four StatCards already in `StatGrid`, plus the `UpcomingBirthdaysCard` and `HeroBand`. AttendanceChart and RequestChart from the original spec are **deferred** to a follow-up module per the ratified clarification of 2026-05-11 — the required M15 endpoints do not exist and `Layer: frontend` forbids adding them here.
2. **Settings page** (`/settings`) — new route. `SettingsForm` drives company name + regional settings (timezone, first day of week, date format). `LogoUpload` handles light/dark variants with client-side size + MIME validation (no upload round-trip for invalid files). `ColorPicker` provides 8 preset swatches + a 6-char hex input.

Branding propagation: the dashboard shell consumes `GET /settings/public` (no permission required) so admins without `SETTINGS_VIEW` still see the active branding. M027 wires `usePublicSettings()` into the shell; all settings mutations invalidate **both** `['settings']` (the admin form payload) and `['public-settings']` (the shell branding) so changes propagate reactively without a router refresh.

Permissions: settings page is gated by `SETTINGS_VIEW` (read) and `SETTINGS_UPDATE` (save/upload/delete). Analytics is open to any authenticated admin.

---

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS.
**Primary Dependencies**: Next.js 15 (App Router, RSC by default), TanStack Query v5, React Hook Form 7, Zod 3, next-intl, shadcn/ui, Tailwind CSS 3, lucide-react.
**Storage**: N/A — frontend-only module. Consumes existing M14 + M15 endpoints.
**Testing**: Vitest + React Testing Library (deferred to M32 per project-wide convention; this plan documents the deferral and adds at least one pure-function unit test in-line where applicable — see Phase 1).
**Target Platform**: Modern evergreen browsers; mobile responsive ≥375 px (HR dashboard is desktop-first).
**Project Type**: Web application (frontend within the existing monorepo `apps/web`).
**Performance Goals**: No new latency targets — consumes one cached query per page (5-minute refetch on analytics; on-demand for settings).
**Constraints**:
- No backend work (Constitution Principle III enforces module scope).
- No edits to `CLAUDE.md` or running of `update-agent-context.sh` (Constitution Principle I).
- Both `messages/en.json` and `messages/ar.json` MUST receive the same key set (Constitution Principle VI).
- Logical CSS only — no `ml-`/`mr-`/`pl-`/`pr-` (Constitution Principle VI).
**Scale/Scope**: ~10 new components + 2 new pages + 2 new hooks + 1 new API client file + ~50 new i18n keys per locale.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Evidence |
|---|---|---|
| I. CLAUDE.md Integrity | PASS | This plan does NOT run `update-agent-context.sh`. Phase 1 step 3 is intentionally skipped (see Phase 1 below) per the deferred TODO in the constitution. |
| II. Spec-Driven Development | PASS | spec.md ratified through `/speckit-clarify`; plan, tasks, analyze, implement flow will follow. The chart deferral is recorded as a Q/A in spec.md's Clarifications. |
| III. Module Scope Discipline | PASS | No Prisma migrations, no backend code, no cross-module Prisma edits. Cross-module edits limited to: (a) `lib/permissions.ts` adding `SETTINGS_VIEW`/`SETTINGS_UPDATE` constants; (b) `components/dashboard/layout/DashboardShellClient` to subscribe to `useSettings()` for branding propagation. Both are direct consequences of M027's contract. |
| IV. Architectural Conventions | PASS | Controller→DTO→Service is N/A (frontend only). Frontend conventions per CLAUDE.md: TanStack Query + React Hook Form + Zod + `@hrm/types` for shapes + logical CSS + locale-aware navigation. |
| V. Service-Layer Test Coverage | PASS w/ deferral | No new services. Frontend Vitest tests for the components are deferred to M32 (per M020–M026 precedent). Pure helpers added by this module (e.g. logo MIME check, hex-color regex) get one inline Vitest test each. |
| VI. Bilingual Platform (en + ar) | PASS | All UI text via `useTranslations()`. `messages/{en,ar}.json` updated with identical key sets in same PR. Stat values and any date strings use existing `lib/format.ts` and `lib/date.ts` helpers (already locale-aware via `Intl.NumberFormat` / `Intl.DateTimeFormat`). No hardcoded English. |

**Gate result**: PASS. No Complexity Tracking entries required.

---

## Project Structure

### Documentation (this feature)

```text
specs/027-settings-analytics-pages/
├── plan.md              # this file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output (frontend types + form schemas)
├── quickstart.md        # Phase 1 output (smoke-test instructions)
├── contracts/
│   ├── settings.api.md  # consumed endpoints from M14
│   └── analytics.api.md # consumed endpoint from M15
└── tasks.md             # Phase 2 output (generated by /speckit-tasks — NOT here)
```

### Source Code (repository root)

```text
apps/web/
├── app/[locale]/(dashboard)/
│   ├── page.tsx                                       # EXISTING (M19) — extended in-place if needed; mostly unchanged
│   └── settings/
│       ├── page.tsx                                   # NEW — RSC: fetch settings server-side, render <SettingsPageClient>
│       └── SettingsPageClient.tsx                     # NEW — 'use client'; assembles SettingsForm + LogoUpload + ColorPicker
├── components/dashboard/
│   ├── overview/                                      # EXISTING (M19) — reused as-is
│   │   ├── HeroBand.tsx
│   │   ├── StatGrid.tsx                               # already covers M027's StatCards requirement
│   │   └── UpcomingBirthdaysCard.tsx                  # already covers M027's BirthdayList requirement
│   ├── layout/
│   │   └── DashboardShellClient.tsx                   # EDIT — subscribe to useSettings() and propagate logo + primary color
│   └── settings/                                      # NEW
│       ├── SettingsForm.tsx
│       ├── CompanyInfoSection.tsx
│       ├── BrandingSection.tsx                        # composes LogoUpload + ColorPicker
│       ├── RegionalSection.tsx
│       ├── LogoUpload.tsx
│       ├── LogoUploadVariantCard.tsx                  # one card per variant (light/dark)
│       └── ColorPicker.tsx
├── lib/
│   ├── api/dashboard/
│   │   ├── analytics.ts                               # EXISTING (M19) — extended with useAnalyticsOverview hook (in hooks file)
│   │   └── settings.ts                                # NEW — get, update, uploadLogo, deleteLogo
│   ├── hooks/dashboard/
│   │   ├── useAnalytics.ts                            # NEW — useAnalyticsOverview() with 5-min refetch
│   │   └── useSettings.ts                             # NEW — useSettings, useUpdateSettings, useUploadLogo, useDeleteLogo
│   ├── permissions.ts                                 # EDIT — add SETTINGS_VIEW, SETTINGS_UPDATE
│   └── validators/
│       └── logo-file.ts                               # NEW — pure helper (size + MIME check) with inline Vitest test
└── messages/
    ├── en.json                                        # EDIT — add analytics.* and settings.* keys
    └── ar.json                                        # EDIT — same key set, Arabic translations
```

**Structure Decision**: Layered structure under existing `apps/web/`. No new top-level directories. Re-uses M19's overview page + components verbatim; adds the settings module as a sibling under `components/dashboard/`. The two deferred charts (AttendanceChart, RequestChart) are NOT created — when the follow-up module ships, `components/dashboard/analytics/` will be the natural home.

---

## Phase 0: Outline & Research

See [research.md](./research.md) for the full write-up. Summary:

1. **Decision — Chart deferral.** Confirmed via spec Clarifications 2026-05-11.
2. **Decision — Reuse M19 components.** `StatGrid` and `UpcomingBirthdaysCard` cover the spec's StatCards / BirthdayList one-for-one. No re-implementation.
3. **Decision — Branding propagation pattern.** `DashboardShellClient` subscribes to `useSettings()`; on data change a single `useEffect` sets `--primary` on `document.documentElement.style`. Tailwind tokens that reference `var(--primary)` pick it up on the next paint.
4. **Decision — Timezone select data source.** Use `Intl.supportedValuesOf('timeZone')` (Node 18+, all evergreen browsers) instead of bundling an IANA list. Filter via shadcn `Command` for searchability.
5. **Decision — Form dirty-state warning.** Use Next.js `beforeunload` only for in-page navigation; the existing `usePathname()` change cannot be intercepted across App Router boundaries without a route handler. Acceptable scope: `beforeunload` covers tab close / hard refresh / link clicks.
6. **Decision — Logo upload mutation.** Single mutation per variant. On success, invalidate `['settings']`; the shell re-renders branding. No optimistic update (preview shows the file before the mutation fires).
7. **Decision — Color picker contract.** Accepts hex with or without `#`; normalizes to `#XXXXXX` on submit. Stored as 7-char uppercase string.
8. **Decision — i18n for `Intl.NumberFormat` / `Intl.DateTimeFormat`.** Already locale-aware via the existing `lib/date.ts` and `lib/format.ts` helpers. The plan uses those helpers verbatim — does not introduce new wrappers.

---

## Phase 1: Design & Contracts

**Prerequisites**: research.md complete.

### Step 1 — Data Model

See [data-model.md](./data-model.md). Covers:
- Existing `SettingsResource` (M14) and `AdminOverviewData` (M15) types — re-imported from `@hrm/types`.
- New local form types: `SettingsFormValues` (Zod schema), `LogoUploadFormValues`.
- Form-level Zod schemas for client-side validation, including the logo size + MIME refinement.

### Step 2 — Contracts (consumed)

See [contracts/settings.api.md](./contracts/settings.api.md) and [contracts/analytics.api.md](./contracts/analytics.api.md).

M027 produces no new API endpoints. Both contract files document the **consumed** shapes — request/response samples, headers (`Accept-Language`), and error envelopes — so the implementer can wire the API client without re-reading M14 / M15 specs.

### Step 3 — Agent context update

**SKIPPED.** Running `.specify/scripts/bash/update-agent-context.sh claude` would write to `CLAUDE.md`, which Constitution Principle I forbids during feature work. The deferred TODO in `.specify/memory/constitution.md` records the workflow's known incompatibility. This plan is the runtime guidance for the implementer.

### Step 4 — Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch` | `apps/web/lib/api/client.ts` | Wrapped fetch with auth, `Accept-Language`, error normalization | All API calls in `settings.ts` |
| `serverApiFetch` | `apps/web/lib/api/server-fetch.ts` | RSC-side fetch with locale param | `settings/page.tsx` initial load |
| `fetchAdminOverview` | `apps/web/lib/api/dashboard/analytics.ts` | M15 overview fetcher | `useAnalyticsOverview` hook |
| `HeroBand`, `StatGrid`, `UpcomingBirthdaysCard` | `apps/web/components/dashboard/overview/` | M19 dashboard panels | Existing `app/[locale]/(dashboard)/page.tsx` — unchanged |
| `DashboardShellClient` | `apps/web/components/dashboard/layout/DashboardShellClient.tsx` | Wraps dashboard in client boundary, hydrates auth | EDIT to also hydrate branding from `useSettings()` |
| `NAV_GROUPS` | `apps/web/components/dashboard/layout/nav-links.ts` | Sidebar nav definition | Already has `/settings` entry; no edit needed |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue → sonner bridge | Save success/failure toasts |
| `useAuthStore` | `apps/web/stores/auth.ts` | Current admin profile (incl. permissions) | Permission gating in `SettingsPageClient` |
| `formatNumber`, `formatCurrency` | `apps/web/lib/format.ts` | Locale-aware Intl wrappers | StatCard values (already used by M19) |
| `formatDate`, `formatDateTime` | `apps/web/lib/date.ts` | Locale-aware Intl wrappers | Upcoming birthdays + audit timestamps |
| `cn` | `apps/web/lib/utils.ts` | clsx + tailwind-merge | All className composition |
| `Button`, `Card`, `Input`, `Label`, `Separator`, `Select`, `Command`, `Popover`, `Dialog` | `apps/web/components/ui/*` | shadcn primitives | All settings sub-components |
| `Link`, `useRouter`, `usePathname` | `apps/web/i18n/navigation.ts` | Locale-aware navigation | Settings page redirects + unsaved-changes guard |
| `SettingsResource`, `AdminOverviewData`, `LogoVariant`, `FileResource` | `packages/types/src/{setting,analytics,file}.ts` | API response shapes | All M027 code |

### Step 5 — File Inventory

#### Files to Create

| Path | Purpose |
|---|---|
| `apps/web/app/[locale]/(dashboard)/settings/page.tsx` | RSC: SSR initial settings via `serverApiFetch`; redirect-to-login on 401; permission check via `useAuthStore`-hydrated user prop. |
| `apps/web/app/[locale]/(dashboard)/settings/SettingsPageClient.tsx` | Client wrapper; composes the form sections + handles save flow. |
| `apps/web/components/dashboard/settings/SettingsForm.tsx` | RHF root form; submits all sections in a single `PUT /admin/settings`. |
| `apps/web/components/dashboard/settings/CompanyInfoSection.tsx` | Company name input. |
| `apps/web/components/dashboard/settings/BrandingSection.tsx` | Composes `LogoUpload` (light + dark) and `ColorPicker`. |
| `apps/web/components/dashboard/settings/RegionalSection.tsx` | Timezone (searchable Command), first-day-of-week select, date-format select. |
| `apps/web/components/dashboard/settings/LogoUpload.tsx` | Two side-by-side `LogoUploadVariantCard`s. |
| `apps/web/components/dashboard/settings/LogoUploadVariantCard.tsx` | Single variant card: preview + upload button + delete button + inline validation errors. |
| `apps/web/components/dashboard/settings/ColorPicker.tsx` | 8 preset swatches + hex input + live preview swatch. |
| `apps/web/lib/api/dashboard/settings.ts` | API client: get, update, uploadLogo, deleteLogo. |
| `apps/web/lib/hooks/dashboard/useSettings.ts` | TanStack Query hooks: useSettings, useUpdateSettings, useUploadLogo, useDeleteLogo. |
| `apps/web/lib/hooks/dashboard/useAnalytics.ts` | `useAnalyticsOverview()` with 5-min refetch interval. |
| `apps/web/lib/validators/logo-file.ts` | Pure helpers: `validateLogoSize(file)`, `validateLogoMime(file)`, plus an exported `MAX_LOGO_BYTES` constant. |
| `apps/web/lib/validators/__tests__/logo-file.test.ts` | Vitest unit tests for the pure helpers (only test that ships in this PR). |
| `specs/027-settings-analytics-pages/research.md` | Phase 0 output. |
| `specs/027-settings-analytics-pages/data-model.md` | Phase 1 output. |
| `specs/027-settings-analytics-pages/quickstart.md` | Phase 1 output. |
| `specs/027-settings-analytics-pages/contracts/settings.api.md` | Consumed M14 contract. |
| `specs/027-settings-analytics-pages/contracts/analytics.api.md` | Consumed M15 contract. |

#### Files to Modify

| Path | Change |
|---|---|
| `apps/web/components/dashboard/layout/DashboardShellClient.tsx` | Subscribe to `usePublicSettings()` (NOT `useSettings()` — the admin endpoint is gated by `SETTINGS_VIEW` and would 403 for restricted admins). When data changes, set `document.documentElement.style.setProperty('--primary', publicSettings.primary_color)` and pass `logo_light_url`/`logo_dark_url` to the sidebar brand mark. |
| `apps/web/lib/permissions.ts` | Add `SETTINGS_VIEW: 'settings.view'` and `SETTINGS_UPDATE: 'settings.update'` to the `PERMISSIONS` const. |
| `apps/web/messages/en.json` | Add `analytics.*` (if missing from M19) and full `settings.*` namespace. |
| `apps/web/messages/ar.json` | Same key set, Arabic translations. |
| `apps/web/lib/date.ts` | Remove the `// TODO: pass timeZone from Settings (M027) once available` comment ONLY if we wire timezone in this PR. Per clarification: M027 does not retrofit other date displays. Leave the TODO. **No edit.** |
| `docs/STATUS.md` | After implementation: add the `M27` row marking `complete`. (Bookkeeping only; not a code change.) |

#### Files to Delete

(none)

---

## Complexity Tracking

*No constitution violations to justify.* This module is well within the existing frontend layering and uses only sanctioned tools (TanStack Query, RHF + Zod, shadcn, next-intl). The single non-trivial deviation — skipping the agent-context update in Phase 1 step 3 — is mandated by Constitution Principle I, not a complexity choice.

---

## Open Risks & Follow-ups

| Risk | Mitigation |
|---|---|
| `Intl.supportedValuesOf('timeZone')` returns ~600 zones — the Command list may be slow to filter without virtualization on low-end devices. | If a performance issue surfaces in QA, switch to `react-window` or a smaller curated list. Out-of-scope for the initial implementation. |
| `beforeunload` does not fire on in-app `<Link>` clicks in the App Router. | The dirty-state warning will cover hard refresh / tab close only. A future "router-aware" navigation guard is tracked as a global TODO. |
| Linter or external edits to `spec.md` have stripped earlier Clarifications from the session. | The 6th and most material clarification (chart deferral) is recorded under the 2026-05-11 session. If the earlier 5 are needed, the user can re-run `/speckit-clarify`. |
| Existing `analytics.ts` exports `fetchAdminOverview` rather than the spec's `analyticsApi.overview`. | Implementation uses the existing function name; the spec example is illustrative only. No rename. |
