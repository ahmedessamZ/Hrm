# Tasks: M19 — HR Dashboard Shell

**Input**: `specs/019-dashboard-shell/plan.md`, `specs/019-dashboard-shell/spec.md`
**Branch**: `feature/019-dashboard-shell`

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks in the same phase
- **[Story]**: User story this task belongs to
- All paths are relative to `apps/web/` unless otherwise stated

---

## Phase 1: Setup

**Purpose**: Install missing packages and add the `breadcrumb` shadcn primitive.

- [ ] T001 Install `zustand` and `sonner` packages — run `pnpm --filter @hrm/web add zustand sonner` from repo root
- [ ] T002 Add shadcn `breadcrumb` component — run `pnpm dlx shadcn@latest add breadcrumb` from `apps/web/`; verify `components/ui/breadcrumb.tsx` is created

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared types, stores, context, i18n keys, and toast infrastructure — all shell components depend on these.

**⚠️ CRITICAL**: No component work can begin until this phase is complete.

- [ ] T003 Export `AdminProfile` and `EmployeeProfile` from `packages/types` — create `packages/types/src/auth.ts` with both interfaces (copy exact shapes from `apps/api/src/auth/services/auth.service.ts`); add `export * from './auth'` to `packages/types/src/index.ts`
- [ ] T004 Create `stores/ui.ts` — Zustand store with `toasts: Toast[]`, `pushToast`, and `dismissToast` actions; follow the pattern in `.claude/rules/state-management.md` (separate `UIState` + `UIActions` types, `create<UIState & UIActions>()`)
- [ ] T005 Create `stores/auth.ts` — Zustand store with `user: AdminProfile | null`, `setUser`, and `clear` actions; import `AdminProfile` from `@hrm/types`; note: consumed by M20+, intentionally unused in M019
- [ ] T006 Create `components/dashboard/layout/SidebarContext.tsx` — React context exporting `SidebarContext` and `useSidebar` hook; context value: `{ isCollapsed: boolean; toggle: () => void }`; reads initial value from `localStorage` key `sidebar_collapsed` (SSR guard: `typeof window !== 'undefined'`); writes back on `toggle`
- [ ] T007 Create `components/dashboard/layout/DashboardShellClient.tsx` — `'use client'`; wraps children in `SidebarContext.Provider`; owns `mobileOpen: boolean` state; exposes `onMobileMenuToggle` callback; renders `<MobileSidebar open={mobileOpen} onOpenChange={setMobileOpen} />`; props: `{ user: AdminProfile; children: React.ReactNode }`
- [ ] T008 Add `<Toaster />` from `sonner` to `app/[locale]/layout.tsx` — import `{ Toaster }` from `sonner`, place after `{children}` inside `<QueryProvider>`; use `richColors` and `position="top-end"`
- [ ] T009 Add ALL translation keys to `messages/en.json` — add `nav`, `topNav`, and `breadcrumb` namespaces using the complete key list from the spec's Translation Keys section (including `nav.menu`, `topNav.logoutSuccess`, `topNav.logoutError`)
- [ ] T010 Add matching Arabic translations to `messages/ar.json` — mirror every key added in T009; no key may be missing; verify count matches en.json

**Checkpoint**: Types exported, stores created, context ready, Toaster mounted, all i18n keys in both files. Component implementation can now begin.

---

## Phase 3: Leaf Components (no inter-component dependencies — all parallel)

**Purpose**: Build all terminal components first so composites (Phase 4) can import them without errors.

- [X] T011 [P] [US1] Create `components/dashboard/layout/SidebarLink.tsx` — props: `href: string`, `icon: LucideIcon`, `label: string`, `isCollapsed: boolean`, `isActive: boolean`; in collapsed mode wrap icon in shadcn `<Tooltip>` showing label; active state: `bg-primary/10 text-primary`; use logical CSS only (`ps-`, `pe-`, `ms-`, `me-`); `isActive` is always passed in by parent — no `usePathname` here
- [X] T012 [P] [US2] Create `components/dashboard/layout/BreadcrumbNav.tsx` — `'use client'`; uses `usePathname()` from `next/navigation`; strips locale prefix with `pathname.replace(/^\/(en|ar)/, '')`; splits by `/`, filters empty segments; each segment translated via `t('breadcrumb.<segment>')` with title-case fallback (`segment.charAt(0).toUpperCase() + segment.slice(1)`); all except last are `<BreadcrumbLink>`; last is `<BreadcrumbPage>`; uses shadcn `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`, `BreadcrumbSeparator` from `components/ui/breadcrumb`
- [X] T013 [P] [US2] Create `components/dashboard/layout/LocaleSwitcher.tsx` — `'use client'`; imports `useRouter`, `usePathname` from `@/i18n/routing` (NOT `next/navigation`); `useLocale()` from `next-intl` for current locale; on click: `router.replace(pathname, { locale: next })`; button text: `'EN'` or `'AR'`; `aria-label={t('topNav.switchLanguage')}`
- [X] T014 [P] [US3] Create `components/dashboard/layout/UserMenu.tsx` — `'use client'`; props: `user: AdminProfile`; trigger: `<Avatar>` with initials from `user.name` (first letter of each word, max 2 chars) via `AvatarFallback`; dropdown items: non-clickable name label, separator, profile `<Link>`, separator, Logout button; logout: call `apiFetch('/auth/logout', { method: 'POST' })`, on success `useUIStore.getState().pushToast({ variant: 'success', title: t('topNav.logoutSuccess') })` then `router.replace('/login')` via next-intl `useRouter`; on error push error toast with `topNav.logoutError`; all strings via `useTranslations('topNav')`

**Checkpoint**: All four leaf components compile independently. Phase 4 can now import them.

---

## Phase 4: Composite Components (depend on Phase 3 leaves)

**Purpose**: Assemble leaf components into the sidebar and top nav.

- [X] T015 [US1] Create `components/dashboard/layout/Sidebar.tsx` — `'use client'`; reads `isCollapsed`/`toggle` from `useSidebar()`; renders brand name/logo at top (full text expanded, icon-only collapsed — use `LayoutDashboard` as fallback icon); maps all 8 nav links to `<SidebarLink>` with `isActive` computed via `usePathname().startsWith(href)` (import `usePathname` from `next/navigation`); collapse toggle button at bottom: `PanelLeftClose` when expanded / `PanelLeftOpen` when collapsed, `aria-label={t(isCollapsed ? 'nav.expand' : 'nav.collapse')}`; width: `w-64` expanded / `w-16` collapsed with `transition-all duration-200`; accepts `className` prop; all strings via `useTranslations('nav')`
- [X] T016 [US2] Create `components/dashboard/layout/TopNav.tsx` — `'use client'`; props: `user: AdminProfile`, `onMobileMenuToggle: () => void`; height `h-16` sticky top `border-b`; start side: hamburger `<Button variant="ghost" size="icon" className="lg:hidden">` calling `onMobileMenuToggle`, then `<BreadcrumbNav />`; end side: `<LocaleSwitcher />`, bell `<Button variant="ghost" size="icon" aria-label={t('topNav.notifications')}><Bell /></Button>`, `<UserMenu user={user} />`; all logical CSS (`ps-`, `pe-`, `ms-`, `me-`)

**Checkpoint**: Sidebar and TopNav compile. Phase 5 can now assemble the full shell.

---

## Phase 5: Shell Layout & Mobile (assemble everything)

**Goal**: Wire all components into the dashboard layout and add mobile drawer.

**Independent Test**: `pnpm dev` → navigate to `/en/` — full shell renders with sidebar, top nav, breadcrumbs, locale switcher, user menu; collapse sidebar; refresh — state preserved.

- [X] T017 [US4] Create `components/dashboard/layout/MobileSidebar.tsx` — `'use client'`; props: `open: boolean`, `onOpenChange: (open: boolean) => void`; uses shadcn `Sheet` with `SheetContent side="left"` (RTL auto-flips via `dir` on `<html>`), `SheetHeader`, `SheetTitle` (`t('nav.menu')`); renders same 8 `<SidebarLink>` entries always in expanded mode (`isCollapsed={false}`); each link `onClick` calls `onOpenChange(false)`
- [X] T018 [US1] Update `components/dashboard/layout/DashboardShellClient.tsx` to import and render `<MobileSidebar>` — add `import { MobileSidebar }` and render `<MobileSidebar open={mobileOpen} onOpenChange={setMobileOpen} />` alongside `{children}`; this task completes T007 which was created before MobileSidebar existed
- [X] T019 [US1] Create `app/[locale]/(dashboard)/layout.tsx` — RSC; imports `{ getLocale }` from `next-intl/server`; calls `apiFetch<ApiResponse<AdminProfile>>('/auth/me', {}, await getLocale())`; on 401 `apiFetch` redirects automatically; renders: `<DashboardShellClient user={user}><Sidebar className="hidden lg:flex" /><div className="flex-1 flex flex-col min-w-0"><TopNav user={user} onMobileMenuToggle is wired inside DashboardShellClient /><main className="flex-1 p-6">{children}</main></div></DashboardShellClient>`; note: `onMobileMenuToggle` is passed from `DashboardShellClient` to `TopNav` via context or direct prop — implement whichever is cleaner

**Checkpoint**: Full shell renders end-to-end. All acceptance criteria except RTL and polish can now be verified.

---

## Phase 6: Polish & Cross-Cutting

**Purpose**: RTL verification, i18n key parity audit, logical CSS audit, STATUS.md update.

- [X] T020 [P] Verify RTL layout — start dev server, switch to `/ar/` locale; confirm: sidebar on the right, text RTL, breadcrumb separator mirrors, chevrons in UserMenu mirror, no physical `ml-`/`mr-`/`pl-`/`pr-` in any file under `components/dashboard/` and `app/[locale]/(dashboard)/`
- [X] T021 [P] Audit all new files for hardcoded strings — grep `components/dashboard/layout/` and `app/[locale]/(dashboard)/` for quoted string literals not inside `t()` calls; every visible string must use `useTranslations` or `getTranslations`
- [X] T022 [P] Verify `messages/en.json` and `messages/ar.json` key parity — count keys under `nav`, `topNav`, `breadcrumb` in both files and confirm identical sets; note: CI enforcement is deferred to M33
- [X] T023 Update `docs/STATUS.md` — mark M018 as `complete` (2026-04-29) and M019 as `complete` (today's date); update Summary counts

---

## Dependencies & Execution Order

```
Phase 1 (packages)
  └── Phase 2 (types, stores, context, i18n)
        └── Phase 3 (leaf components — T011/T012/T013/T014 in parallel)
              └── Phase 4 (composites — T015, T016)
                    └── Phase 5 (shell assembly — T017, T018, T019)
                          └── Phase 6 (polish — T020/T021/T022 in parallel, T023)
```

### Critical ordering note

- T007 (`DashboardShellClient`) is created as a stub in Phase 2 and completed in T018 (Phase 5) once `MobileSidebar` exists
- T019 (`layout.tsx`) MUST come after T015 (Sidebar) and T016 (TopNav) — TypeScript will error otherwise
- T018 (complete DashboardShellClient) MUST come after T017 (MobileSidebar)

---

## Parallel Example: Phase 3

```
All four leaf components can be built simultaneously:
  T011 — SidebarLink.tsx
  T012 — BreadcrumbNav.tsx
  T013 — LocaleSwitcher.tsx
  T014 — UserMenu.tsx
```

---

## Implementation Strategy

### MVP (Phases 1–4 only)

1. Complete Phase 1 (packages) + Phase 2 (foundation)
2. Complete Phase 3 (leaf components) — all in parallel
3. Complete Phase 4 (composites)
4. **STOP and validate**: Sidebar and TopNav render in isolation (import them in a temp page)
5. Continue Phase 5 (full shell) + Phase 6 (polish)

### Full Delivery Order

Phase 1 → Phase 2 → Phase 3 (parallel) → Phase 4 → Phase 5 → Phase 6 (parallel T020–T022, then T023)
