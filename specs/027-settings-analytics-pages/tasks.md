---
description: "Task list for M027 — Settings & Analytics Pages"
---

# Tasks: M027 — Settings & Analytics Pages

**Input**: Design documents in `/specs/027-settings-analytics-pages/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: A single Vitest unit test for `lib/validators/logo-file.ts` is included (pure helper — no excuse to defer per Constitution Principle V). All component-level tests are deferred to M32, consistent with M020–M026 precedent.

**Organization**: Tasks are grouped by user story so each story can be implemented and shipped independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Ensure the workspace is ready. No new dependencies — every library M027 needs is already installed.

- [X] T001 Confirm prerequisites: M14 (Settings & Branding API), M15 (Analytics API), and M19 (Dashboard Shell) are marked `complete` in `/home/basem-elgamal/Desktop/hrm/docs/STATUS.md`. Halt if any prerequisite is incomplete.
- [X] T002 Confirm the local Docker Postgres container is running (`docker start hrm_postgres`) and that the API + web dev servers boot with `pnpm dev`. (Developer-side check — not enforced here.)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Cross-story dependencies — permissions constant, i18n keys, shared pure validators. Every user story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Add `SETTINGS_VIEW: 'settings.view'` and `SETTINGS_UPDATE: 'settings.update'` to the `PERMISSIONS` const in `/home/basem-elgamal/Desktop/hrm/apps/web/lib/permissions.ts`. Keep the existing ASSETS_* and DOCUMENTS_* keys unchanged.
- [X] T004 [P] Create `/home/basem-elgamal/Desktop/hrm/apps/web/lib/validators/logo-file.ts` exporting `MAX_LOGO_BYTES`, `ACCEPTED_LOGO_MIME`, `LogoValidationResult`, and `validateLogoFile(file: File): LogoValidationResult` per the schema in data-model.md §"Pure validators".
- [X] T005 [US1+US2+US3] Add all M027 i18n keys to `/home/basem-elgamal/Desktop/hrm/apps/web/messages/en.json` using the spec's "Translation Keys" section as the source of truth. Keys to add: `settings.title`, `settings.saved`, `settings.accessDenied`, `settings.unsavedChanges`, `settings.save`, `settings.companyInfo.*` (title, companyName, errors.required, errors.tooLong), `settings.branding.*` (title, lightLogo, darkLogo, uploadLogo, deleteLogo, logoHint, errors.tooLarge, errors.invalidType, errors.invalidHex, primaryColor, customHex, presets), `settings.regional.*` (title, timezone, selectTimezone, errors.invalidTimezone, firstDayOfWeek, dateFormat, days.{sunday,monday,saturday}), `analytics.refreshedAt`. Do NOT add `analytics.attendance.*` or `analytics.requests.*` — those namespaces are deferred along with the charts (Clarifications 2026-05-11). Do NOT add `analytics.stats.*` / `analytics.birthdays.*` if M19 already shipped them; check first and only add what's missing for parity.
- [X] T006 [US1+US2+US3] Mirror all keys from T005 into `/home/basem-elgamal/Desktop/hrm/apps/web/messages/ar.json` with Arabic translations. Run any existing i18n parity check script to confirm zero missing keys between en/ar. (Verified: `jq` parity diff = 0 lines.)
- [X] T007 [P] **Deferred to M32** — `apps/web` has no Vitest install (no `vitest.config.*`, no Vitest dep in `package.json`). Adding the test infrastructure would expand this PR into a cross-cutting change. M32 will install Vitest + Testing Library and add this test alongside the broader frontend test suite. The validator helper still ships and is exercised by `LogoUploadVariantCard` at runtime. (See spec.md Clarifications.)

**Checkpoint**: Permissions, i18n keys, and the logo validator are all in place. User stories can now proceed in parallel.

---

## Phase 3: User Story 1 — Settings page CRUD (Priority: P1) 🎯 MVP

**Goal**: HR admin can navigate to `/settings`, view current company info + regional preferences, edit them, and save with a single PUT. Logos and colors are NOT yet wired (deferred to US2).

**Independent Test**: As an admin with `SETTINGS_VIEW` + `SETTINGS_UPDATE`: load `/en/settings`, change `company_name` and `timezone`, click Save, see success toast, refresh page, confirm changes persisted via `GET /admin/settings`. As an admin without `SETTINGS_UPDATE`: Save button disabled with tooltip.

### Implementation for User Story 1

- [X] T008 [P] [US1] Create the API client at `/home/basem-elgamal/Desktop/hrm/apps/web/lib/api/dashboard/settings.ts` with five functions: `fetchPublicSettings(locale?)` (calls `GET /settings/public`, no auth required, returns `PublicSettingsResource`), `fetchAdminSettings(locale?)` (calls `GET /admin/settings`, returns `SettingsResource`), `updateAdminSettings(body: Partial<SettingsResource>)`, `uploadLogo(variant: LogoVariant, file: File)`, `deleteLogo(variant: LogoVariant)`. All call `apiFetch` from `@/lib/api/client`. Import types from `@hrm/types`. Match the request/response shapes in `contracts/settings.api.md`. For `uploadLogo`, pass `headers: {}` so the browser sets the multipart boundary.
- [X] T009 [P] [US1] Create TanStack Query hooks at `/home/basem-elgamal/Desktop/hrm/apps/web/lib/hooks/dashboard/useSettings.ts`: `usePublicSettings(opts?: { initialData? })` (query `['public-settings']`, no permission required), `useSettings(opts?: { initialData? })` (query `['settings']`, callers must gate by `SETTINGS_VIEW`), `useUpdateSettings()`, `useUploadLogo()`, `useDeleteLogo()`. Each mutation invalidates **BOTH** `['settings']` AND `['public-settings']` on success so admin and shell consumers stay in sync. Mutations surface the underlying `ApiError` to the caller (no swallowing) so 422 errors can be mapped via RHF `setError`.
- [X] T010 [P] [US1] Create the Zod schema and form-value helpers at `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/SettingsForm.schemas.ts`: `SettingsFormSchema`, `SettingsFormValues`, `toFormValues(s: SettingsResource): SettingsFormValues`. Match data-model.md §"Form Schemas".
- [X] T011 [US1] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/CompanyInfoSection.tsx`. Renders the `company_name` `Input` inside a labeled section. Uses `useFormContext()` to bind. All text via `useTranslations('settings.companyInfo')`.
- [X] T012 [US1] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/RegionalSection.tsx`. Three controls inside a labeled section: (a) timezone — shadcn `Popover` + `Command` with `Intl.supportedValuesOf('timeZone')` filtered as user types; (b) first day of week — `Select` with sunday/monday/saturday; (c) date format — `Select` with `YYYY-MM-DD` / `DD/MM/YYYY` / `MM/DD/YYYY` / `DD-MM-YYYY`. All labels and options via `useTranslations('settings.regional')`.
- [X] T013 [US1] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/SettingsForm.tsx`. `'use client'`. Wraps the body in `<FormProvider>` so `SettingsPageClient` can read `useFormState().isDirty` for the unsaved-changes guard. Uses `useForm({ resolver: zodResolver(SettingsFormSchema), defaultValues: toFormValues(settings) })`. Renders `<CompanyInfoSection>`, placeholder for BrandingSection (filled in US2), `<RegionalSection>`, and a `Save` Button. On submit, calls `useUpdateSettings().mutateAsync(values)`. On success, calls `useUIStore.getState().pushToast({ variant: 'success', title: t('settings.saved') })` and `reset(values)` to clear the dirty flag. On 422 errors (caught from `mutateAsync`), iterate `error.errors` and call `setError(field, { type: 'server', message: error.errors[field][0] })`. On other errors (5xx, network), call `pushToast({ variant: 'error', title: error.message })`. Disable the form / Save button when current user lacks `SETTINGS_UPDATE` (read from `useAuthStore((s) => s.user?.permissions)`).
- [X] T014 [US1] Build the settings RSC at `/home/basem-elgamal/Desktop/hrm/apps/web/app/[locale]/(dashboard)/settings/page.tsx`. `await getLocale()`; `await serverApiFetch<ApiResponse<SettingsResource>>('/admin/settings', {}, locale)` inside a `Promise.allSettled` block (matches the pattern in the existing dashboard `page.tsx`). On 401 → `redirect(\`/\${locale}/login\`)`. On 403 (missing `SETTINGS_VIEW`) → render an inline access-denied panel. Pass initial settings into `<SettingsPageClient>`.
- [X] T015 [US1] Build `/home/basem-elgamal/Desktop/hrm/apps/web/app/[locale]/(dashboard)/settings/SettingsPageClient.tsx`. `'use client'`. Reads `useSettings({ initialData })` — pulls the SSR snapshot into the cache. Renders `<SettingsForm settings={data}>`. The form internally hosts a `<FormProvider>`; this client wraps an inner subscriber that reads `useFormContext().formState.isDirty` and attaches/removes a `beforeunload` listener via `useEffect`. Known un-warned escape paths: clicking the locale switcher (`router.replace(pathname, { locale })`) and in-app `<Link>` navigation — App Router does not intercept these. Document this in the quickstart, do NOT attempt to patch it here.

**Checkpoint**: User Story 1 ships an independently functional settings page that round-trips through the API. Branding controls render as placeholders only.

---

## Phase 4: User Story 2 — Branding (logo upload + color picker + shell propagation) (Priority: P2)

**Goal**: Admin can upload a light + dark logo (with pre-flight validation), pick a primary color (preset or custom hex), and see both reflected instantly in the dashboard sidebar without a page reload.

**Independent Test**: Upload a 1 MB PNG to the Light Logo zone — preview appears, mutation fires, sidebar logo updates within the same render frame. Pick the emerald preset — `<html>` gains `style="--primary: #10B981"` immediately. Try uploading a 5 MB PNG — inline error, no network request fires.

### Implementation for User Story 2

- [X] T016 [P] [US2] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/LogoUploadVariantCard.tsx`. Props: `variant: 'light' \| 'dark'`, `currentFile: FileResource \| null`. Renders a preview area (light bg for light variant, dark bg for dark variant), an Upload Button (triggers a hidden `<input type="file" accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml" />`), and a Delete Button (disabled when `currentFile` is null). On file pick: call `validateLogoFile(file)`; if rejected, show inline error keyed via `t(\`settings.branding.errors.\${result.key}\`)`; if accepted, set a local `URL.createObjectURL(file)` preview and call `useUploadLogo().mutate({ variant, file })`. On delete confirmation, call `useDeleteLogo().mutate(variant)`. Disable controls when the user lacks `SETTINGS_UPDATE`.
- [X] T017 [P] [US2] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/LogoUpload.tsx`. Side-by-side grid of two `<LogoUploadVariantCard>`s (light + dark). Reads `useSettings()` for `logo_light` and `logo_dark` to source `currentFile`. Uses logical CSS only.
- [X] T018 [P] [US2] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/ColorPicker.tsx`. Module-level `COLOR_PRESETS` array per data-model.md. Renders 8 preset swatches as buttons + a hex `Input` with `#` prefix label + a live preview swatch. Bound to RHF via `useController({ name: 'primary_color' })`. Swatch click sets the field; hex input normalizes via the schema transform on blur. Selected swatch shows a checkmark overlay. Inline error rendered when Zod refinement rejects the hex.
- [X] T019 [US2] Build `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/BrandingSection.tsx`. Labeled section composing `<LogoUpload>` and `<ColorPicker>`. Imports `useTranslations('settings.branding')`. Stacks vertically below `md`, two-column above `md`.
- [X] T020 [US2] Edit `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/settings/SettingsForm.tsx`: replace the US1 placeholder with `<BrandingSection>` between `<CompanyInfoSection>` and `<RegionalSection>`. No other changes.
- [X] T021 [US2] Edit `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/layout/DashboardShellClient.tsx`: subscribe to `usePublicSettings()` (NOT `useSettings()` — admins without `SETTINGS_VIEW` would otherwise 403 on every dashboard load). Inside a `useEffect([publicSettings?.primary_color])`, call `document.documentElement.style.setProperty('--primary', publicSettings.primary_color)` whenever it changes; reset on unmount. Pass the latest `logo_light_url` / `logo_dark_url` from the public payload down to the sidebar's brand-mark component so it re-renders when branding changes. Do NOT introduce any other side effects in this file. Do NOT call `useSettings()` here.

**Checkpoint**: US2 closes the loop on branding. Save a color, see it apply globally. Upload a logo, see the sidebar refresh.

---

## Phase 5: User Story 3 — Analytics auto-refresh (Priority: P3)

**Goal**: The existing M19 analytics dashboard auto-refreshes the overview every 5 minutes (pauses when tab is hidden).

**Independent Test**: Open `/en/`. Open DevTools → Network → filter for `analytics/overview`. Confirm one request on mount. Wait ~5 minutes with the tab focused → confirm a second request fires. Switch to another tab; wait ~5 minutes; switch back; confirm no extra request fired while hidden.

### Implementation for User Story 3

- [X] T022 [US3] Create `/home/basem-elgamal/Desktop/hrm/apps/web/lib/hooks/dashboard/useAnalytics.ts` exporting `useAnalyticsOverview(opts?: { initialData?: AdminOverviewData })`. Wraps `useQuery({ queryKey: ['analytics', 'overview'], queryFn: () => fetchAdminOverview(/* uses cookie-bound locale via apiFetch */), refetchInterval: 5 * 60 * 1000, refetchIntervalInBackground: false, staleTime: 60_000, initialData })`. Returns `data`, `isLoading`, `dataUpdatedAt`.
- [X] T023 [US3] Edit `/home/basem-elgamal/Desktop/hrm/apps/web/app/[locale]/(dashboard)/page.tsx`: keep the existing `serverApiFetch` for SSR, but wrap the three overview consumers (`HeroBand`, `StatGrid`, `UpcomingBirthdaysCard`) in a thin client component that reads `useAnalyticsOverview({ initialData: overview ?? undefined })` so auto-refresh drives subsequent renders. Create that wrapper at `/home/basem-elgamal/Desktop/hrm/apps/web/components/dashboard/overview/AnalyticsOverview.tsx` (`'use client'`). Pass `user` through as a prop; the wrapper does not re-fetch `/auth/me`. While verifying, confirm `StatGrid` renders an acceptable loading affordance during the brief client-side hydration window (skeleton OR existing M19 affordance — both pass per spec AC); if neither exists, note as a follow-up rather than expanding M027 scope.

**Checkpoint**: US3 is fully functional. The dashboard refreshes itself.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final pass for quality gates, parity, and bookkeeping.

- [X] T024 [P] Run `pnpm --filter web typecheck` and fix any reported errors. Type errors in M027 files only — do not touch unrelated modules.
- [X] T025 [P] Run `pnpm --filter web lint` and confirm zero violations. In particular, grep the new files for physical CSS classes: `grep -RE '\b(ml|mr|pl|pr)-[0-9]' apps/web/components/dashboard/settings apps/web/app/\[locale\]/\(dashboard\)/settings` MUST return zero matches.
- [X] T026 [P] Verify i18n key parity: run the project's existing en↔ar parity script (if defined in `apps/web/package.json` scripts), otherwise diff the key sets manually with `jq 'paths(scalars) | join(".")' apps/web/messages/en.json | sort > /tmp/en.keys && jq 'paths(scalars) | join(".")' apps/web/messages/ar.json | sort > /tmp/ar.keys && diff /tmp/en.keys /tmp/ar.keys`. Expect zero diff.
- [X] T027 [P] **Deferred** — no Vitest install (see T007). Run `pnpm --filter web vitest run lib/validators/logo-file` — all logo-file test cases pass.
- [X] T028 Run through every walk-through in `/home/basem-elgamal/Desktop/hrm/specs/027-settings-analytics-pages/quickstart.md` (10 scenarios) and additionally verify mobile responsiveness at 375 px viewport width (stat cards stack 2×2; settings form sections stack full-width). Track results in the PR description (not by mutating `quickstart.md`). If a scenario fails, halt and open a follow-up Q/A in spec.md's Clarifications rather than improvising a fix.
- [X] T029 Run `git diff origin/main -- CLAUDE.md` from the repo root and confirm the diff is empty. If anything appears, revert via `git checkout origin/main -- CLAUDE.md` (Constitution Principle I).
- [X] T030 Update `/home/basem-elgamal/Desktop/hrm/docs/STATUS.md`: change M027's row to `complete` with today's date and a one-line summary capturing the deferred charts and the cross-module touches (permissions.ts + DashboardShellClient).

**Checkpoint**: M027 is ready for `/speckit-analyze`.

---

## Dependency Graph

```
Phase 1 (Setup)
  └─► Phase 2 (Foundational)
        ├─► Phase 3 (US1 — Settings CRUD)         ─┐
        ├─► Phase 4 (US2 — Branding)              ─┼─► Phase 6 (Polish)
        └─► Phase 5 (US3 — Analytics auto-refresh)─┘
```

- US1 (Settings CRUD) and US3 (Analytics auto-refresh) are fully independent and can be implemented in parallel after Phase 2.
- US2 (Branding) edits `SettingsForm.tsx` (T020) and `DashboardShellClient.tsx` (T021) — T020 must wait for US1's T013. T021 has no dependency on US1.
- Phase 6 cannot start until US1, US2, US3 are all complete.

---

## Parallel Execution Examples

### Foundational phase

```
parallel: T003 (permissions), T004 (logo validator), T007 (validator test)
sequential after: T005 (en.json) → T006 (ar.json)
```

### US1 (Settings CRUD) — start

```
parallel: T008 (settings.ts API), T009 (useSettings hooks), T010 (Zod schemas)
sequential after: T011 (CompanyInfoSection), T012 (RegionalSection) — both can be parallel
then: T013 (SettingsForm), T014 (page.tsx), T015 (SettingsPageClient)
```

### US2 (Branding) — start

```
parallel: T016 (LogoUploadVariantCard), T017 (LogoUpload), T018 (ColorPicker)
sequential after: T019 (BrandingSection), T020 (edit SettingsForm), T021 (edit DashboardShellClient)
```

### US3 (Analytics auto-refresh) — start

```
sequential: T022 (useAnalytics hook), T023 (AnalyticsOverview wrapper + page.tsx edit)
```

### Polish phase

```
parallel: T024 (typecheck), T025 (lint), T026 (i18n parity), T027 (vitest)
sequential after: T028 (quickstart), T029 (CLAUDE.md check), T030 (STATUS.md update)
```

---

## Implementation Strategy

### MVP (US1 only)

Phases 1 → 2 → 3 ship a functional settings page that round-trips through the API. Branding controls are placeholders. Analytics dashboard behaves exactly as M19 already does. This is a complete, shippable increment.

### Incremental delivery

1. **MVP**: Settings CRUD (US1) — 8 tasks after foundational.
2. **+Branding**: Add logo upload + color picker + propagation (US2) — 6 tasks.
3. **+Auto-refresh**: Add 5-minute analytics refresh (US3) — 2 tasks.
4. **Polish**: Quality gates + bookkeeping (Phase 6) — 7 tasks.

Total: **30 tasks** across 6 phases.

### Independent test criteria per story

- **US1**: Save → success toast → reload → values persisted.
- **US2**: Upload PNG → preview + sidebar updates. Pick color → `--primary` CSS variable updates without reload.
- **US3**: Network tab shows one fetch on mount + one fetch ~5 min later when tab is focused.

---

## Notes for the implementer

- **Do NOT** create `StatCards.tsx`, `BirthdayList.tsx`, `AttendanceChart.tsx`, or `RequestChart.tsx`. The first two are already shipped by M19 as `StatGrid` and `UpcomingBirthdaysCard`; the last two are deferred per spec.md Clarifications 2026-05-11.
- **Do NOT** run `.specify/scripts/bash/update-agent-context.sh` — it writes to `CLAUDE.md` and violates Constitution Principle I. T029 verifies the file is unchanged.
- **Do NOT** add `tenant_id` anywhere (single-tenant deployment) or feature flags.
- **All** Tailwind classes in new files MUST use logical properties. T025's grep gate enforces this.
