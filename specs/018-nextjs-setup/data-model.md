# Data Model: M018 — Next.js Project Setup & Shared Infrastructure

**Phase**: 1 | **Date**: 2026-04-29 | **Plan**: [plan.md](./plan.md)

---

## Overview

M018 is a **frontend infrastructure module** — it creates zero new database tables or Prisma models. All backend models are owned by M01–M17. This document describes the **frontend data structures** defined in this module: TypeScript interfaces for the API client, component props, and translation shape.

---

## 1. API Client Types (`lib/api/client.ts`)

### `ApiError`

Custom error class thrown by `apiFetch` on non-2xx responses (excluding 401 which triggers the refresh flow).

```ts
class ApiError extends Error {
  name: 'ApiError'
  status: number                          // HTTP status code (400, 403, 404, 409, 422, 500)
  message: string                         // Translated message string from API response body
  errors?: Record<string, string[]>       // Field-level validation errors (422 only)
}
```

**Relationships**: Consumed by all TanStack Query `onError` handlers in downstream modules (M19+). `errors` maps to React Hook Form `setError()` for field-level display.

### `apiFetch<T>()` signature

```ts
async function apiFetch<T>(
  path: string,           // Relative path (e.g., '/admin/employees')
  options?: RequestInit   // Standard fetch options (method, body, headers, etc.)
): Promise<T>
```

**Return type `T`**: Callers pass the full API wrapper type, e.g., `ApiResponse<EmployeeResource[]>` from `@hrm/types`.

---

## 2. Shared Component Prop Interfaces

### `DataTable<TData, TValue>`

```ts
interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]     // TanStack Table column definitions
  data: TData[]                           // Row data
  pageCount?: number                      // Total pages (server-side pagination)
  pageIndex?: number                      // Current page, 0-based (default: 0)
  pageSize?: number                       // Rows per page (default: 10)
  onPaginationChange?: (p: PaginationState) => void
  onSortingChange?: (s: SortingState) => void
  isLoading?: boolean                     // Show skeleton rows when true
  emptyMessage?: string                   // Override default empty text
}
```

### `Pagination`

```ts
interface PaginationProps {
  pageIndex: number                       // Current page, 0-based
  pageCount: number                       // Total pages
  pageSize: number                        // Rows per page
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  pageSizeOptions?: number[]              // Default: [10, 20, 50]
}
```

### `SearchInput`

```ts
interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  debounceMs?: number                     // Default: 300
}
```

### `StatusBadge`

```ts
interface StatusBadgeProps {
  status: string                          // e.g., 'active', 'pending', 'rejected'
  variant?: 'default' | 'outline'
  colorMap?: Record<string, string>       // Override default color mapping
}
```

**Default color mapping:**

| Status values | Color |
|---------------|-------|
| `active`, `approved`, `present`, `open` | green |
| `inactive`, `rejected`, `absent`, `closed` | red |
| `pending`, `probation`, `late`, `draft` | amber |
| `on_leave` | blue |

### `ConfirmDialog`

```ts
interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string                   // Default: t('common.confirm')
  cancelLabel?: string                    // Default: t('common.cancel')
  variant?: 'default' | 'destructive'    // Controls confirm button color
  onConfirm: () => void
  isLoading?: boolean                     // Disables buttons, shows spinner
  children?: ReactNode                    // Optional extra content (e.g., rejection notes textarea)
}
```

### `LoadingSpinner`

```ts
interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'             // Default: 'md'
  fullPage?: boolean                      // Centers vertically in viewport (default: false)
}
```

### `EmptyState`

```ts
interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: {
    label: string
    onClick: () => void
  }
}
```

---

## 3. Translation Shape (`messages/en.json` + `messages/ar.json`)

Both files MUST have identical key sets. M018 seeds the following namespaces:

```json
{
  "common": {
    "confirm": "string",
    "cancel": "string",
    "delete": "string",
    "loading": "string",
    "search": "string",
    "clear": "string",
    "no_results": "string",
    "rows_per_page": "string",
    "previous": "string",
    "next": "string",
    "empty_state_title": "string",
    "empty_state_description": "string"
  },
  "nav": {},
  "auth": {
    "login": "string",
    "logout": "string",
    "email": "string",
    "password": "string"
  },
  "validation": {
    "required": "string",
    "invalid_email": "string"
  }
}
```

**Extension pattern**: Downstream modules (M19+) add their keys to their own namespace under the same JSON files. Example: `M19` adds `"dashboard": { "title": "...", "welcome": "..." }`.

---

## 4. Re-used Types from `packages/types`

The following types are **imported, not created**, by M018:

| Type | Source | Used in |
|------|--------|---------|
| `ApiResponse<T>` | `@hrm/types` | `apiFetch` return type documentation |
| `PaginationMeta` | `@hrm/types` | `Pagination` component |
| `PaginatedResponse<T>` | `@hrm/types` | `DataTable` + `Pagination` |
| `ApiErrorResponse` | `@hrm/types` | `ApiError` alignment |
| All domain types | `@hrm/types` | Available for downstream modules via re-export |

---

## 5. Environment Variables

| Variable | Type | Example | Required |
|----------|------|---------|----------|
| `NEXT_PUBLIC_API_URL` | `string` | `http://localhost:3001/api/v1` | Yes |
| `NEXT_PUBLIC_APP_NAME` | `string` | `HRM Platform` | No (cosmetic) |
