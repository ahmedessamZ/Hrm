# M18 — Next.js Project Setup & Shared Components

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M01
**Required by:** M19, M28

---

## Spec

Bootstrap the `apps/web/` Next.js 15 project that serves both the HR Dashboard and Employee Portal. This module sets up all shared infrastructure: framework configuration, styling with RTL support, internationalization, data fetching providers, authentication middleware, API client, and reusable UI primitives. Every other frontend module depends on this one.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags, NO plan gates. The backend is NestJS serving all endpoints under `/api/v1/`. Auth uses JWT access/refresh token pairs delivered as httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`).

---

## Clarifications

### Session 2026-04-29

- Q: Tailwind CSS v3 (classic `tailwind.config.ts`) or v4 (CSS-first, no config file)? → A: Tailwind CSS v4
- Q: How does `getLocale()` in `client.ts` read the current locale (plain module, no React hooks)? → A: `document.documentElement.lang` (reads the `lang` attr set by the locale layout's `<html lang={locale}>`)

---

## Scope

### In scope

- `create-next-app` with TypeScript strict mode + App Router (no `src/` directory)
- Tailwind CSS **v4** configuration with RTL-aware logical properties only (`ms-`/`me-`/`ps-`/`pe-`). Setup: CSS-first via `@import "tailwindcss"` in `globals.css`; PostCSS via `@tailwindcss/postcss`; no `tailwind.config.ts`.
- shadcn/ui initialization with base primitives
- `next-intl` setup with Arabic (`ar`) and English (`en`) locales, `messages/en.json` and `messages/ar.json`. Both locales are **required from day one** — the platform ships bilingual; no English-only fallback.
- TanStack Query v5 provider with `QueryClientProvider` and default stale time
- TanStack Table base configuration (reusable column helper utilities)
- Base API client (`lib/api/client.ts`) with `credentials: 'include'` for automatic cookie forwarding **AND** `Accept-Language` header set to the active `next-intl` locale on every request. The NestJS API translates response messages (success and errors) based on this header — see `docs/architecture.md` § Internationalization.
- Automatic token refresh: intercept 401 responses, call `/api/v1/auth/refresh`, retry original request
- `middleware.ts` — path-based auth guard checking `hrm_access_token` cookie for both dashboard and portal contexts
- `packages/types` initialization with shared TypeScript types mirroring NestJS API response shapes
- Shared UI components: `DataTable`, `Pagination`, `SearchInput`, `StatusBadge`, `ConfirmDialog`, `LoadingSpinner`, `EmptyState`
- Root layout with font loading (Inter for Latin, Noto Sans Arabic for Arabic), `<html>` `dir` and `lang` attributes from locale
- Environment variable: `NEXT_PUBLIC_API_URL` pointing to NestJS backend base URL

### Out of scope

- HR Dashboard shell/layout (M19)
- Employee Portal shell/layout (M28)
- Any page-specific components or API calls
- Backend API endpoints (NestJS, separate modules)
- Authentication pages (login forms are part of M19 and M28)

---

## Routes

_No routes — this module creates shared infrastructure only. No navigable pages._

---

## Key Components

### DataTable (`components/shared/DataTable.tsx`)

Generic TanStack Table wrapper providing sorting, column visibility, and pagination integration.

**Props:**
- `columns: ColumnDef<TData, TValue>[]` — TanStack column definitions
- `data: TData[]` — row data array
- `pageCount?: number` — total pages for server-side pagination
- `pageIndex?: number` — current page (0-based)
- `pageSize?: number` — rows per page (default: 10)
- `onPaginationChange?: (pagination: PaginationState) => void` — callback for page/size changes
- `onSortingChange?: (sorting: SortingState) => void` — callback for sort changes
- `isLoading?: boolean` — shows skeleton rows when true
- `emptyMessage?: string` — message when data is empty

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Skeleton`

### Pagination (`components/shared/Pagination.tsx`)

Page controls integrated with DataTable for server-side pagination.

**Props:**
- `pageIndex: number` — current page (0-based)
- `pageCount: number` — total pages
- `pageSize: number` — current page size
- `onPageChange: (page: number) => void`
- `onPageSizeChange: (size: number) => void`
- `pageSizeOptions?: number[]` — default `[10, 20, 50]`

**shadcn/ui used:** `Button`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`

### SearchInput (`components/shared/SearchInput.tsx`)

Debounced search input with search icon and clear button.

**Props:**
- `value: string`
- `onChange: (value: string) => void`
- `placeholder?: string`
- `debounceMs?: number` — default 300ms

**shadcn/ui used:** `Input`
**Icons:** `Search`, `X` from lucide-react

### StatusBadge (`components/shared/StatusBadge.tsx`)

Colored badge for displaying entity statuses with consistent color mapping.

**Props:**
- `status: string` — the status key (e.g., `'active'`, `'pending'`, `'rejected'`)
- `variant?: 'default' | 'outline'`
- `colorMap?: Record<string, string>` — override default color mapping

**Color mapping defaults:**
- `active`, `approved`, `present`, `open` → green
- `inactive`, `rejected`, `absent`, `closed` → red
- `pending`, `probation`, `late`, `draft` → yellow/amber
- `on_leave` → blue

**shadcn/ui used:** `Badge`

### ConfirmDialog (`components/shared/ConfirmDialog.tsx`)

Reusable confirmation modal for destructive or important actions.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`
- `title: string`
- `description: string`
- `confirmLabel?: string` — default `t('common.confirm')`
- `cancelLabel?: string` — default `t('common.cancel')`
- `variant?: 'default' | 'destructive'` — controls confirm button color
- `onConfirm: () => void`
- `isLoading?: boolean` — disables buttons and shows spinner on confirm
- `children?: ReactNode` — optional extra content (e.g., textarea for rejection notes)

**shadcn/ui used:** `AlertDialog`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogAction`, `AlertDialogCancel`

### LoadingSpinner (`components/shared/LoadingSpinner.tsx`)

Centered spinner for loading states, usable as full-page or inline.

**Props:**
- `size?: 'sm' | 'md' | 'lg'` — default `'md'`
- `fullPage?: boolean` — centers vertically in viewport when true

### EmptyState (`components/shared/EmptyState.tsx`)

Placeholder display when a list or table has no data.

**Props:**
- `icon?: LucideIcon` — optional illustration icon
- `title: string`
- `description?: string`
- `action?: { label: string; onClick: () => void }` — optional CTA button

**shadcn/ui used:** `Button`

---

## API Consumption (endpoints used)

This module creates the API client infrastructure but does not call any specific endpoints. The client is configured to call:

- **Base URL:** `NEXT_PUBLIC_API_URL` environment variable (e.g., `http://localhost:3001/api/v1`)
- **Token refresh:** `POST /api/v1/auth/refresh` — called automatically on 401 response

### API Client (`lib/api/client.ts`)

```ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1'

// Reads the lang attribute set by <html lang={locale}> in the locale layout.
// Falls back to 'en' when running outside browser context (e.g., tests).
function getLocale(): string {
  return (typeof document !== 'undefined' ? document.documentElement.lang : null) ?? 'en'
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Accept-Language': getLocale(),
      ...options.headers,
    },
  })

  if (res.status === 401) {
    // Attempt token refresh
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })

    if (refreshRes.ok) {
      // Retry original request with new access token
      const retryRes = await fetch(`${API_BASE}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Accept-Language': getLocale(),
          ...options.headers,
        },
      })
      if (retryRes.ok) {
        return retryRes.json()
      }
    }

    // Refresh failed — redirect to login
    const isPortal = typeof window !== 'undefined' && window.location.pathname.includes('/portal')
    if (typeof window !== 'undefined') {
      window.location.href = isPortal ? '/portal/login' : '/login'
    }
    throw new Error('Unauthenticated')
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: 'Request failed' }))
    throw new ApiError(res.status, error.message, error.errors)
  }

  return res.json()
}
```

---

## Middleware Logic (`middleware.ts`)

```ts
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const localeMatch = pathname.match(/^\/(en|ar)/)
  const locale = localeMatch ? localeMatch[1] : 'en'
  const pathWithoutLocale = localeMatch ? pathname.slice(locale.length + 1) : pathname
  const isPortal = pathWithoutLocale.startsWith('/portal')

  if (isPortal) {
    const token = request.cookies.get('hrm_access_token')
    const isAuthPage = pathWithoutLocale.startsWith('/portal/login')
    if (!token && !isAuthPage) {
      return NextResponse.redirect(new URL(`/${locale}/portal/login`, request.url))
    }
    if (token && isAuthPage) {
      return NextResponse.redirect(new URL(`/${locale}/portal`, request.url))
    }
  } else {
    const token = request.cookies.get('hrm_access_token')
    const isAuthPage = pathWithoutLocale === '/login' || pathWithoutLocale.startsWith('/login')
    if (!token && !isAuthPage) {
      return NextResponse.redirect(new URL(`/${locale}/login`, request.url))
    }
    if (token && isAuthPage) {
      return NextResponse.redirect(new URL(`/${locale}`, request.url))
    }
  }

  return NextResponse.next()
}
```

Both dashboard and portal contexts share the same `hrm_access_token` cookie. The backend JWT payload includes the user type (admin vs employee) and the appropriate guard validates the context server-side.

---

## TanStack Query Provider

```tsx
'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useState } from 'react'

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  }))

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}
```

---

## i18n Setup

### `i18n/request.ts`

```ts
import { getRequestConfig } from 'next-intl/server'

export default getRequestConfig(async ({ locale }) => ({
  messages: (await import(`../messages/${locale}.json`)).default,
}))
```

### Root Locale Layout (`app/[locale]/layout.tsx`)

```tsx
<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
```

### Translation Keys Structure

Top-level namespaces: `common`, `nav`, `auth`, `validation`. Module-specific keys are added by each frontend module (M19-M23, M28+).

---

## Environment Variables (`.env.local`)

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_APP_NAME=HRM Platform
```

---

## Project Setup Commands

```bash
cd apps/web
npx create-next-app@latest . --typescript --tailwind --app --src-dir=false

# Core dependencies
pnpm add @tanstack/react-query @tanstack/react-table
pnpm add react-hook-form zod @hookform/resolvers
pnpm add next-intl
pnpm add recharts
pnpm add lucide-react

# shadcn/ui
npx shadcn@latest init

# Install base shadcn primitives
npx shadcn@latest add button input select table badge card dialog alert-dialog dropdown-menu sheet separator skeleton tabs tooltip avatar label textarea checkbox radio-group switch popover calendar command scroll-area

# Dev dependencies
pnpm add -D @tanstack/react-query-devtools
```

---

## Files to Create

```
apps/web/
├── app/
│   ├── layout.tsx                        # Root layout (font loading, metadata)
│   └── [locale]/
│       └── layout.tsx                    # IntlProvider + html dir/lang + QueryProvider
├── components/
│   ├── ui/                               # shadcn/ui primitives (auto-generated)
│   └── shared/
│       ├── DataTable.tsx
│       ├── Pagination.tsx
│       ├── SearchInput.tsx
│       ├── StatusBadge.tsx
│       ├── ConfirmDialog.tsx
│       ├── LoadingSpinner.tsx
│       └── EmptyState.tsx
├── lib/
│   ├── api/
│   │   └── client.ts                     # Base fetch wrapper with refresh logic
│   └── utils/
│       ├── date.ts                       # Date formatting helpers (Intl.DateTimeFormat)
│       ├── format.ts                     # Number / currency formatting
│       └── cn.ts                         # clsx + twMerge utility
├── messages/
│   ├── en.json                           # English translations
│   └── ar.json                           # Arabic translations
├── i18n/
│   └── request.ts                        # next-intl config
├── middleware.ts                          # Auth guard for both contexts
├── tailwind.config.ts                    # Tailwind with RTL support
├── next.config.ts                        # Next.js config with next-intl plugin
└── .env.local                            # Environment variables

packages/types/
├── src/
│   ├── models/
│   │   ├── employee.ts
│   │   ├── attendance.ts
│   │   ├── request.ts
│   │   ├── department.ts
│   │   ├── position.ts
│   │   ├── job.ts
│   │   ├── asset.ts
│   │   └── document.ts
│   ├── api/
│   │   ├── responses.ts                  # DataResponse<T>, PaginatedResponse<T>, ApiError
│   │   └── pagination.ts                 # PaginationParams, SortParams
│   └── index.ts                          # Barrel export
├── package.json
└── tsconfig.json
```

---

## Acceptance Criteria

- [ ] `pnpm dev` starts the Next.js dev server without errors on port 3000
- [ ] Root layout renders with correct `lang` and `dir` attributes based on locale
- [ ] Navigating to `/en/...` renders English; `/ar/...` renders Arabic with RTL direction
- [ ] RTL works correctly for Arabic locale (text direction, spacing, layout mirroring)
- [ ] Zero instances of `ml-`, `mr-`, `pl-`, `pr-` in any component — all logical properties (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] Middleware redirects unauthenticated users to `/[locale]/login` for dashboard routes
- [ ] Middleware redirects unauthenticated users to `/[locale]/portal/login` for portal routes
- [ ] Authenticated users accessing login pages are redirected to the appropriate home page
- [ ] Auth check uses `hrm_access_token` cookie (not `hrm_admin_token` or `hrm_employee_token`)
- [ ] TanStack Query provider wraps all client components with devtools in development
- [ ] `apiFetch` sends cookies via `credentials: 'include'`
- [ ] `apiFetch` automatically attempts token refresh on 401 before redirecting to login
- [ ] `apiFetch` sends `Accept-Language` header matching current locale
- [ ] API success/error toasts render in the user's locale (verified by switching to `ar` and confirming a sample API call returns Arabic `message` text)
- [ ] Both `messages/en.json` AND `messages/ar.json` exist and have the same key set; CI fails if a key is missing in either
- [ ] `DataTable` renders with sorting, pagination, and loading skeleton states
- [ ] `Pagination` displays page controls with configurable page sizes
- [ ] `SearchInput` debounces input by 300ms before calling onChange
- [ ] `StatusBadge` renders correct colors for all status variants
- [ ] `ConfirmDialog` supports default and destructive variants with loading state
- [ ] `LoadingSpinner` renders centered at both inline and full-page sizes
- [ ] `EmptyState` renders icon, title, description, and optional action button
- [ ] `packages/types` compiles and exports all base model types and API response wrappers
- [ ] All visible strings come from translation files — no hardcoded English text in components
- [ ] `NEXT_PUBLIC_API_URL` environment variable is used as the API base URL
- [ ] Inter font loads for Latin text; Noto Sans Arabic loads for Arabic locale

---

## Implementation Notes

- Use `next/font/google` to load Inter and Noto Sans Arabic with `display: 'swap'`.
- The `cn()` utility combines `clsx` and `tailwind-merge` — install both: `pnpm add clsx tailwind-merge`.
- TanStack Table column definitions should use `createColumnHelper<T>()` for type safety.
- The `DataTable` should support both client-side and server-side pagination via the `manualPagination` prop from TanStack Table.
- All shadcn/ui components are RTL-compatible when logical CSS properties are used consistently.
- The `ApiError` class in `lib/api/client.ts` should include `status`, `message`, and optional `errors` (field-level validation errors) for form error mapping.
- Date utilities should use `Intl.DateTimeFormat` with locale awareness, not `moment` or `dayjs`.

---

## Log

| Date | Event | Notes |
|---|---|---|
