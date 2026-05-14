# Research: M018 — Next.js Project Setup & Shared Infrastructure

**Phase**: 0 | **Date**: 2026-04-29 | **Plan**: [plan.md](./plan.md)

---

## 1. Tailwind CSS v4 + Next.js 15 + shadcn/ui

**Decision**: Use Tailwind CSS v4 with `@tailwindcss/postcss` and CSS-first configuration.

**Rationale**: Next.js 15 has first-class Tailwind v4 support. shadcn/ui `@latest` officially supports Tailwind v4 as of early 2025. The CSS-first approach removes the need for a `tailwind.config.ts` and aligns with the spec's explicit "Tailwind CSS 4 configuration" requirement (clarified in Session 2026-04-29).

**Setup pattern:**
```
postcss.config.mjs       → { plugins: { '@tailwindcss/postcss': {} } }
app/globals.css          → @import "tailwindcss";
                           + CSS variables for shadcn/ui theme
                           (:root { --background: ... } .dark { ... })
```

**shadcn/ui init flags (avoid interactive prompts):**
```bash
npx shadcn@latest init --defaults
# Then override components.json manually if needed:
# - style: "default"
# - rsc: true
# - tsx: true
# - tailwind.css: "app/globals.css"
# - aliases.components: "@/components"
# - aliases.utils: "@/lib/utils/cn"
```

**Alternatives considered**:
- Tailwind v3 — rejected per spec clarification (Session 2026-04-29, Q1)
- CSS Modules — not applicable; shadcn/ui requires Tailwind

---

## 2. next-intl App Router Setup (v3.x)

**Decision**: Use `next-intl` 3.x with `defineRouting`, `createMiddleware`, and `NextIntlClientProvider`.

**Rationale**: next-intl 3.x is designed specifically for Next.js 15 App Router. It handles locale detection, URL prefix routing (`/en/`, `/ar/`), message loading, and RTL support (via `<html dir>`).

**Key files and their roles:**

| File | Role |
|------|------|
| `i18n/routing.ts` | Defines locales + default locale via `defineRouting` |
| `i18n/request.ts` | Server-side `getRequestConfig` — loads messages JSON per locale |
| `middleware.ts` | Runs `createIntlMiddleware(routing)` for locale routing + custom auth guard |
| `app/[locale]/layout.tsx` | Wraps children with `NextIntlClientProvider` + passes `messages` |

**Server Component usage:**
```ts
import { getTranslations } from 'next-intl/server'
const t = await getTranslations('common')
```

**Client Component usage:**
```ts
'use client'
import { useTranslations } from 'next-intl'
const t = useTranslations('common')
```

**Locale resolution**: URL prefix `/en/` or `/ar/` is authoritative. `defineRouting` sets `defaultLocale: 'en'` so unlocalized paths redirect to `/en/`.

**Alternatives considered**:
- `react-i18next` — rejected; next-intl is built for App Router with RSC support
- Manual locale detection — rejected; next-intl handles edge cases (locale in cookie, header fallback)

---

## 3. TanStack Query v5 + TanStack Table v8

**Decision**: Use `@tanstack/react-query` v5 with `QueryClientProvider`; use `@tanstack/react-table` v8 with `createColumnHelper`.

**Rationale**: TanStack Query v5 has breaking changes from v4 (e.g., `useQuery` options restructure, `status` values changed). All v5 patterns must be used from the start. TanStack Table v8 provides `manualPagination` for server-driven pagination.

**QueryClient defaults:**
```ts
new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,   // 60 seconds
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
```

**QueryProvider pattern**: `'use client'` component wrapping `QueryClientProvider`. Uses `useState` to ensure a single client instance per component lifecycle. Includes `ReactQueryDevtools` in development only.

**TanStack Table DataTable pattern:**
```ts
const columnHelper = createColumnHelper<T>()
const table = useReactTable({
  data,
  columns,
  manualPagination: true,  // Server-side pagination
  pageCount,
  state: { pagination, sorting },
  onPaginationChange,
  onSortingChange,
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
})
```

**Alternatives considered**:
- React Query v4 — rejected; project ships new, should use latest
- SWR — rejected; TanStack Query is the CLAUDE.md standard

---

## 4. Auth Middleware Architecture

**Decision**: Compose next-intl's `createIntlMiddleware(routing)` with custom auth guard in a single `middleware.ts`.

**Rationale**: next-intl middleware handles locale detection and URL prefix routing; the auth guard handles cookie-based auth and path-based redirects. Auth guard runs first; if it produces a redirect, it returns early. Otherwise, it delegates to intl middleware.

**Middleware execution flow:**
```
Request → auth guard check →
  if portal path:
    no token + not auth page → redirect /[locale]/portal/login
    token + auth page       → redirect /[locale]/portal
  else (dashboard path):
    no token + not auth page → redirect /[locale]/login
    token + auth page       → redirect /[locale]
  → intlMiddleware(request)  (handles locale routing)
```

**Matcher config:**
```ts
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon\\.ico|uploads).*)'],
}
```

This excludes Next.js internals, static assets, and the uploads directory used by the backend's local storage driver.

---

## 5. API Client Design

**Decision**: Browser-only `apiFetch<T>()` with `credentials: 'include'`, `Accept-Language` from `document.documentElement.lang`, and automatic 401 → refresh → retry logic.

**`getLocale()` implementation** (clarified in Session 2026-04-29, Q2):
```ts
function getLocale(): string {
  return (typeof document !== 'undefined' ? document.documentElement.lang : null) ?? 'en'
}
```

**401 retry behavior**: If refresh succeeds but the retry request also fails (non-ok), the code falls through to the redirect block — this is intentional for M018. Any subsequent non-401 error after a successful refresh means a terminal auth state, and redirecting to login is the safe default. Non-401 errors on the first attempt are thrown as `ApiError` without redirect.

**`ApiError` class:**
```ts
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: Record<string, string[]>
  ) {
    super(message)
    this.name = 'ApiError'
  }
}
```

**Server Components**: `apiFetch` is browser-only. Server Components calling the API directly (M19+) will use `fetch()` with `next/headers`'s `cookies()` for cookie forwarding — that pattern is out of M018's scope.

---

## 6. packages/types — Current State

**Decision**: No structural changes needed. All 20+ type files are already present and exported.

**Current exports confirmed:**
- `ApiResponse<T>`, `ApiErrorResponse`, `PaginationMeta` — `api-response.ts`
- `PaginatedResponse<T>` — `pagination.ts`
- `EmployeeResource`, `EmployeeListResource`, enums — `employee.ts`
- `DepartmentListItem`, `DepartmentResource` — `department.ts`
- `FileResource` — `file.ts`
- All M06–M17 types present

**Spec note**: The spec says "initialize packages/types" — in practice this means verifying completeness, not restructuring. The flat file layout (not `models/` subfolder) is what the backend imports use and should not be changed.

---

## 7. Font Loading

**Decision**: Load Inter (Latin) and Noto Sans Arabic (Arabic) via `next/font/google` in the locale layout.

```ts
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})
const notoArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-arabic',
  display: 'swap',
})
```

Apply both font variables to `<html>` element's `className`. CSS can then use `var(--font-inter)` for Latin and `var(--font-arabic)` for Arabic text. Tailwind's `font-sans` can be overridden in the CSS layer to switch between fonts based on `[dir="rtl"]`.

**Alternatives considered**:
- Local fonts — more control over serving, but next/font/google gives automatic optimization and subsetting
- Single font for both — rejected; Arabic requires a proper Arabic font for correct rendering
