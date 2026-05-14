# Architecture & Layering

**Scope**: Next.js 15 with the App Router. React Server Components (RSC) by default; opt into client components explicitly.

---

## Folder Structure

```
apps/web/
  app/
    [locale]/
      (auth)/login/          # HR admin login
      (dashboard)/           # HR admin routes
        layout.tsx
      portal/
        (auth)/login/        # Employee login
        (portal)/            # Employee routes
          layout.tsx
      layout.tsx             # locale-aware root layout (sets dir="rtl|ltr")
    globals.css

  components/
    ui/                      # shadcn/ui primitives
    shared/                  # DataTable, StatusBadge, ConfirmDialog, Pagination, …
    dashboard/               # HR admin-specific components
    portal/                  # Employee portal-specific components
    providers/               # QueryProvider, etc.

  lib/
    api/client.ts            # apiFetch wrapper
    utils.ts                 # cn()
    date.ts                  # formatDate, formatDateTime
    format.ts                # formatCurrency, formatNumber

  i18n/
    routing.ts
    request.ts
    navigation.ts  # createNavigation(routing) — locale-aware Link, useRouter, usePathname

  messages/
    en.json
    ar.json

  hooks/                     # reusable hooks (one concern per hook)
  stores/                    # zustand stores (one file per domain)
```

---

## App Router — RSC vs Client Components

**Default to Server Components.** Only mark a file `'use client'` when it genuinely needs:

- React state or effects (`useState`, `useEffect`, `useReducer`)
- Browser-only APIs (`window`, `localStorage`, `IntersectionObserver`)
- Event handlers on interactive elements (`onClick`, `onChange`)
- A third-party client-only library (charts, maps, rich editors)
- Zustand store subscription

### Composition Rule

A server component can render a client component. A client component **cannot** render a server component directly, but it **can** accept one as a `children` / slot prop:

```tsx
// components/ui/Drawer.tsx  ('use client')
export function Drawer({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? <div>{children}</div> : null;
}

// app/[locale]/(dashboard)/employees/page.tsx  (server)
export default async function EmployeesPage() {
  const employees = await fetchEmployees();
  return <Drawer><EmployeeList employees={employees} /></Drawer>;
}
```

---

## Data Fetching

- **Server components** — `await apiFetch(path, {}, locale)` directly in the component. Pass locale explicitly (no DOM access on server).
- **Client components** — call `apiFetch` via a TanStack Query hook. Never `useEffect` for initial data.
- **Mutations** — always client-side via a hook, handle errors, surface via toast.

---

## Naming Conventions

- **Files** — `PascalCase` for components, `camelCase` for hooks/utils, `kebab-case` for routes.
- **Components** — named exports for shared/ui; default exports for page/layout files only.
- **Hooks** — always `useSomething`. One concern per hook.
- **Stores** — `useSomethingStore` (Zustand), one file per domain.

---

## TypeScript Rules

- `strict: true`. No `any`, no `@ts-ignore` without an explanatory comment.
- Prefer `type` for data shapes, `interface` for extensible contracts / component props.
- Never widen literal unions to `string` — `type Status = 'active' | 'inactive'` beats `string`.
- Shared API types live in `packages/types/` and are imported from `@hrm/types`.

---

## Performance Defaults

- **Images** — always `next/image`.
- **Fonts** — `next/font/google`. Load Arabic + Latin subsets together for LCP.
- **Code splitting** — `dynamic(() => import('…'), { ssr: false })` for heavy client-only libs.
- **RSC first** — any component that doesn't need state stays a server component.
- **No `useEffect` for data fetching** on page load — use a server component or TanStack Query.
