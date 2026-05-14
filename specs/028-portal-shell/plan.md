# Implementation Plan: M28 — Portal Shell & Auth

**Branch**: `028-portal-shell` (via `SPECIFY_FEATURE` override — repo is on `main`) | **Date**: 2026-05-11 | **Spec**: [./spec.md](./spec.md)
**Input**: Feature specification from `/specs/028-portal-shell/spec.md`

## Summary

The Employee Portal shell — the mobile-first frame that wraps every authenticated employee screen and the three unauthenticated auth pages (login / forgot-password / reset-password). It mirrors the existing HR Dashboard pattern (`apps/web/app/[locale]/(dashboard)/`) but is tailored for mobile: a 5-tab `PortalBottomNav` below the `lg` breakpoint and a `PortalSidebar` at `lg+`. Auth and current-employee state flow through the existing httpOnly cookie pipeline (`hrm_access_token`) and the existing `apiFetch` client, which already handles silent refresh and portal-aware login redirects.

**Technical approach** (locked in via [Clarifications](./spec.md#clarifications), session 2026-05-11):

1. **RSC layout + Zustand hydration.** `app/[locale]/portal/(portal)/layout.tsx` is a Server Component that calls `serverApiFetch('/employee/profile', {}, locale)`, then passes the profile into a `PortalShellClient` boundary that seeds a new `stores/portalAuth.ts`. `TopNav` / `Sidebar` read from the store — no client `useQuery` for shell data.
2. **`/portal/notifications` is the bell's target.** A 6th portal route declared by M28 but rendered by M29; M28 only fixes the link.
3. **Profile page is the mobile logout home.** A shared `LogoutButton` component is built here; M31 mounts the `default` variant on the Profile page; `PortalSidebar` mounts the `sidebar` variant.
4. **`LocaleSwitcher` is shared chrome.** The component is promoted to `components/shared/` and used by both the dashboard TopNav and the portal TopNav / auth pages.
5. **`EmployeeAvatar` handles image-or-initials.** Composes the existing `components/ui/avatar.tsx` primitive + `getInitials()` helper.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies**: Next.js 15 App Router, `next-intl`, TanStack Query v5, React Hook Form + Zod (`@hookform/resolvers`), shadcn/ui (Base UI), Tailwind CSS, Zustand v5, `lucide-react`, `sonner` (toasts — via `useUIStore.pushToast()` only)
**Storage**: N/A (frontend-only). Auth state: httpOnly cookie `hrm_access_token` (15 min) + `hrm_refresh_token` (7 days). Client state: `usePortalAuthStore` (new) + existing `useUIStore`.
**Testing**: Per Constitution Principle V, **service-layer** unit tests are mandatory; frontend component/integration tests are NOT mandated at the feature-module level (M32 owns e2e infrastructure). This module is frontend-only, so no Jest service tests apply. Manual acceptance-criteria verification in dev (mobile viewport + desktop + RTL) is the gate.
**Target Platform**: Modern evergreen browsers; primary viewport mobile (320px+); desktop responsive at `lg` (1024px+). iOS Safari home-indicator safe-area must render correctly.
**Project Type**: Web application — `apps/web` inside the Turborepo monorepo. Feature lives entirely under `apps/web/` + small shared-package additions (`@hrm/types`).
**Performance Goals**: No explicit budgets in spec. Conventional Next.js 15 expectations apply — RSC layout means no client-side waterfall for the shell. Unread-count poll: 60s interval, paused when document is hidden by default (TanStack Query v5 behavior).
**Constraints**:
- All touch targets ≥ 44×44 px (`min-h-11 min-w-11`).
- Logical CSS properties only (`ms-` / `me-` / `ps-` / `pe-` — never the physical equivalents). Enforced by Constitution Principle VI.
- Both `en` and `ar` translation entries shipped in the same change.
- Safe-area inset (`env(safe-area-inset-bottom)`) padded into `PortalBottomNav`.
- Auth tokens NEVER touch `localStorage` / `sessionStorage` / Zustand persist.
**Scale/Scope**: ~13 new files, ~3 modified files (see [File Inventory](#file-inventory)). Two route groups: `(auth)` (3 pages) and `(portal)` (1 layout). 7 layout components.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I — CLAUDE.md Integrity (NON-NEGOTIABLE) | ✅ PASS | This run does **not** execute `.specify/scripts/bash/update-agent-context.sh`. The skill's Phase 1 step 3 is intentionally skipped, per the Sync Impact Report's deferred TODO (`SPECKIT_PLAN_HOOK`). `CLAUDE.md` will not be touched by feature work. |
| II — Spec-Driven Development | ✅ PASS | `spec.md` exists, `## Clarifications → Session 2026-05-11` ratified 5 decisions, this plan obeys them. Three planning-time discoveries are recorded under [Spec Reconciliation](#spec-reconciliation-discoveries-during-planning) rather than as silent deviations. |
| III — Module Scope Discipline | ✅ PASS (with scoped cross-module edits) | Three cross-module touches are explicitly scoped here: (a) `apps/web/middleware.ts` — extend portal `isAuthPage` predicate; (b) `packages/types/src/auth.ts` — extend `EmployeeProfile` with optional `avatarUrl`, `department`, `position`; (c) promote `LocaleSwitcher` from `components/dashboard/layout/` to `components/shared/`. Each justified in [File Inventory](#file-inventory) with the contract that requires it. No Prisma / API edits. |
| IV — Architectural Conventions (CLAUDE.md is normative) | ✅ PASS | RSC default + client islands, logical CSS, TanStack Query v5, `@hrm/dto` Zod schemas, `@hrm/types`, httpOnly cookies, no `tenant_id`, no feature flags. `apiFetch` is the only HTTP entrypoint. |
| V — Service-Layer Test Coverage | ➖ N/A | No Nest service methods are written in this module. |
| VI — Bilingual Platform (en + ar) (NON-NEGOTIABLE) | ✅ PASS | All new strings added to both `apps/web/messages/en.json` and `apps/web/messages/ar.json` with identical key sets. Acceptance criteria already include the RTL/AR verification clause. `Accept-Language` is sent by `apiFetch`. The middleware change preserves locale prefixing. |

**Gate result:** PASS — proceed to Phase 0 research.

## Spec Reconciliation (Discoveries During Planning)

Three discrepancies between `spec.md` and current repo reality were uncovered while planning. None inverts a ratified clarification; each is recorded here so reviewers see the reconciliation explicitly (Principle II).

1. **`password_confirmation` vs `passwordConfirmation`.**
   The spec writes `password_confirmation` for the reset-password payload, but the existing shared schema `packages/dto/src/auth/reset-password.schema.ts` (already shipped with M02) uses **`passwordConfirmation`** (camelCase). Implementation will follow the existing schema. Spec text is treated as illustrative casing rather than the contract.

2. **`EmployeeProfile` shape gap.**
   The spec's "Login Response" example references `department`, `position`, `avatar_url`, but the current `EmployeeProfile` interface in `packages/types/src/auth.ts` only has `id`, `employeeId`, `name`, `email`, `status`. Extending the type with three **optional** fields (`avatarUrl?: string | null`, `department?: { id: string; name: string } | null`, `position?: { id: string; name: string } | null`) is a legitimate scoped edit under Principle III — the type lives in a shared package and the M28 components are this type's only new consumer. The backend (M02 / M04) is free to populate or omit these fields; the shell degrades gracefully when they are absent (`EmployeeAvatar` falls back to initials; sidebar simply omits the department/position rows).

3. **Middleware claim "no changes needed" is wrong.**
   `apps/web/middleware.ts` line 24 currently treats only `/portal/login` as an auth page. The spec adds `/portal/forgot-password` and `/portal/reset-password` — without expanding the predicate, an unauthenticated user trying to follow a reset-password email would be redirected back to login. The fix is a one-line change to the `isAuthPage` predicate, listed under Files to Modify with that rationale.

## Project Structure

### Documentation (this feature)

```text
specs/028-portal-shell/
├── spec.md              # Existing — already includes a /Clarifications block (session 2026-05-11)
├── plan.md              # THIS FILE
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output — client-state stores (no DB)
├── quickstart.md        # Phase 1 output — local dev / verification script
├── contracts/
│   └── consumed-endpoints.md  # API endpoints this module calls
└── tasks.md             # Created later by /speckit-tasks
```

### Source Code (repository root)

```text
apps/web/
├── app/[locale]/
│   ├── (auth)/                                 # existing — HR admin auth
│   └── portal/
│       ├── (auth)/                             # NEW — portal auth routes
│       │   ├── login/page.tsx
│       │   ├── forgot-password/page.tsx
│       │   └── reset-password/page.tsx
│       └── (portal)/
│           └── layout.tsx                      # NEW — RSC shell layout
├── components/
│   ├── portal/                                 # NEW directory
│   │   ├── auth/
│   │   │   ├── PortalLoginForm.tsx
│   │   │   ├── ForgotPasswordForm.tsx
│   │   │   ├── ResetPasswordForm.tsx
│   │   │   └── LogoutButton.tsx
│   │   └── layout/
│   │       ├── PortalShellClient.tsx
│   │       ├── PortalTopNav.tsx
│   │       ├── PortalBottomNav.tsx
│   │       ├── PortalSidebar.tsx
│   │       └── EmployeeAvatar.tsx
│   └── shared/
│       └── LocaleSwitcher.tsx                  # MOVED here from components/dashboard/layout/
├── lib/
│   ├── api/portal/                             # NEW
│   │   ├── auth.ts
│   │   ├── profile.ts
│   │   └── notifications.ts
│   └── hooks/portal/                           # NEW
│       ├── usePortalAuth.ts
│       ├── usePortalProfile.ts
│       └── useUnreadCount.ts
├── stores/
│   └── portalAuth.ts                           # NEW
├── messages/
│   ├── en.json                                 # MODIFIED — add portal.* keys
│   └── ar.json                                 # MODIFIED — mirror portal.* keys
└── middleware.ts                               # MODIFIED — auth-page predicate

packages/types/src/
└── auth.ts                                     # MODIFIED — extend EmployeeProfile
```

**Structure Decision**: Standard Next.js 15 App Router layout inside the existing `apps/web` Next app. New code is grouped under `components/portal/`, `lib/api/portal/`, `lib/hooks/portal/`, `stores/portalAuth.ts`, mirroring the existing `dashboard/` hierarchy. Auth routes use the `(auth)` route group inside `portal/` so they bypass the authenticated shell.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch` (and `ApiError`) | `apps/web/lib/api/client.ts` | HTTP client with silent 401 refresh + portal-aware login redirect | All new `lib/api/portal/*.ts` |
| `serverApiFetch` | `apps/web/lib/api/server-fetch.ts` | Cookie-forwarding RSC wrapper around `apiFetch` | `app/[locale]/portal/(portal)/layout.tsx` |
| `EmployeeLoginSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema` | `packages/dto/src/auth/*.ts` | Shared Zod schemas (camelCase fields) | `PortalLoginForm`, `ForgotPasswordForm`, `ResetPasswordForm` |
| `EmployeeProfile` type | `packages/types/src/auth.ts` | Employee shape (extended in this module — see Files to Modify) | `portalAuth` store, layout, TopNav, Sidebar |
| `Button`, `Input`, `Label`, `Card`, `Avatar`/`AvatarImage`/`AvatarFallback`, `DropdownMenu`, `Sheet` primitives | `apps/web/components/ui/*` | shadcn / Base UI primitives | All form / layout components |
| `getInitials(name)` | `apps/web/lib/format.ts` | Initials helper for avatar fallback | `EmployeeAvatar` |
| `useUIStore.pushToast()` | `apps/web/stores/ui.ts` | Toast queue bridge to sonner | Login/forgot/reset error & success toasts |
| `Link`, `useRouter`, `usePathname`, `redirect` from `@/i18n/navigation` | `apps/web/i18n/navigation.ts` | Locale-aware navigation | All portal navigation + redirects |
| `getTranslations`, `getLocale` from `next-intl/server` | n/a (lib) | RSC i18n | Portal layout, page metadata |
| `useTranslations`, `useLocale` from `next-intl` | n/a (lib) | Client i18n | Every client component |
| `cn()` | `apps/web/lib/utils.ts` | Class merger | All components |
| `LoadingSpinner` | `apps/web/components/shared/LoadingSpinner.tsx` | Loader UI | (only if needed — most loading uses `Loader2` from lucide inline) |
| existing `LocaleSwitcher` (to be moved) | `apps/web/components/dashboard/layout/LocaleSwitcher.tsx` | AR/EN router-replace toggle | Will be **moved** to `components/shared/` and imported by both shells + portal auth pages |
| existing `DashboardShellClient` pattern | `apps/web/components/dashboard/layout/DashboardShellClient.tsx` | Reference for RSC → client store hydration | Mirror for `PortalShellClient` |

## File Inventory

### Files to Create

**Routes & layout**
- `apps/web/app/[locale]/portal/(auth)/login/page.tsx` — Employee login page; renders `<PortalLoginForm />` inside a `Card`; shows the centered logo / title; renders `<LocaleSwitcher />` in the top-end corner.
- `apps/web/app/[locale]/portal/(auth)/forgot-password/page.tsx` — Renders `<ForgotPasswordForm />`; same auth-page chrome.
- `apps/web/app/[locale]/portal/(auth)/reset-password/page.tsx` — Renders `<ResetPasswordForm />`; reads `token` from `searchParams` and forwards to the form.
- `apps/web/app/[locale]/portal/(portal)/layout.tsx` — **RSC.** Calls `serverApiFetch('/employee/profile', {}, locale)`; on 401 redirects to `/portal/login`; passes employee into `<PortalShellClient>` wrapping `Sidebar + TopNav + main + BottomNav`.

**Components — auth**
- `apps/web/components/portal/auth/PortalLoginForm.tsx` — `'use client'`. React Hook Form + `zodResolver(EmployeeLoginSchema)`. Calls `usePortalLogin()`. On 401 / `ApiError.status === 401` shows translated invalid-credentials; on suspended-account branch shows account-suspended toast. Show/hide password toggle via `lucide` `Eye`/`EyeOff`. "Forgot Password?" link → `/portal/forgot-password`. All touch targets ≥ 44px.
- `apps/web/components/portal/auth/ForgotPasswordForm.tsx` — `'use client'`. RHF + `zodResolver(ForgotPasswordSchema)`. Shows confirmation message after success. On 429, parses backend message (already translated) and displays via `pushToast`. "Back to Login" link.
- `apps/web/components/portal/auth/ResetPasswordForm.tsx` — `'use client'`. RHF + `zodResolver(ResetPasswordSchema)`. Accepts `token` as a prop from the page (read once from `searchParams`). Field names follow the DTO: `password`, `passwordConfirmation`. On invalid/expired token (400 with specific key) renders the inline "Request New Link" CTA in place of the form.
- `apps/web/components/portal/auth/LogoutButton.tsx` — `'use client'`. Two variants via CVA (`default`, `sidebar`). Renders a confirm dialog (reuse existing `components/shared/ConfirmDialog.tsx`) keyed on `portal.auth.logoutConfirm`. On confirm: calls `usePortalLogout` → `await mutation`; on success/failure both, calls `usePortalAuthStore.getState().clear()` + `queryClient.clear()` then `router.replace('/portal/login')`.

**Components — layout**
- `apps/web/components/portal/layout/PortalShellClient.tsx` — `'use client'`. Props: `{ employee: EmployeeProfile; children }`. Synchronously seeds store with `usePortalAuthStore.setState({ employee })` (matches dashboard pattern: avoids null on first render) AND in a `useEffect` for re-sync. Renders `{children}`.
- `apps/web/components/portal/layout/PortalTopNav.tsx` — `'use client'`. Sticky bar height 56px. Reads employee via `usePortalAuthStore((s) => s.employee)` selector. Renders left: brand text (translation key `portal.nav.brand`); right (logical order via `flex gap-2`): `<LocaleSwitcher />`, notification bell `<Link href="/portal/notifications">` with unread badge (red circle, `next-intl` ICU plural for count), `<Link href="/portal/profile"><EmployeeAvatar size={32} /></Link>`. Badge hidden when count === 0. Unread count via `useUnreadCount()`.
- `apps/web/components/portal/layout/PortalBottomNav.tsx` — `'use client'`. Fixed bottom (`fixed bottom-0 inset-x-0 lg:hidden`). 5 tabs in a flex row. Each tab is a `<Link>` with the lucide icon + label below. Active state via `usePathname()` from `@/i18n/navigation`. Padding bottom uses `pb-[env(safe-area-inset-bottom)]`. Each tap target `min-h-14`.
- `apps/web/components/portal/layout/PortalSidebar.tsx` — `'use client'`. Visible `hidden lg:flex`. Width `w-60` (240px). Logo at top, 5 same nav links as BottomNav, employee block at bottom (`<EmployeeAvatar size={40} />` + name + email), `<LogoutButton variant="sidebar" />` below it. Uses logical positioning (`fixed start-0` — flips for RTL).
- `apps/web/components/portal/layout/EmployeeAvatar.tsx` — `'use client'`. Props `{ employee: Pick<EmployeeProfile, 'name' | 'avatarUrl'>; size: 32 | 40 | 64; className? }`. Wraps existing `<Avatar>` primitive; renders `<AvatarImage src={avatarUrl} alt={name} />` when present, else `<AvatarFallback>{getInitials(name)}</AvatarFallback>`. Size mapping → `h-8 w-8` / `h-10 w-10` / `h-16 w-16`.

**State**
- `apps/web/stores/portalAuth.ts` — Zustand: `{ employee: EmployeeProfile | null; setEmployee; clear }`. Not persisted.

**API clients**
- `apps/web/lib/api/portal/auth.ts` — `portalLogin`, `portalLogout`, `forgotPassword`, `resetPassword`. Each calls `apiFetch` with the right endpoint + body.
- `apps/web/lib/api/portal/profile.ts` — `portalGetMe()` → `apiFetch<ApiResponse<EmployeeProfile>>('/employee/profile')`.
- `apps/web/lib/api/portal/notifications.ts` — `portalGetUnreadCount()` → `apiFetch<ApiResponse<{ unreadCount: number }>>('/employee/notifications/unread-count')`. (Field name matches camelCase API convention; backend M16 will confirm in M29.)

**Hooks**
- `apps/web/lib/hooks/portal/usePortalAuth.ts` — exports `usePortalLogin`, `usePortalLogout`, `useForgotPassword`, `useResetPassword`. Each is a TanStack `useMutation`. `usePortalLogout` also clears the portal store and query cache in `onSettled`.
- `apps/web/lib/hooks/portal/usePortalProfile.ts` — `useQuery({ queryKey: ['portal', 'profile'], queryFn: portalGetMe })`. **Not consumed by the shell** (RSC handles that); reserved for M31 Profile page.
- `apps/web/lib/hooks/portal/useUnreadCount.ts` — `useQuery({ queryKey: ['portal', 'unread-count'], queryFn: portalGetUnreadCount, refetchInterval: 60_000, refetchIntervalInBackground: false })`.

### Files to Modify

| File | Change | Rationale (Principle III scoping) |
|---|---|---|
| `apps/web/middleware.ts` | Replace line 24 `const isAuthPage = pathWithoutLocale.startsWith('/portal/login');` with a predicate that also matches `/portal/forgot-password` and `/portal/reset-password`. | This module owns those routes; without the predicate change unauthenticated users would be redirected away from the very pages this module creates. Direct contract consequence. |
| `apps/web/messages/en.json` | Add the `portal` namespace (nav + auth + topNav keys) per the spec's Translation Keys block; add `topNav.notificationsAriaLabel`. | Constitution Principle VI binding rule — translations must ship in the same PR. |
| `apps/web/messages/ar.json` | Add the same `portal` keys with Arabic translations. | Principle VI parity rule. |
| `packages/types/src/auth.ts` | Extend `EmployeeProfile` with optional fields: `avatarUrl?: string \| null`, `department?: { id: string; name: string } \| null`, `position?: { id: string; name: string } \| null`. | Spec uses these fields; existing type does not declare them. Optional fields keep backwards compatibility with M02/M04 producers. |
| `apps/web/components/shared/LocaleSwitcher.tsx` | **Move** from `apps/web/components/dashboard/layout/LocaleSwitcher.tsx` to `apps/web/components/shared/LocaleSwitcher.tsx`. Update the one existing import in `apps/web/components/dashboard/layout/TopNav.tsx`. | Per `design-system.md` decision ladder: "If a pattern appears 3+ times across features, extract it." The portal needs it in TopNav, in auth pages, and the dashboard already uses it — 3 usages. |

### Files to Delete

None.

## Phase 0 — Outline & Research

See [research.md](./research.md). Summary:

- **No unresolved `NEEDS CLARIFICATION` items** — the spec's `## Clarifications` session 2026-05-11 already resolved the five high-impact ambiguities.
- Phase 0 captured five small implementation-level decisions: (1) which `next-intl` server helper to call in the RSC layout, (2) safe-area handling for iOS home-indicator, (3) TanStack Query polling behavior when tab is hidden, (4) how to redirect from an RSC after a failed `serverApiFetch`, (5) the conventional way to render an Arabic grapheme as an initial. Each has a chosen approach, a rationale, and rejected alternatives.

## Phase 1 — Design & Contracts

1. **Data model** → [data-model.md](./data-model.md). Frontend-only feature; no Prisma. The "data model" for this module is the client-state shape — `usePortalAuthStore` and the relevant `useQuery` cache keys.
2. **Consumed-API contracts** → [contracts/consumed-endpoints.md](./contracts/consumed-endpoints.md). Lists every endpoint this module calls, the request payload, the response envelope, and the status codes the UI handles.
3. **Quickstart** → [quickstart.md](./quickstart.md). How a developer brings the portal shell up locally and verifies all acceptance criteria.
4. **Agent context update** → **SKIPPED** intentionally. Per Constitution Principle I and the Sync Impact Report's deferred `SPECKIT_PLAN_HOOK` TODO, `update-agent-context.sh` writes to `CLAUDE.md` and is therefore forbidden in feature work. This plan does not run it.

## Complexity Tracking

No deviations from constitution principles require justification. The three cross-module edits in Files to Modify are routine scoped touches under Principle III (each is a direct consequence of this feature's contract); they do not constitute architectural deviations.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| _(none)_ | | |
