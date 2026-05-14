# Contract: Shared UI Components (`components/shared/`)

**Module**: M018 | **Date**: 2026-04-29

---

## Component Contracts

All shared components:
- Are `'use client'` (browser-rendered, interactive)
- Use `useTranslations('common')` from `next-intl` — **no hardcoded English strings**
- Use Tailwind logical CSS properties only (`ms-`, `me-`, `ps-`, `pe-` — never `ml-`, `mr-`, `pl-`, `pr-`)
- Are RTL-compatible (tested with `dir="rtl"`)

---

### DataTable

**File**: `components/shared/DataTable.tsx`

Generic TanStack Table wrapper with server-side sorting and pagination.

```ts
interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  pageCount?: number
  pageIndex?: number         // 0-based, default 0
  pageSize?: number          // default 10
  onPaginationChange?: (p: PaginationState) => void
  onSortingChange?: (s: SortingState) => void
  isLoading?: boolean        // Shows skeleton rows
  emptyMessage?: string      // Overrides t('common.no_results')
}
```

**Downstream usage**: Every list page (M19 employees, M20 departments, etc.) uses `DataTable` + `Pagination` together.

---

### Pagination

**File**: `components/shared/Pagination.tsx`

Page controls for `DataTable`. Always used together with `DataTable`.

```ts
interface PaginationProps {
  pageIndex: number
  pageCount: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  pageSizeOptions?: number[]    // default [10, 20, 50]
}
```

---

### SearchInput

**File**: `components/shared/SearchInput.tsx`

Debounced text input with search icon and clear button.

```ts
interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  debounceMs?: number           // default 300ms
}
```

**Behavior**: Internal `useState` tracks the raw input; `useEffect` fires `onChange` after `debounceMs` of inactivity. The clear button (`X` icon) calls `onChange('')` immediately (no debounce).

---

### StatusBadge

**File**: `components/shared/StatusBadge.tsx`

Colored badge for entity status display. Status value is **not** translated by this component — the parent must pass a translated status label if needed.

```ts
interface StatusBadgeProps {
  status: string
  variant?: 'default' | 'outline'
  colorMap?: Record<string, string>    // Merged with defaults
}
```

**Default color map** (CSS class values via shadcn/ui Badge):

| Status keys | Tailwind color |
|-------------|---------------|
| `active`, `approved`, `present`, `open` | green variant |
| `inactive`, `rejected`, `absent`, `closed` | red/destructive variant |
| `pending`, `probation`, `late`, `draft` | amber/warning variant |
| `on_leave` | blue/secondary variant |
| (unrecognized) | default gray |

---

### ConfirmDialog

**File**: `components/shared/ConfirmDialog.tsx`

Alert dialog for destructive/important actions.

```ts
interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string         // default t('common.confirm')
  cancelLabel?: string          // default t('common.cancel')
  variant?: 'default' | 'destructive'
  onConfirm: () => void
  isLoading?: boolean           // Disables both buttons; shows spinner on confirm
  children?: ReactNode          // Slot for additional content (e.g., rejection textarea)
}
```

**Behavior**: When `isLoading=true`, both buttons are disabled and the confirm button shows `LoadingSpinner`. Dialog cannot be closed while loading.

---

### LoadingSpinner

**File**: `components/shared/LoadingSpinner.tsx`

Simple animated spinner. No external dependencies beyond Tailwind.

```ts
interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'    // 16px / 24px / 32px
  fullPage?: boolean             // Centers vertically + horizontally in viewport
}
```

---

### EmptyState

**File**: `components/shared/EmptyState.tsx`

Placeholder when a list or table has no data.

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

**Behavior**: `action` renders a `Button` (shadcn/ui). Icon is rendered at a fixed size (48px) in muted color. Title and description are caller-provided translated strings.
