# Implementation Plan: M19 — HR Dashboard Shell

**Branch**: `feature/019-dashboard-shell` | **Date**: 2026-04-29 | **Spec**: `specs/019-dashboard-shell/spec.md`

---

## Summary

Build the layout shell for all HR admin routes: collapsible sidebar, sticky top nav (with breadcrumbs), mobile drawer, locale switcher, and user menu. The layout is a React Server Component that fetches the current admin profile from `GET /api/v1/auth/me` server-side and passes it as a prop. Toast infrastructure (`sonner` + Zustand `useUIStore`) is established here for reuse by M20–M27. No new API endpoints are added.

---

## Technical Context

**Language/Version**: TypeScript 5 strict, Node.js 20 LTS  
**Framework**: Next.js 15 App Router (RSC + client components)  
**Styling**: Tailwind CSS v4 — logical properties only (`ms-`, `me-`, `ps-`, `pe-`)  
**Component Library**: shadcn/ui (existing) + `breadcrumb` component (to be added)  
**State**: Zustand v5 (`stores/ui.ts`, `stores/auth.ts`) — to be installed  
**Toast**: `sonner` — to be installed  
**i18n**: next-intl v4 — already configured  
**API**: `apiFetch` from `lib/api/client.ts` — `GET /api/v1/auth/me` returns `AdminProfile { id, name, email, status }` (no avatar field — UserMenu renders initials)  
**Performance Goals**: Layout shell has no data-fetching latency target; `/auth/me` is a single fast DB lookup  
**Constraints**: Logical CSS only; zero hardcoded strings; both `en.json` + `ar.json` keys must be in lockstep  
**Project Type**: Frontend layout module — no backend changes, no Prisma migrations

---

## Constitution Check

*GATE: Must pass before implementation begins.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. CLAUDE.md Integrity | This plan does NOT modify CLAUDE.md | ✅ PASS |
| II. Spec-Driven Development | spec.md + clarifications complete; plan.md being created now | ✅ PASS |
| III. Module Scope Discipline | No backend changes; no other module's files touched | ✅ PASS |
| IV. Architectural Conventions | RSC layout, logical CSS, next-intl, `apiFetch`, Zustand for toasts, httpOnly cookies | ✅ PASS |
| V. Service-Layer Test Coverage | Frontend module — no NestJS services; N/A | ✅ N/A |
| VI. Bilingual Platform | `messages/en.json` + `messages/ar.json` updated with identical key sets; all strings via `t()` | ✅ REQUIRED |

**i18n gate**: Every visible string in shell components MUST come from `messages/{en,ar}.json`. The nav, topNav, and breadcrumb key namespaces are added in this module. Missing Arabic keys = CRITICAL violation.

---

## Phase 0: Research

### R1 — `/auth/me` Response Shape

**Decision**: `GET /api/v1/auth/me` returns `AdminProfile` for admin tokens:
```ts
{ id: string; name: string; email: string; status: UserStatus }
```
No `avatar` field exists on the admin model. UserMenu will render user initials derived from `name` via `AvatarFallback`.

**Impact**: Spec references "avatar" for `UserMenu` — implementation uses initials only. No avatar image URL is available.

### R2 — Zustand Version

**Decision**: Install `zustand` latest (v5.x). v5 uses the `create` API without the `immer` middleware requirement. Store pattern follows `.claude/rules/state-management.md` exactly.

### R3 — Sonner Integration with next-intl

**Decision**: `sonner`'s `<Toaster />` is a client component mounted in `app/[locale]/layout.tsx` (the locale layout). Toast messages are pushed via `useUIStore.pushToast()` with pre-translated strings — callers translate before pushing (using `useTranslations()` or `getTranslations()` server-side). Sonner does not need to know about locales.

### R4 — Breadcrumb Component

**Decision**: `breadcrumb` shadcn component not installed in M018. Must be added via `pnpm dlx shadcn@latest add breadcrumb` as part of M019 setup.

### R5 — Sidebar Collapse State

**Decision**: Use React Context (`SidebarContext`) as specified in spec — sidebar collapse is layout-scoped state, not cross-app state. Zustand is reserved for auth user and toast queue. `localStorage` key: `sidebar_collapsed`.

### R6 — LocaleSwitcher Router

**Decision**: Import `useRouter`, `usePathname` from `@/i18n/routing` (next-intl wrappers), not `next/navigation`. Pattern per `.claude/rules/i18n.md`:
```ts
import { useRouter, usePathname } from '@/i18n/routing';
const router = useRouter();
router.replace(pathname, { locale: next });
```

---

## Phase 1: Design

### Data Model (Frontend Types)

No new Prisma models. Frontend-only types:

```ts
// Reuse from @hrm/types (already exported from auth service)
// AdminProfile shape from GET /api/v1/auth/me:
interface AdminProfile {
  id: string;
  name: string;
  email: string;
  status: 'active' | 'inactive' | 'suspended';
}

// Zustand UIStore shape (stores/ui.ts):
type ToastVariant = 'success' | 'error' | 'info' | 'warning';
interface Toast {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}
interface UIState {
  toasts: Toast[];
}
interface UIActions {
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

// SidebarContext shape (components/dashboard/layout/SidebarContext.tsx):
interface SidebarContextValue {
  isCollapsed: boolean;
  toggle: () => void;
}
```

### API Contracts

No new endpoints. This module consumes one existing endpoint:

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/auth/me` | `JwtAuthGuard` + `AdminGuard` | `ApiResponse<AdminProfile>` |
| POST | `/auth/logout` | `JwtAuthGuard` | `ApiResponse<null>` |

Both already implemented in M02.

### Component Architecture

```
app/[locale]/(dashboard)/layout.tsx          ← RSC: fetches /auth/me, owns MobileSidebar open state
  ├── Sidebar                                  ← 'use client': reads SidebarContext
  │   └── SidebarLink (×8)                    ← 'use client': usePathname for active state
  ├── TopNav                                   ← 'use client': mobile menu trigger
  │   ├── BreadcrumbNav                        ← 'use client': usePathname for segments
  │   ├── LocaleSwitcher                       ← 'use client': useRouter from @/i18n/routing
  │   └── UserMenu                             ← 'use client': logout action
  └── MobileSidebar                            ← 'use client': Sheet drawer
      └── SidebarLink (×8)
```

`SidebarContext` wraps the entire layout (client boundary) to pass `isCollapsed` / `toggle` without prop drilling.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `apiFetch` | `lib/api/client.ts` | Authenticated fetch with locale + 401 refresh | `(dashboard)/layout.tsx` for `/auth/me` |
| `routing` | `i18n/routing.ts` | next-intl `useRouter`, `usePathname` wrappers | `LocaleSwitcher.tsx` |
| `cn` | `lib/utils.ts` | Class merging utility | All layout components |
| `Button` | `components/ui/button.tsx` | shadcn Button | `Sidebar`, `TopNav`, `UserMenu`, `LocaleSwitcher` |
| `Tooltip*` | `components/ui/tooltip.tsx` | shadcn Tooltip | `SidebarLink` (collapsed icon tooltips) |
| `Separator` | `components/ui/separator.tsx` | shadcn Separator | `Sidebar` |
| `Sheet*` | `components/ui/sheet.tsx` | shadcn Sheet | `MobileSidebar` |
| `DropdownMenu*` | `components/ui/dropdown-menu.tsx` | shadcn DropdownMenu | `UserMenu` |
| `Avatar*` | `components/ui/avatar.tsx` | shadcn Avatar (initials fallback) | `UserMenu` |
| `QueryProvider` | `components/providers/query-provider.tsx` | TanStack Query wrapper | Already in `[locale]/layout.tsx` |

---

## File Inventory

### Files to Create

```
packages/types/src/
└── auth.ts                                   # AdminProfile + EmployeeProfile interfaces

apps/web/
├── app/[locale]/(dashboard)/
│   └── layout.tsx                            # RSC shell: fetches /auth/me, renders DashboardShellClient
├── components/dashboard/layout/
│   ├── SidebarContext.tsx                    # React context for collapse state
│   ├── DashboardShellClient.tsx              # Client boundary: SidebarContext provider + mobileOpen state
│   ├── Sidebar.tsx                           # Collapsible sidebar (256px / 64px)
│   ├── SidebarLink.tsx                       # Nav link with icon, active state, tooltip
│   ├── TopNav.tsx                            # Sticky top bar: breadcrumbs + actions
│   ├── BreadcrumbNav.tsx                     # Dynamic breadcrumbs from pathname
│   ├── MobileSidebar.tsx                     # Sheet drawer for < lg breakpoint
│   ├── UserMenu.tsx                          # Dropdown: name, profile link, logout
│   └── LocaleSwitcher.tsx                   # Toggle en ↔ ar preserving path
├── stores/
│   ├── ui.ts                                 # Zustand: toast queue (pushToast, dismissToast)
│   └── auth.ts                               # Zustand: current admin user (setUser, clear) — consumed by M20+
└── components/ui/
    └── breadcrumb.tsx                        # shadcn breadcrumb (added via CLI)
```

### Files to Modify

```
packages/types/src/
└── index.ts                                  # Add export * from './auth'

apps/web/
├── app/[locale]/layout.tsx                   # Add <Toaster /> from sonner
├── messages/en.json                          # Add nav, topNav, breadcrumb key namespaces
├── messages/ar.json                          # Add matching Arabic translations
└── package.json                              # Add zustand + sonner dependencies
```

### Files to Delete

*(none)*

---

## Project Structure

```
apps/web/
├── app/
│   └── [locale]/
│       ├── layout.tsx                        # Modified: add <Toaster />
│       └── (dashboard)/
│           └── layout.tsx                    # New: dashboard shell RSC
├── components/
│   ├── ui/
│   │   └── breadcrumb.tsx                    # New: shadcn primitive
│   └── dashboard/
│       └── layout/
│           ├── SidebarContext.tsx
│           ├── Sidebar.tsx
│           ├── SidebarLink.tsx
│           ├── TopNav.tsx
│           ├── BreadcrumbNav.tsx
│           ├── MobileSidebar.tsx
│           ├── UserMenu.tsx
│           └── LocaleSwitcher.tsx
├── stores/
│   ├── ui.ts
│   └── auth.ts
└── messages/
    ├── en.json                               # Modified: nav + topNav + breadcrumb keys
    └── ar.json                               # Modified: matching Arabic keys
```

---

## Complexity Tracking

No constitution violations. No deviations from clarified decisions.

---

## Packages to Install

```bash
pnpm --filter @hrm/web add zustand sonner
pnpm dlx shadcn@latest add breadcrumb   # run from apps/web
```
