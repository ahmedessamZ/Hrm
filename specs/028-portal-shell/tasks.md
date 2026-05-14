---
description: "Task list for M28 — Portal Shell & Auth"
---

# Tasks: M28 — Portal Shell & Auth

**Input**: Design documents from `/Users/ahmedessam/Projects/hrm-paas/specs/028-portal-shell/`
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/consumed-endpoints.md`, `quickstart.md`

**Tests**: NOT generated. Per Constitution Principle V, service-layer tests are mandatory **for Nest services**; this is a frontend-only module so no Jest service tests apply. The user did not request frontend test tasks. Manual verification via `quickstart.md` is the gate.

**Organization**: Tasks are grouped by user story. Three stories derived from `spec.md` scope + clarifications:

- **US1 (P1, MVP)** — Employee Login + Authenticated Portal Shell + Locale Switcher.
- **US2 (P2)** — Logout.
- **US3 (P2)** — Password Recovery (Forgot + Reset).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks).
- **[Story]**: User-story tag (US1 / US2 / US3) on Phase 3+ tasks only.

## Path Conventions

Monorepo layout. All paths are absolute relative to repo root `/Users/ahmedessam/Projects/hrm-paas/`:

- Web frontend: `apps/web/`
- Shared types: `packages/types/`
- Shared DTOs (already shipped — not modified): `packages/dto/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify the apps/web Next app already has everything M28 needs.

- [X] T001 Verify `apps/web/package.json` has `zustand`, `next-intl`, `@hookform/resolvers`, `react-hook-form`, `lucide-react`, `@tanstack/react-query`, `sonner` already present (added by earlier modules). Run `pnpm --filter web list zustand next-intl @hookform/resolvers lucide-react @tanstack/react-query sonner` — if any package is missing, `pnpm --filter web add` it; otherwise the existing versions are reused.

**Checkpoint**: Dependencies confirmed — proceed to Foundational.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared artifacts every user story depends on — types, store, API clients, hooks, translations, middleware. **No story work may begin until this phase is complete.**

**⚠️ CRITICAL**: T009 (middleware) blocks US3 specifically; T002, T003, T004, T008 block all stories.

- [X] T002 Extend `EmployeeProfile` in `packages/types/src/auth.ts` with three optional fields: `avatarUrl?: string | null`, `department?: { id: string; name: string } | null`, `position?: { id: string; name: string } | null`. Rebuild the package: `pnpm --filter @hrm/types build`. (Reconciliation #2 in plan.md.)

- [X] T003 Add the full `portal.*` namespace and `topNav.switchLanguage` to **both** `apps/web/messages/en.json` and `apps/web/messages/ar.json`, mirroring the keys from spec.md's "Translation Keys" section plus `portal.auth.logoutConfirm`. Both files MUST have identical key sets — afterwards run the parity check from `quickstart.md` step 3 (i18n parity).

- [X] T004 [P] Create `apps/web/stores/portalAuth.ts` exporting `usePortalAuthStore` with shape `{ employee: EmployeeProfile | null; setEmployee; clear }` per `data-model.md` → Client State. Not persisted. Mirrors `apps/web/stores/auth.ts` (admin store) — keep the two stores distinct.

- [X] T005 [P] Create `apps/web/lib/api/portal/auth.ts` exporting `portalLogin`, `portalLogout`, `forgotPassword`, `resetPassword`. Each calls `apiFetch` with the endpoints listed in `contracts/consumed-endpoints.md`. Body field for reset-password MUST be `passwordConfirmation` (camelCase, per `ResetPasswordSchema`).

- [X] T006 [P] Create `apps/web/lib/api/portal/profile.ts` exporting `portalGetMe()` → `apiFetch<ApiResponse<EmployeeProfile>>('/employee/profile')`.

- [X] T007 [P] Create `apps/web/lib/api/portal/notifications.ts` exporting `portalGetUnreadCount()` → `apiFetch<ApiResponse<{ unreadCount: number }>>('/employee/notifications/unread-count')`.

- [X] T008 [P] Move `LocaleSwitcher` from `apps/web/components/dashboard/layout/LocaleSwitcher.tsx` to `apps/web/components/shared/LocaleSwitcher.tsx` verbatim. Update the one existing import in `apps/web/components/dashboard/layout/TopNav.tsx` to point at `@/components/shared/LocaleSwitcher`. Add no new variants — the existing component already does AR/EN toggle.

- [X] T009 Update `apps/web/middleware.ts` line 24: replace `const isAuthPage = pathWithoutLocale.startsWith('/portal/login');` with a predicate that ALSO matches `/portal/forgot-password` and `/portal/reset-password`. Example: `const isAuthPage = pathWithoutLocale.startsWith('/portal/login') || pathWithoutLocale.startsWith('/portal/forgot-password') || pathWithoutLocale.startsWith('/portal/reset-password');`. (Reconciliation #3 in plan.md.)

- [X] T010 [P] Create `apps/web/lib/hooks/portal/usePortalAuth.ts` exporting `usePortalLogin`, `usePortalLogout`, `useForgotPassword`, `useResetPassword` — each a TanStack `useMutation` wrapping the respective function from T005. `usePortalLogout` MUST run `useQueryClient().clear()` + `usePortalAuthStore.getState().clear()` in `onSettled` (so cleanup runs even if the network call fails). Depends on T005, T004.

- [X] T011 [P] Create `apps/web/lib/hooks/portal/usePortalProfile.ts` — `useQuery({ queryKey: ['portal', 'profile'], queryFn: portalGetMe })`. Depends on T006. **Note:** the shell layout will NOT call this hook (RSC handles that). The hook is created here for M31's Profile page.

- [X] T012 [P] Create `apps/web/lib/hooks/portal/useUnreadCount.ts` — `useQuery({ queryKey: ['portal', 'unread-count'], queryFn: portalGetUnreadCount, refetchInterval: 60_000, refetchIntervalInBackground: false })`. Depends on T007.

**Checkpoint**: Foundation ready — user-story phases can now run in parallel.

---

## Phase 3: User Story 1 — Employee Login + Authenticated Shell + Locale Switcher (Priority: P1) 🎯 MVP

**Goal**: An employee can navigate to `/portal/login`, sign in with email + password, and land on `/portal` inside a fully chrome'd shell — TopNav with bell + avatar + locale switcher, BottomNav with 5 tabs on mobile, Sidebar on desktop. Switching language flips the URL locale prefix and `dir`.

**Independent Test**:
1. Open `/en/portal/login` → submit valid creds → redirected to `/en/portal`.
2. TopNav renders with brand, locale switcher, bell (badge hidden when count=0), avatar showing initials or photo.
3. At mobile viewport (390 px) BottomNav is visible with 5 tabs; at desktop (1280 px) Sidebar is visible instead.
4. Tap the locale switcher in TopNav → URL flips to `/ar/portal`, `<html dir="rtl">`, layout mirrors.
5. Invalid creds show translated error; suspended account shows translated suspension error.

### Implementation for User Story 1

- [X] T013 [P] [US1] Create `apps/web/components/portal/layout/EmployeeAvatar.tsx` (`'use client'`). Props `{ employee: Pick<EmployeeProfile, 'name' | 'avatarUrl'>; size: 32 | 40 | 64; className? }`. Uses existing `<Avatar>` / `<AvatarImage>` / `<AvatarFallback>` from `apps/web/components/ui/avatar.tsx` + `getInitials()` from `apps/web/lib/format.ts`. Size mapping → `h-8 w-8` / `h-10 w-10` / `h-16 w-16`. Renders `AvatarImage` only when `employee.avatarUrl` is non-null, otherwise the initials fallback.

- [X] T014 [P] [US1] Create `apps/web/components/portal/layout/PortalShellClient.tsx` (`'use client'`). Props `{ employee: EmployeeProfile; children: React.ReactNode }`. Synchronously seeds the store with `usePortalAuthStore.setState({ employee })` AND in a `useEffect` keyed on `employee` for re-sync (mirrors `DashboardShellClient` at `apps/web/components/dashboard/layout/DashboardShellClient.tsx`). Renders `{children}` directly.

- [X] T015 [P] [US1] Create `apps/web/components/portal/layout/PortalBottomNav.tsx` (`'use client'`). Fixed `bottom-0 inset-x-0 lg:hidden`. 5 `<Link>` tabs (Home → `/portal`, Attendance → `/portal/attendance`, Requests → `/portal/requests`, Documents → `/portal/documents`, Profile → `/portal/profile`) using lucide icons (`House`, `Clock`, `FileText`, `FolderOpen`, `User`). Active state from `usePathname()` (`@/i18n/navigation`). Each tap target `min-h-14`. Bottom padding `pb-[env(safe-area-inset-bottom)]`. Labels from `portal.nav.*` translation keys. Logical spacing only.

- [X] T016 [US1] Create `apps/web/components/portal/layout/PortalTopNav.tsx` (`'use client'`). Sticky `top-0 z-30 h-14`. Left: brand text. Right (logical order, `flex gap-2`): `<LocaleSwitcher />` (from `@/components/shared/LocaleSwitcher` — T008), notification bell as `<Link href="/portal/notifications">` with a red badge rendering `unreadCount` when > 0 (uses `useUnreadCount()` from T012), `<Link href="/portal/profile"><EmployeeAvatar size={32} /></Link>`. Reads employee via `usePortalAuthStore((s) => s.employee)`. Bell aria-label from `portal.topNav.notifications`. Depends on T012, T013, T008.

- [X] T017 [US1] Create `apps/web/components/portal/layout/PortalSidebar.tsx` (`'use client'`). `hidden lg:flex flex-col w-60` fixed at `start-0` (logical). Brand at top, same 5 nav links as T015 (active state via `usePathname()`), employee block at bottom: `<EmployeeAvatar size={40} />` + name + email + position-name (graceful when `employee.position` is null). Logout button slot for US2 — initially renders an empty `<div data-slot="logout" />` placeholder so T021 can slot the button in without restructuring. Reads employee via `usePortalAuthStore`. Depends on T013.

- [X] T018 [US1] Create `apps/web/components/portal/auth/PortalLoginForm.tsx` (`'use client'`). React Hook Form + `zodResolver(EmployeeLoginSchema)` from `@hrm/dto`. Fields: `email`, `password`. Show/hide password toggle (lucide `Eye`/`EyeOff`), with `pe-10` and absolute-positioned button using `inset-y-0 end-0`. "Forgot Password?" link → `/portal/forgot-password`. Submit calls `usePortalLogin()` from T010; `onSuccess` → `router.push('/portal')` (locale-aware via `@/i18n/navigation`). `onError`: parse `ApiError.status` — 401 → `portal.auth.invalidCredentials`, 403 → `portal.auth.accountSuspended` — display via `pushToast({ variant: 'error', ... })`. All touch targets `min-h-11`. Inputs use existing `<Input>` and `<Label>` primitives from `components/ui/`. Depends on T010.

- [X] T019 [US1] Create `apps/web/app/[locale]/portal/(auth)/login/page.tsx` — RSC. Uses `getTranslations('portal.auth')`. Renders a centered card containing: brand block (logo + `loginTitle` + `loginSubtitle`), `<PortalLoginForm />`, locale switcher in the top-end corner (use the shared component from T008). The `(auth)` route group means this page does NOT inherit the `(portal)` layout. Depends on T018, T008.

- [X] T020 [US1] Create `apps/web/app/[locale]/portal/(portal)/layout.tsx` — async RSC. Calls `getLocale()` from `next-intl/server`, then `serverApiFetch<ApiResponse<EmployeeProfile>>('/employee/profile', {}, locale)` via `apps/web/lib/api/server-fetch.ts`. Wrap in `try`/`catch`: on `ApiError.status === 401` → `redirect(\`/${locale}/portal/login\`)` using `redirect` from `next/navigation` (NOT `@/i18n/navigation` — per R-04 in research.md). Renders `<PortalShellClient employee={profile.data}>` → `<div className="flex min-h-screen"><PortalSidebar className="hidden lg:flex" /><div className="flex-1 flex flex-col pb-16 lg:pb-0"><PortalTopNav /><main className="flex-1 p-4 lg:p-6">{children}</main></div><PortalBottomNav className="lg:hidden" /></div></PortalShellClient>`. Depends on T002, T004, T014, T015, T016, T017.

**Checkpoint US1**: Manual run — open `/en/portal/login`, sign in, land on `/en/portal`. Switch language. RTL check. MVP can ship here.

---

## Phase 4: User Story 2 — Logout (Priority: P2)

**Goal**: An authenticated employee can sign out from the desktop sidebar (and from the M31 Profile page later, via the same `default` variant), with a confirmation prompt.

**Independent Test**:
1. Log in (from US1 or a manually-set cookie).
2. At desktop viewport, click the logout button in the sidebar → confirmation dialog appears (`portal.auth.logoutConfirm`).
3. Confirm → `usePortalLogout` runs; `useAuthStore`/`usePortalAuthStore` cleared; `queryClient.clear()` runs; redirect to `/portal/login`.
4. Re-visit `/portal` → middleware redirects to `/portal/login`.

### Implementation for User Story 2

- [X] T021 [US2] Create `apps/web/components/portal/auth/LogoutButton.tsx` (`'use client'`). CVA-driven variants `default` (large, used by M31's Profile page later) and `sidebar` (compact, used by `PortalSidebar`). Triggers `<ConfirmDialog>` (`apps/web/components/shared/ConfirmDialog.tsx`) with the message `portal.auth.logoutConfirm`. On confirm: `await usePortalLogout().mutateAsync()` wrapped in `try`/`finally`; in `finally` call `useQueryClient().clear()` + `usePortalAuthStore.getState().clear()`, then `router.replace('/portal/login')` (locale-aware via `@/i18n/navigation`). Label from `portal.nav.logout`. Lucide icon: `LogOut` for sidebar variant, no icon for default. Depends on T010, T004.

- [X] T022 [US2] Modify `apps/web/components/portal/layout/PortalSidebar.tsx` (file from T017): replace the `<div data-slot="logout" />` placeholder with `<LogoutButton variant="sidebar" />`. Touches the same file as T017 — sequential. Depends on T021, T017.

**Checkpoint US2**: Logout works end-to-end on desktop. (M31 will later mount the `default` variant on mobile via the Profile page.)

---

## Phase 5: User Story 3 — Password Recovery: Forgot + Reset (Priority: P2)

**Goal**: An employee who forgot their password can request a reset email and, via the email link, set a new password. Both pages render in both locales.

**Independent Test**:
1. Open `/en/portal/forgot-password` (must be reachable without auth — see T009).
2. Submit a valid email → confirmation message renders.
3. Trigger throttle → backend's translated "too many attempts" text renders.
4. Open the reset link `/en/portal/reset-password?token=...`.
5. Mismatched passwords → "Passwords do not match" inline error.
6. Password < 8 chars → length error.
7. Valid submission → redirect to `/en/portal/login` with success toast.
8. Replay used token → inline invalid/expired error with "Request New Link" button.

### Implementation for User Story 3

- [X] T023 [P] [US3] Create `apps/web/components/portal/auth/ForgotPasswordForm.tsx` (`'use client'`). RHF + `zodResolver(ForgotPasswordSchema)` from `@hrm/dto`. Field: `email`. Submit calls `useForgotPassword()` from T010. On success → render the success state inline (replace form with translated `portal.auth.resetSent` message + "Back to Login" link). On `ApiError.status === 429` → `pushToast({ variant: 'warning', title: err.message })` (backend message already translated server-side). All touch targets `min-h-11`. Depends on T010.

- [X] T024 [US3] Create `apps/web/app/[locale]/portal/(auth)/forgot-password/page.tsx` — RSC. Renders branded card containing `<ForgotPasswordForm />` + locale switcher in top-end corner. Depends on T023, T008.

- [X] T025 [P] [US3] Create `apps/web/components/portal/auth/ResetPasswordForm.tsx` (`'use client'`). Props `{ token: string }`. RHF + `zodResolver(ResetPasswordSchema)` from `@hrm/dto` (note camelCase `passwordConfirmation`). Fields: `password` (show/hide toggle), `passwordConfirmation`. Submit calls `useResetPassword({ token, password, passwordConfirmation })`. On success → `pushToast({ variant: 'success', title: t('resetSuccess') })` + `router.replace('/portal/login')`. On `ApiError.status === 400` with backend message indicating invalid/expired token → swap the form for an inline error block + "Request New Link" `<Link href="/portal/forgot-password">`. On 422 → `setError` per field. Depends on T010.

- [X] T026 [US3] Create `apps/web/app/[locale]/portal/(auth)/reset-password/page.tsx` — RSC. Reads `searchParams.token` (typed as `Promise<{ token?: string }>` in Next 15 — await it). If `token` missing or empty, render the invalid-link error block with a "Request New Link" CTA (no form). Otherwise renders `<ResetPasswordForm token={token} />` + locale switcher. Depends on T025, T008.

**Checkpoint US3**: Forgot + reset flow works end-to-end in both locales. Auth pages are reachable while unauthenticated (T009 already shipped).

---

## Phase 6: Polish & Cross-Cutting

**Purpose**: Final verification — these are checks, not new features.

- [X] T027 [P] Run the i18n parity check from `quickstart.md` step 3 — both arrays must be empty. If a `portal.*` key was missed in either `messages/en.json` or `messages/ar.json`, add it.

- [X] T028 [P] Grep for forbidden physical CSS properties under the new directories: `rg -n '\b(ml|mr|pl|pr|left|right)-' apps/web/components/portal apps/web/app/\[locale\]/portal apps/web/components/shared/LocaleSwitcher.tsx` — must return zero matches. If any match, replace with the logical equivalent (`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`).

- [ ] T029 [P] Manually walk every acceptance criterion in `spec.md` against running dev server using `quickstart.md` as the checklist. Verify: login (valid / invalid / suspended), forgot/reset (success / 429 / invalid token / mismatched / too-short), shell on mobile + desktop, RTL layout (sidebar mirrors, BottomNav order mirrors, avatar with photo + with initials), locale switcher in TopNav, logout (confirm → clear → redirect), notification bell badge hidden when count=0, safe-area padding on iOS viewport.

- [X] T030 Update `docs/STATUS.md` row for M28: change `not-started` → `complete`, append today's date to `Date Updated`, add the merge commit SHA in `Commit SHA`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** — no dependencies; trivial.
- **Foundational (Phase 2)** — depends on Phase 1; BLOCKS all user stories.
- **User Stories** — all depend on Phase 2 completion. After Phase 2, US1 / US2 / US3 are independent and can be staffed in parallel.
- **Polish (Phase 6)** — depends on US1 + US2 + US3 being complete (final shipping pass).

### Story Dependencies (logical)

- **US1 (P1, MVP)** — independent after Phase 2.
- **US2 (P2, Logout)** — independent after Phase 2. Practical dependency: to *manually* test logout from the sidebar you need an authenticated session (US1's login flow makes that easy). The logout *code* does not import from US1.
- **US3 (P2, Password Recovery)** — independent after Phase 2. T009 (middleware) is in Phase 2 and is the only blocker.

### Within Each User Story

- Components-with-no-other-component-imports first (e.g. `EmployeeAvatar`, `PortalShellClient`, `PortalBottomNav`) in parallel.
- Composite components next (`PortalTopNav` uses `EmployeeAvatar` + `LocaleSwitcher`; `PortalSidebar` uses `EmployeeAvatar`).
- Forms before their pages (`PortalLoginForm` before `login/page.tsx`).
- The `(portal)/layout.tsx` is last in US1 — it composes all the shell components.

### Parallel Opportunities

- **Phase 2:** T004, T005, T006, T007, T008 are all `[P]` (different files, no inter-dependencies). T010, T011, T012 are `[P]` once their respective API client files exist. T002, T003, T009 each touch a different file and are also `[P]`-eligible — they're listed sequentially only because the developer typically applies them in one pass.
- **US1:** T013, T014, T015, T018 are `[P]` (different files, no cross-deps). T016 and T017 depend on T013. T020 depends on everything in the story.
- **US3:** T023 and T025 are `[P]` (different files, no cross-deps). T024 depends on T023; T026 depends on T025.

---

## Parallel Example: Phase 2 Foundational

```bash
# After T002 (types build) and T003 (translations) land, these five can run concurrently:
Task: "Create apps/web/stores/portalAuth.ts (T004)"
Task: "Create apps/web/lib/api/portal/auth.ts (T005)"
Task: "Create apps/web/lib/api/portal/profile.ts (T006)"
Task: "Create apps/web/lib/api/portal/notifications.ts (T007)"
Task: "Move LocaleSwitcher to components/shared/ + update dashboard import (T008)"

# Then the hooks depend on their API clients:
Task: "Create usePortalAuth.ts (T010 — depends on T005, T004)"
Task: "Create usePortalProfile.ts (T011 — depends on T006)"
Task: "Create useUnreadCount.ts (T012 — depends on T007)"
```

## Parallel Example: User Story 1

```bash
# After Phase 2 is complete:
Task: "Create EmployeeAvatar (T013)"
Task: "Create PortalShellClient (T014)"
Task: "Create PortalBottomNav (T015)"
Task: "Create PortalLoginForm (T018 — uses T010 hook only)"

# Sequential after T013:
Task: "Create PortalTopNav (T016 — uses T013, T012, T008)"
Task: "Create PortalSidebar (T017 — uses T013)"

# Sequential after their forms exist:
Task: "Create login page (T019 — uses T018)"
Task: "Create portal layout RSC (T020 — uses T002, T004, T014, T015, T016, T017)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational — every story needs this.
3. Complete Phase 3: US1 (login + shell + locale switcher).
4. **STOP AND VALIDATE**: walk steps 1–3 of US1's Independent Test in both locales.
5. MVP-ready. Deploy/demo if you like — US2/US3 are independently shippable next.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. Add US1 → MVP, deploy.
3. Add US2 → logout works in addition.
4. Add US3 → password recovery available.
5. Polish phase → ship.

### Parallel Team Strategy

After Phase 2 lands on `028-portal-shell`:

- Developer A: US1 (T013–T020)
- Developer B: US2 (T021–T022)
- Developer C: US3 (T023–T026)

US2 and US3 are tiny; one developer can take both.

---

## Notes

- `[P]` tasks = different files, no inter-task dependencies. Same-file edits are sequential by definition.
- Every task includes an absolute file path (or in the case of T001 / T027–T029, the precise command).
- Constitution Principle V (Service-Layer Test Coverage) is N/A — no Nest services. No Jest test tasks are generated.
- Constitution Principle VI (Bilingual) is enforced by T003 (en + ar parity) and T027 (final parity check).
- Constitution Principle I (CLAUDE.md Integrity) — do **NOT** run `.specify/scripts/bash/update-agent-context.sh` at any point in this feature. `CLAUDE.md` must remain untouched by feature work.
- Each user-story checkpoint corresponds to a manually testable increment. Commit at each checkpoint.
