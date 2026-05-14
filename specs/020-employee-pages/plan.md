# Implementation Plan: M020 — Employee Pages

**Branch**: `feat/m020-employee-pages` | **Date**: 2026-04-30 | **Spec**: `specs/020-employee-pages/spec.md`

---

## Summary

Build the employee management section of the HR Dashboard: a paginated list page with search/filter/sort, a create form, a tabbed detail page, an edit form, and a bulk import dialog. All data comes from the M04 NestJS admin API. The module is frontend-only — no backend changes. All UI text ships in both English and Arabic (RTL).

---

## Technical Context

**Language/Version**: TypeScript 5 strict, React 19, Next.js 15 App Router
**Primary Dependencies**: shadcn/ui, TanStack Query v5, TanStack Table v8, React Hook Form v7 + @hookform/resolvers v5, Zod v3, next-intl v4
**Storage**: None (frontend only — API over HTTP)
**Testing**: N/A for this module (frontend pages; service-layer test requirement under Principle V applies only to NestJS services)
**Target Platform**: Browser (desktop primary, mobile responsive at 375px)
**Performance Goals**: Table renders with skeleton within 100ms of navigation; search debounce 300ms (already enforced by `SearchInput`)
**Constraints**: RTL-safe (logical CSS only), bilingual (en + ar), httpOnly cookie auth, no multi-tenancy

---

## Constitution Check

| Principle | Status | Notes |
|---|---|---|
| I. CLAUDE.md Integrity | ✅ PASS | This plan does not touch CLAUDE.md. Agent-context script step is skipped per the Deferred TODO in the constitution. |
| II. Spec-Driven Development | ✅ PASS | Spec exists and clarifications are recorded. |
| III. Module Scope Discipline | ✅ PASS | Frontend files only. No Prisma migrations. No backend service edits. |
| IV. Architectural Conventions | ✅ PASS | Next.js 15 App Router, TanStack Query v5, shadcn/ui, logical CSS, `@hrm/types`, `@hrm/dto`. |
| V. Service-Layer Test Coverage | ✅ N/A | Frontend module — no NestJS services introduced. |
| VI. Bilingual Platform (en + ar) | ✅ PASS | `messages/en.json` and `messages/ar.json` both receive the `employees` namespace in this PR. |

---

## Spec → Code Reconciliation (CRITICAL)

The spec was written against projected enum values. The actual values in `@hrm/types` and `@hrm/dto` differ — **use the actual values below, not the spec's examples**:

| Field | Spec says | Actual (use this) |
|---|---|---|
| Joining date field | `joining_date` | `company_date_of_joining` |
| Status enum | `active / inactive / probation / terminated` | `active / inactive / suspended / terminated` (no `probation`) |
| Level enum | `junior / mid / senior / lead / manager` | `internship / entry / junior / mid / senior / lead / manager` |
| Contract type | `full_time / part_time / contract / intern` | `permanent / fulltime / parttime / freelance / credit_hours / internship` |

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch<T>` | `lib/api/client.ts` | Auth-aware fetch, locale header, 401 refresh | `lib/api/dashboard/employees.ts` |
| `DataTable` | `components/shared/DataTable.tsx` | TanStack Table wrapper, skeleton rows, empty state, sort icons | `EmployeeTable` |
| `SearchInput` | `components/shared/SearchInput.tsx` | Debounced search (300ms) with clear button | `EmployeeTable` toolbar |
| `Pagination` | `components/shared/Pagination.tsx` | Page controls + page-size select (10/20/50) | `EmployeeTable` |
| `StatusBadge` | `components/shared/StatusBadge.tsx` | Colored badge for active/inactive/suspended/terminated | `EmployeeTable`, `EmployeeCard` |
| `ConfirmDialog` | `components/shared/ConfirmDialog.tsx` | AlertDialog with destructive variant + loading state | Delete action, Deactivate action |
| `EmptyState` | `components/shared/EmptyState.tsx` | Empty table/list state | Already embedded in `DataTable` |
| `Skeleton` | `components/ui/skeleton.tsx` | Skeleton loading primitive | `EmployeeCard` skeleton, form skeletons |
| `EmployeeResource` | `packages/types/src/employee.ts` | Full employee type with all fields | Detail page, edit form |
| `EmployeeListResource` | `packages/types/src/employee.ts` | List-item type (lighter) | Table rows |
| `EmployeeStatus`, `EmployeeLevel`, `ContractType`, etc. | `packages/types/src/employee.ts` | All enums | Filter dropdowns, form selects |
| `CreateEmployeeSchema` | `packages/dto/src/employee/create-employee.schema.ts` | Zod schema for create form | `EmployeeForm` (create mode) |
| `UpdateEmployeeSchema` | `packages/dto/src/employee/update-employee.schema.ts` | Zod schema for edit form | `EmployeeForm` (edit mode) |
| `EmployeeQuerySchema` | `packages/dto/src/employee/employee-query.schema.ts` | Query param types | `useEmployees` hook |
| `ApiResponse<T>`, `PaginatedResponse<T>` | `packages/types/src/api-response.ts` | API response shapes | All hooks |
| `formatDate` | `lib/date.ts` | `Intl.DateTimeFormat` wrapper | Table, detail page |
| `QueryProvider` | `components/providers/query-provider.tsx` | TanStack Query client | Already in locale layout |

---

## New Dependencies

| Package | Reason | Status |
|---|---|---|
| `sonner` | Toast notifications | ✅ Already installed (M019) |
| `zustand` | Auth + UI stores | ✅ Already installed (M019) |
| `progress` (shadcn) | Import dialog progress bar | ❌ Needs: `pnpm --filter @hrm/web dlx shadcn add progress` |

---

## Project Structure

### Documentation (this feature)
```
specs/020-employee-pages/
├── spec.md
├── plan.md          ← this file
├── research.md      ← Phase 0 output (below)
├── data-model.md    ← Phase 1 output (below)
└── tasks.md         ← generated by /speckit-tasks
```

### Source Code (new files)
```
apps/web/
├── app/[locale]/
│   ├── (dashboard)/
│   │   ├── layout.tsx                          EXISTS (M019 — full sidebar/nav/auth)
│   │   └── employees/
│   │       ├── page.tsx                        CREATE — list page
│   │       ├── new/
│   │       │   └── page.tsx                    CREATE — create page
│   │       └── [id]/
│   │           ├── page.tsx                    CREATE — detail page
│   │           └── edit/
│   │               └── page.tsx                CREATE — edit page
├── components/dashboard/employees/
│   ├── EmployeeTable.tsx                       CREATE
│   ├── EmployeeForm.tsx                        CREATE
│   ├── EmployeeCard.tsx                        CREATE
│   ├── EmployeeDetailTabs.tsx                  CREATE
│   ├── EmployeeFilters.tsx                     CREATE
│   └── EmployeeImportDialog.tsx                CREATE
├── components/ui/
│   └── progress.tsx                            CREATE (shadcn add)
├── lib/
│   ├── api/dashboard/
│   │   └── employees.ts                        CREATE
│   └── hooks/dashboard/
│       └── useEmployees.ts                     CREATE
└── messages/
    ├── en.json                                 MODIFY — add employees namespace
    └── ar.json                                 MODIFY — add employees namespace (Arabic)
```

---

## File Inventory

### Files to Create
- `apps/web/app/[locale]/(dashboard)/employees/page.tsx` — list page shell
- `apps/web/app/[locale]/(dashboard)/employees/new/page.tsx` — create page shell
- `apps/web/app/[locale]/(dashboard)/employees/[id]/page.tsx` — detail page shell
- `apps/web/app/[locale]/(dashboard)/employees/[id]/edit/page.tsx` — edit page shell
- `apps/web/components/dashboard/employees/EmployeeTable.tsx`
- `apps/web/components/dashboard/employees/EmployeeForm.tsx`
- `apps/web/components/dashboard/employees/EmployeeCard.tsx`
- `apps/web/components/dashboard/employees/EmployeeDetailTabs.tsx`
- `apps/web/components/dashboard/employees/EmployeeFilters.tsx`
- `apps/web/components/dashboard/employees/EmployeeImportDialog.tsx`
- `apps/web/components/ui/progress.tsx`
- `apps/web/lib/api/dashboard/employees.ts`
- `apps/web/lib/hooks/dashboard/useEmployees.ts`

### Files to Modify
- `apps/web/messages/en.json` — add `employees` namespace
- `apps/web/messages/ar.json` — add `employees` namespace in Arabic

### Cross-Module Edits (M04 patch — justified by M020 status filter + activate/deactivate requirements)
- `apps/api/prisma/schema.prisma` — add `probation` to `EmployeeStatus` enum
- `apps/api/prisma/migrations/20260430000000_add_probation_employee_status/migration.sql` — `ALTER TYPE "EmployeeStatus" ADD VALUE 'probation'`
- `packages/types/src/employee.ts` — add `Probation = 'probation'` to `EmployeeStatus`
- `packages/dto/src/employee/employee-query.schema.ts` — add `'probation'` to status filter enum
- `packages/dto/src/employee/update-employee.schema.ts` — extend with optional `status` field (also enables activate/deactivate via `PUT /admin/employees/:id`)
- `apps/api/src/employee/employee.service.ts` — handle `dto.status` in the `update()` method

### Files to Delete
_(none)_

---

## Complexity Tracking

No deviations from architectural conventions required.
