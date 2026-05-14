# Tasks: M018 — Next.js Project Setup & Shared Infrastructure

**Input**: Design documents from `/specs/018-nextjs-setup/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

**Tests**: No test tasks — M018 is frontend infrastructure; TypeScript strict mode (`tsc --noEmit`) is the correctness gate. No NestJS services → Principle V does not apply.

**Organization**: Tasks grouped by user story to enable independent implementation and verification.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- All file paths are absolute within the monorepo (relative to repo root shown)

---

## Phase 1: Setup (Package Installation & shadcn/ui Init)

**Purpose**: Install all dependencies and initialize shadcn/ui. Must complete before any other phase.

- [X] T001 Install runtime dependencies in `apps/web/`: `next-intl @tanstack/react-query @tanstack/react-table react-hook-form zod @hookform/resolvers recharts lucide-react clsx tailwind-merge tailwindcss @tailwindcss/postcss postcss`
- [X] T002 Install dev dependency in `apps/web/`: `@tanstack/react-query-devtools`
- [X] T003 Run `npx shadcn@latest init --defaults` from `apps/web/` — generates `components.json` and configures shadcn/ui for Tailwind v4; verify `apps/web/components.json` is created
- [X] T004 [P] Run `npx shadcn@latest add button input select table badge card dialog alert-dialog dropdown-menu sheet separator skeleton tabs tooltip avatar label textarea checkbox radio-group switch popover calendar command scroll-area` from `apps/web/` — populates `apps/web/components/ui/`

**Checkpoint**: `pnpm --filter @hrm/web exec next info` runs without missing-module errors.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fix existing config and wire Tailwind v4 + next-intl plugin. MUST complete before any user story work.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 Fix path alias in `apps/web/tsconfig.json` — change `"@/*": ["./src/*"]` to `"@/*": ["./*"]` (no `src/` directory per spec; affects all downstream `@/` imports)
- [X] T006 [P] Update `apps/web/next.config.ts` — import `createNextIntlPlugin` from `'next-intl/plugin'`, wrap `nextConfig` with `withNextIntl = createNextIntlPlugin('./i18n/request.ts')`, keep existing `transpilePackages: ['@hrm/types', '@hrm/dto']`
- [X] T007 [P] Create `apps/web/postcss.config.mjs` — export `{ plugins: { '@tailwindcss/postcss': {} } }` (Tailwind v4 PostCSS setup; no `tailwindcss` plugin entry)
- [X] T008 Create `apps/web/app/globals.css` — `@import "tailwindcss";` followed by shadcn/ui CSS variable declarations under `:root { }` and `.dark { }` (background, foreground, card, primary, secondary, muted, accent, destructive, border, input, ring, radius)
- [X] T009 Update `apps/web/app/layout.tsx` — replace current content with passthrough root layout: `export default function Layout({ children }: { children: React.ReactNode }) { return children }` and remove metadata export (metadata moves to locale layout in T015)

**Checkpoint**: `pnpm --filter @hrm/web build` completes (or `next dev` starts without config errors).

---

## Phase 3: US1 — i18n, Locale Routing & Middleware (P1) 🎯 MVP

**Goal**: App routes under `/en/` and `/ar/`; Arabic locale renders with `dir="rtl"`; unauthenticated users are redirected to login; both `messages/en.json` and `messages/ar.json` exist with identical key sets.

**Independent Test**:
1. Visit `http://localhost:3000` → redirects to `/en`
2. Visit `http://localhost:3000/ar` (no cookie) → redirects to `/ar/login`; `<html dir="rtl" lang="ar">` in page source
3. Visit `http://localhost:3000/en/portal` (no cookie) → redirects to `/en/portal/login`
4. Run: `grep -r '"ml-\|mr-\|pl-\|pr-' apps/web/app/` → empty output

- [X] T010 [P] [US1] Create `apps/web/i18n/routing.ts` — `import { defineRouting } from 'next-intl/routing'` then `export const routing = defineRouting({ locales: ['en', 'ar'] as const, defaultLocale: 'en' })`
- [X] T011 [P] [US1] Create `apps/web/i18n/request.ts` — `import { getRequestConfig } from 'next-intl/server'` then `export default getRequestConfig(async ({ requestLocale }) => { const locale = (await requestLocale) ?? 'en'; return { locale, messages: (await import(\`../messages/${locale}.json\`)).default } })`
- [X] T012 [P] [US1] Create `apps/web/messages/en.json` — seed with namespaces: `common` (confirm, cancel, delete, loading, search, clear, no_results, rows_per_page, previous, next, empty_state_title, empty_state_description), `nav` (empty object), `auth` (login, logout, email, password), `validation` (required, invalid_email) — all English values
- [X] T013 [P] [US1] Create `apps/web/messages/ar.json` — identical key structure as `en.json` with Arabic translations for every key; CI parity rule: zero tolerance for missing keys
- [X] T014 [US1] Create `apps/web/middleware.ts` — compose next-intl locale routing with custom auth guard: (1) import `createIntlMiddleware` from `'next-intl/middleware'` and `routing` from `'./i18n/routing'`; (2) `const intlMiddleware = createIntlMiddleware(routing)`; (3) `export function middleware(request: NextRequest)` — extract locale from pathname, check `hrm_access_token` cookie, redirect portal paths to `/{locale}/portal/login` and dashboard paths to `/{locale}/login` when unauthenticated; redirect authenticated users away from auth pages; fall through to `intlMiddleware(request)`; (4) `export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon\\.ico|uploads).*)'] }`
- [X] T015 [US1] Create `apps/web/app/[locale]/layout.tsx` — async Server Component that: (1) loads `Inter` and `Noto_Sans_Arabic` via `next/font/google` with `variable` and `display: 'swap'`; (2) imports `getMessages` from `'next-intl/server'`; (3) imports `NextIntlClientProvider` from `'next-intl'`; (4) imports `QueryProvider` from `'@/components/providers/query-provider'`; (5) imports `globals.css`; (6) renders `<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} className={...font variables...}>` wrapping `NextIntlClientProvider` wrapping `QueryProvider` wrapping `{children}`; (7) exports `generateStaticParams` returning `[{ locale: 'en' }, { locale: 'ar' }]`; (8) exports metadata: `{ title: 'HRM Platform' }`
- [X] T016 [P] [US1] Create `apps/web/app/[locale]/page.tsx` — placeholder Server Component that renders a blank `<main>` or a simple redirect to `/${locale}/login`; this page is replaced in M19

**Checkpoint**: US1 complete when all 6 Independent Test items pass.

---

## Phase 4: US2 — API Client, Utilities & Query Provider (P2)

**Goal**: `apiFetch<T>()` is callable from any Client Component; `Accept-Language` header sent correctly; 401 triggers token refresh before redirect; utilities (`cn`, `formatDate`, `formatCurrency`) available; TanStack Query provider wraps all client components.

**Independent Test**:
1. From browser console on any locale page: `document.documentElement.lang` returns `'en'` or `'ar'`
2. Any `apiFetch` call includes `Accept-Language: en` (or `ar`) in network tab
3. Calling `import { cn } from '@/lib/utils/cn'` in any component compiles without error

- [X] T017 [P] [US2] Create `apps/web/lib/utils/cn.ts` — `import { clsx, type ClassValue } from 'clsx'; import { twMerge } from 'tailwind-merge'; export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }`
- [X] T018 [P] [US2] Create `apps/web/lib/utils/date.ts` — export `formatDate(dateStr: string, locale: string): string` using `Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })` and `formatDateTime(dateStr: string, locale: string): string` adding `hour: '2-digit', minute: '2-digit'`; handle invalid date strings gracefully by returning `'—'`
- [X] T019 [P] [US2] Create `apps/web/lib/utils/format.ts` — export `formatCurrency(amount: number, locale: string, currency?: string): string` using `Intl.NumberFormat(locale, { style: 'currency', currency: currency ?? 'EGP' })` and `formatNumber(value: number, locale: string): string` using `Intl.NumberFormat(locale)`
- [X] T020 [P] [US2] Create `apps/web/lib/api/client.ts` — implement: (1) `const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1'`; (2) `function getLocale(): string` reading `document.documentElement.lang` with `'en'` fallback for non-browser; (3) `export class ApiError extends Error` with `status: number`, `errors?: Record<string, string[]>`; (4) `export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T>` with `credentials: 'include'`, `Accept-Language: getLocale()`, 401 → `POST /auth/refresh` → retry original → redirect on failure; non-2xx → throw `ApiError`; follow the exact behavior contract in `specs/018-nextjs-setup/contracts/api-client.md`
- [X] T021 [P] [US2] Create `apps/web/components/providers/query-provider.tsx` — `'use client'` component; `useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } } }))`; wrap `children` with `QueryClientProvider`; include `<ReactQueryDevtools initialIsOpen={false} />` wrapped in `process.env.NODE_ENV === 'development'` guard
- [X] T022 [P] [US2] Create `apps/web/.env.local` — two entries: `NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1` and `NEXT_PUBLIC_APP_NAME=HRM Platform`

**Checkpoint**: US2 complete when `apiFetch` compiles, `Accept-Language` header appears in network tab, and QueryProvider wraps the app.

---

## Phase 5: US3 — Shared UI Components (P3)

**Goal**: All 7 shared components are implemented, RTL-safe, use `useTranslations('common')` for all visible strings, and render correctly in both `en` (LTR) and `ar` (RTL) locales.

**Independent Test**:
1. `grep -r '\bml-\|mr-\|pl-\|pr-\b' apps/web/components/shared/` → empty output
2. `grep -r '"[A-Z][a-z]' apps/web/components/shared/` → empty output (no hardcoded English strings)
3. `pnpm --filter @hrm/web exec tsc --noEmit` → zero errors

- [X] T023 [P] [US3] Create `apps/web/components/shared/LoadingSpinner.tsx` — `'use client'` component; render an animated `<div>` using Tailwind `animate-spin`, `rounded-full`, `border-2 border-primary border-t-transparent`; size classes: `sm=h-4 w-4`, `md=h-6 w-6`, `lg=h-8 w-8`; `fullPage` wraps in `<div className="flex min-h-screen items-center justify-center">`; no translation needed (no visible text)
- [X] T024 [P] [US3] Create `apps/web/components/shared/EmptyState.tsx` — `'use client'` component; `useTranslations('common')` for default title/description; render icon at 48px in `text-muted-foreground`, title in `text-lg font-semibold`, optional description in `text-sm text-muted-foreground`, optional action as shadcn/ui `Button`; use `flex flex-col items-center justify-center gap-3 py-12 text-center`
- [X] T025 [P] [US3] Create `apps/web/components/shared/StatusBadge.tsx` — `'use client'` component; import `Badge` from `@/components/ui/badge`; implement default color map (`active`/`approved`/`present`/`open` → `bg-green-100 text-green-800`, `inactive`/`rejected`/`absent`/`closed` → `bg-red-100 text-red-800`, `pending`/`probation`/`late`/`draft` → `bg-amber-100 text-amber-800`, `on_leave` → `bg-blue-100 text-blue-800`, fallback → default badge); merge with caller's `colorMap` prop; no translation (status label passed by caller)
- [X] T026 [P] [US3] Create `apps/web/components/shared/SearchInput.tsx` — `'use client'` component; `useTranslations('common')` for `placeholder` default (`t('search')`); use shadcn/ui `Input`; import `Search` and `X` from `lucide-react`; wrap in `<div className="relative">` with icons positioned using `absolute` + logical `start-3`/`end-3` (not `left`/`right`); debounce via `useEffect` + `useRef` cleanup on `debounceMs` (default 300); clear button calls `onChange('')` immediately without debounce
- [X] T027 [US3] Create `apps/web/components/shared/Pagination.tsx` — `'use client'` component; `useTranslations('common')` for labels (`t('rows_per_page')`, `t('previous')`, `t('next')`); use shadcn/ui `Button`, `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`; render: page size selector + previous/next buttons + page indicator; all spacing uses logical properties (`ms-`, `me-`); disable previous on page 0, disable next on last page; `pageSizeOptions` default `[10, 20, 50]`
- [X] T028 [US3] Create `apps/web/components/shared/ConfirmDialog.tsx` — `'use client'` component; `useTranslations('common')` for default `confirmLabel` (`t('confirm')`) and `cancelLabel` (`t('cancel')`); use `AlertDialog`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogAction`, `AlertDialogCancel` from `@/components/ui/alert-dialog`; when `isLoading=true`: disable both buttons, show `LoadingSpinner` (size `sm`) inside confirm button; `variant='destructive'` applies `destructive` variant to confirm button; `children` slot renders inside `AlertDialogContent` before footer
- [X] T029 [US3] Create `apps/web/components/shared/DataTable.tsx` — `'use client'` component; `useTranslations('common')` for empty message default (`t('no_results')`); import from `@tanstack/react-table`: `useReactTable`, `getCoreRowModel`, `getSortedRowModel`, `flexRender`; use shadcn/ui `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Skeleton`; configure with `manualPagination: true` and `manualSorting: true`; when `isLoading=true` render `pageSize` skeleton rows (3 columns wide); when data empty render `EmptyState` with `emptyMessage`; sortable columns show up/down chevron icons from `lucide-react`; follow props contract in `specs/018-nextjs-setup/contracts/shared-components.md`

**Checkpoint**: US3 complete when all 3 Independent Test items pass and all 7 components render in Storybook/browser without errors.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final validation sweep across all deliverables.

- [X] T030 [P] Verify `packages/types` completeness — read `packages/types/src/index.ts` and confirm all 20+ type exports are present (`api-response`, `user-status`, `employee`, `file`, `pagination`, `department`, `position`, `asset`, `attendance`, `work-plan`, `leave`, `holiday`, `document`, `recruitment`, `medical-record`, `notification`, `device-token`, `analytics`, `setting`, `qr-code`, `jira`); no changes needed if all present
- [X] T031 Run full TypeScript check: `pnpm --filter @hrm/web exec tsc --noEmit` — must exit 0 with zero errors; fix any type errors before marking complete
- [X] T032 [P] Run physical CSS grep check: `grep -rn '\bml-\|mr-\|pl-\|pr-\b' apps/web/components/ apps/web/app/` — must return empty; fix any violations found
- [X] T033 [P] Verify `messages/en.json` and `messages/ar.json` have identical top-level key sets and identical nested key sets within each namespace; fix any missing keys in either file

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 complete (pnpm packages must be installed before config can reference them)
- **US1 (Phase 3)**: Depends on Phase 2 complete (needs `next.config.ts` updated with next-intl plugin)
- **US2 (Phase 4)**: Depends on Phase 2 complete; T021 (QueryProvider) must be complete before T015 (locale layout) can import it — coordinate across phases
- **US3 (Phase 5)**: Depends on Phase 1 (shadcn/ui primitives) and Phase 2 (Tailwind CSS setup)
- **Polish (Phase 6)**: Depends on all previous phases complete

### Cross-Phase Dependency Note

T015 (locale layout) in Phase 3 imports `QueryProvider` from T021 in Phase 4. **Recommended order**: Complete T021 before T015. Both phases can otherwise proceed in parallel.

### User Story Dependencies

- **US1 (P1)**: Depends only on Phase 2 — no other user story dependency
- **US2 (P2)**: Depends only on Phase 2 — no dependency on US1
- **US3 (P3)**: Depends only on Phase 1 (shadcn/ui) + Phase 2 — no dependency on US1 or US2
- All three user stories are **independently implementable** after Phase 2

### Within Each User Story

- Tasks marked [P] within a phase can run in parallel
- T014 (middleware) depends on T010 (routing.ts) being complete
- T015 (locale layout) depends on T010, T011, T012, T013, and T021

---

## Parallel Opportunities

### Phase 1 (Sequential — must be done in order)
```
T001 → T002 → T003 → T004
```

### Phase 2 (Partially parallel after T001/T002)
```
T005 → sequential
T006, T007 → parallel with each other
T008 → after T007
T009 → independent
```

### Phase 3 US1
```
T010, T011, T012, T013 → all parallel
T016 → parallel with everything
T014 → after T010
T015 → after T010, T011, T012, T013, T021 (cross-phase)
```

### Phase 4 US2
```
T017, T018, T019, T020, T021, T022 → all parallel (different files)
```

### Phase 5 US3
```
T023, T024, T025, T026 → all parallel
T027, T028 → parallel with each other (after T023 for spinner in T028)
T029 → after T023, T024 (uses EmptyState and LoadingSpinner)
```

### Phase 6
```
T030, T032, T033 → parallel
T031 → after all implementation tasks complete
```

---

## Implementation Strategy

### MVP First (US1 Only — i18n + auth routing)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: US1 (i18n, routing, middleware)
4. **STOP and VALIDATE**: `pnpm dev` starts; `/en` and `/ar` routes work; middleware redirects work; RTL renders
5. Proceed to US2 and US3 once US1 validated

### Incremental Delivery

1. Setup + Foundational → base app runs with Tailwind v4
2. US1 → bilingual locale routing + auth middleware → `/en` and `/ar` work
3. US2 → API client + providers → `apiFetch` usable in any downstream module
4. US3 → shared components → M19, M28 can use DataTable, SearchInput, etc.

### Single Developer (Sequential)

`Phase 1 → Phase 2 → Phase 3 (US1) → Phase 4 (US2) → Phase 5 (US3) → Phase 6`

Estimated task count: **33 tasks** across 6 phases.

---

## Summary

| Phase | Tasks | Parallel | Checkpoint |
|-------|-------|----------|------------|
| Phase 1: Setup | T001–T004 | T004 | shadcn/ui initialized |
| Phase 2: Foundational | T005–T009 | T006, T007, T009 | Next.js config ready |
| Phase 3: US1 | T010–T016 | T010–T013, T016 | Locale routing + auth middleware |
| Phase 4: US2 | T017–T022 | T017–T022 | API client + providers |
| Phase 5: US3 | T023–T029 | T023–T026 | 7 shared components |
| Phase 6: Polish | T030–T033 | T030, T032, T033 | TypeScript clean, CSS clean |
| **Total** | **33** | **~20** | |
