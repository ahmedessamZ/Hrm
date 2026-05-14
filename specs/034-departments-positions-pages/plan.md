# Implementation Plan: Departments & Positions Pages (M035)

**Branch**: `035-departments-positions-pages` | **Date**: 2026-05-10 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/035-departments-positions-pages/spec.md`

> The "M035" label in `docs/STATUS.md` is the dependency-order semantic name; the directory `035-...` is the creation-order ID required by speckit's `NNN-` convention.

## Summary

Add HR-admin UI for managing the company's organizational structure: departments and positions. The M005 backend has been complete since 2026-04-19 but no frontend consumes its CRUD endpoints — HR admins cannot create or edit departments/positions today. This module ships two pages (`/departments` flat table, `/positions` department-grouped list), modal-dialog create/edit for both entities, and pre-checked Delete actions that disable when references exist (employees, child departments, positions). All data flows through the existing `apiFetch` client and TanStack Query patterns established in M020/M022. Bilingual `en` + `ar` parity is enforced under Constitution Principle VI.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies**: Next.js 15 App Router, React 19 RSC + client components, shadcn/ui (already installed primitives — no new shadcn additions), Tailwind CSS, TanStack Query v5, react-hook-form, `@hookform/resolvers/zod`, Zod (via `@hrm/dto`), next-intl, Zustand (`useUIStore` for toasts only — no new store), lucide-react (icons)
**Storage**: N/A — this module is frontend-only and consumes the M005 NestJS API (`/api/v1/admin/departments`, `/api/v1/admin/positions`). No Prisma changes, no migrations.
**Testing**: Frontend unit/E2E tests deferred to M032 (matches M020/M021/M022/M023/M024). No `apps/web` Vitest infra exists yet — adding it is out of scope. Manual acceptance against the spec's acceptance criteria covers verification for this PR.
**Target Platform**: Modern evergreen browsers (Chromium, Firefox, Safari) on desktop and mobile (375px+). RTL support is first-class.
**Project Type**: Web application (frontend-only feature). Source tree is `apps/web/` — no `src/` wrapper.
**Performance Goals**: <200ms perceived navigation, 300ms debounce on search input, optimistic updates for activate/deactivate (rollback on error). Department list typically <50 rows; position list typically <500 rows; UI is built for those sizes (with Load More for the rare >100 case).
**Constraints**: Bilingual `en` + `ar` mandatory (Constitution VI), logical CSS properties only (no `ml-/mr-/pl-/pr-`), httpOnly-cookie auth (no localStorage tokens), `Accept-Language` forwarded on every request (handled by shared `apiFetch`), all responses use the global response envelope (`{ status, message, data, meta? }`).
**Scale/Scope**: One company per deployment (PaaS — no multi-tenancy). Typical org size <50 departments and <500 positions; design accommodates up to 200 departments via pagination and 1000 positions via Load More.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| # | Principle | Pre-Phase-0 status | Notes |
|---|-----------|--------------------|-------|
| I | CLAUDE.md Integrity | ✅ PASS | This module makes ZERO edits to `CLAUDE.md` or `apps/web/CLAUDE.md`. Per the constitution's deferred TODO, the `/speckit-plan` workflow's `update-agent-context.sh` step is **skipped** for this run (it would append to CLAUDE.md, violating Principle I). If a future governance PR resolves the deferred TODO, that supersedes this note. |
| II | Spec-Driven Development | ✅ PASS | Spec exists at `specs/035-departments-positions-pages/spec.md` with full Clarifications session (2026-05-10). Phase 0/1 artifacts produced by this plan. |
| III | Module Scope Discipline | ✅ PASS | Frontend-only feature. NO Prisma schema changes, NO migrations, NO backend code modified. Cross-module edit limited to: (a) `apps/web/components/dashboard/layout/nav-links.ts` (adding two nav entries — direct consequence of this feature's contract), (b) `apps/web/messages/{en,ar}.json` (adding new namespaces). Both listed under "Files to Modify" below. |
| IV | Architectural Conventions | ✅ PASS | Follows the established frontend patterns: `apiFetch` only (no raw `fetch`), `useUIStore.pushToast` for toasts (no direct sonner import), TanStack Query for server state, react-hook-form + Zod-from-`@hrm/dto` for forms, logical Tailwind utilities (`ms-/me-/ps-/pe-`), `Link/usePathname/useRouter` from `@/i18n/navigation`. shadcn primitives consumed unmodified. |
| V | Service-Layer Test Coverage | ✅ PASS (N/A scope) | This is a frontend feature with no Nest services. Backend M005 services already have Jest unit tests at `apps/api/src/department/tests/` and `apps/api/src/position/tests/`. Frontend tests deferred to M032. |
| VI | Bilingual Platform (en + ar) | ✅ PASS | Both `apps/web/messages/en.json` and `apps/web/messages/ar.json` are updated in the same PR with identical key sets under `departments` and `positions` namespaces. CSS uses logical properties throughout. The base `apiFetch` already forwards `Accept-Language` so server-translated `messageKey` responses arrive localized. RTL acceptance criteria are present in spec.md. |

**Result:** No violations. No entries needed in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/035-departments-positions-pages/
├── plan.md              # This file (/speckit-plan output)
├── research.md          # Phase 0 output — pattern decisions and reuse audit
├── data-model.md        # Phase 1 output — entity shapes (Department, Position)
├── quickstart.md        # Phase 1 output — manual smoke-test recipe
├── contracts/           # Phase 1 output — API contracts consumed (M005)
│   ├── departments.md   # Department endpoints, request/response shapes, error map
│   └── positions.md     # Position endpoints, request/response shapes, error map
├── spec.md              # Already exists — feature specification with Clarifications
└── tasks.md             # Will be created by /speckit-tasks (NOT this command)
```

### Source Code (repository root)

```text
apps/web/                                           # Next.js 15 frontend (no src/ wrapper)
├── app/[locale]/(dashboard)/
│   ├── departments/
│   │   └── page.tsx                                # NEW — Department list page (RSC + client list)
│   └── positions/
│       └── page.tsx                                # NEW — Position list page (RSC + client list)
├── components/
│   ├── dashboard/
│   │   ├── departments/                            # NEW directory
│   │   │   ├── DepartmentTable.tsx                 # NEW — TanStack Table
│   │   │   ├── DepartmentFormDialog.tsx           # NEW — Modal create/edit
│   │   │   ├── DepartmentFilters.tsx              # NEW — Toolbar (parent + status)
│   │   │   ├── DepartmentRowActions.tsx           # NEW — Dropdown menu w/ disabled-Delete tooltip
│   │   │   └── DepartmentsClient.tsx              # NEW — Client wrapper for the page (state + dialogs)
│   │   ├── positions/                              # NEW directory
│   │   │   ├── PositionList.tsx                    # NEW — Department-grouped list (Accordion)
│   │   │   ├── PositionFormDialog.tsx             # NEW — Modal create/edit
│   │   │   ├── PositionFilters.tsx                # NEW — Toolbar (department + status)
│   │   │   ├── PositionRowActions.tsx             # NEW — Dropdown menu w/ disabled-Delete tooltip
│   │   │   └── PositionsClient.tsx                # NEW — Client wrapper for the page
│   │   └── layout/nav-links.ts                     # MODIFY — Add `organization` group with Depts + Positions
│   ├── shared/                                     # REUSE — DataTable, ConfirmDialog, EmptyState, SearchInput, ComboboxField, StatusBadge, Pagination
│   └── ui/                                         # REUSE — Dialog, DropdownMenu, Select, Switch, Tooltip, Table, Input, Textarea, Label, Button, Popover, Command, Skeleton
├── lib/
│   ├── api/dashboard/
│   │   ├── departments.ts                          # NEW — list/get/create/update/delete + getDepartmentPositions
│   │   └── positions.ts                            # NEW — list/get/create/update/delete
│   └── hooks/dashboard/
│       ├── useDepartments.ts                      # NEW — TanStack Query hooks
│       └── usePositions.ts                        # NEW — TanStack Query hooks
└── messages/
    ├── en.json                                     # MODIFY — add `departments` + `positions` namespaces
    └── ar.json                                     # MODIFY — same key set, Arabic copy
```

**Structure Decision**: Single-app frontend feature inside the existing Next.js App Router project (`apps/web/`). All new code lives under `apps/web/app/[locale]/(dashboard)/`, `apps/web/components/dashboard/`, and `apps/web/lib/`, mirroring the M020 (Employee Pages) and M022 (Leave Request Pages) layouts. No new top-level packages. No `src/` directory — `apps/web/` does not use one (verified by `ls apps/web/`).

## Existing Code to Reuse

| Artifact | Path | Provides | Used by |
|----------|------|----------|---------|
| `apiFetch` | `apps/web/lib/api/client.ts` | Base HTTP wrapper — auth refresh, `Accept-Language`, error normalization, response-envelope unwrap | All new API client functions in `lib/api/dashboard/{departments,positions}.ts` |
| `serverApiFetch` | `apps/web/lib/api/server-fetch.ts` | RSC-side cookie forwarding for prefetched lists in `page.tsx` | `app/[locale]/(dashboard)/{departments,positions}/page.tsx` |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper with sorting, server-side pagination, empty state, skeleton rows | `DepartmentTable.tsx` |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Destructive-action confirmation modal with translation-aware copy | Delete flows in both `DepartmentRowActions` and `PositionRowActions` |
| `EmptyState` | `apps/web/components/shared/EmptyState.tsx` | "No items yet" empty placeholder with primary CTA slot | Empty list states for both pages |
| `SearchInput` | `apps/web/components/shared/SearchInput.tsx` | Debounced (300ms) controlled search input | Toolbar of both pages |
| `ComboboxField` | `apps/web/components/shared/ComboboxField.tsx` | Command + Popover combobox for searchable select fields | Parent picker in `DepartmentFormDialog`; Department picker in `PositionFormDialog` and `PositionFilters` |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Coloured active/inactive badge | Both list rows |
| `Pagination` | `apps/web/components/shared/Pagination.tsx` | Page-size + page-index controls | `DepartmentTable` footer |
| `LoadingSpinner` | `apps/web/components/shared/LoadingSpinner.tsx` | Inline `role="status"` spinner | Submit buttons in both dialogs |
| shadcn primitives | `apps/web/components/ui/{dialog,dropdown-menu,select,switch,tooltip,table,input,textarea,label,button,popover,command,skeleton,sheet,scroll-area,badge,checkbox}.tsx` | Unmodified shadcn building blocks | Throughout |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue bridged to sonner — the ONLY way to surface toasts | All mutation callbacks (success/error) |
| `Link / useRouter / usePathname` | `apps/web/i18n/navigation.ts` | Locale-aware navigation utilities (returns un-prefixed paths) | Sidebar links, breadcrumbs |
| Vacation/Attendance Type pattern | `apps/web/components/dashboard/requests/{Vacation,Attendance}Type{Form,Table}.tsx` | Reference implementation for "modal CRUD over a table" — same shape we need | Pattern reference for `DepartmentFormDialog` + `PositionFormDialog` (no code lift, just the structure) |
| Employee form pattern | `apps/web/components/dashboard/employees/EmployeeForm.tsx` | Reference for `Combobox` department picker, RHF + zodResolver wiring, server-error → field-error mapping | Pattern reference for parent/department selects in dialogs |
| `@hrm/dto` Zod schemas | `packages/dto/src/department/*.ts`, `packages/dto/src/position/*.ts` | `CreateDepartmentSchema`, `UpdateDepartmentSchema`, `DepartmentQuerySchema`, `CreatePositionSchema`, `UpdatePositionSchema`, `PositionQuerySchema` | Form validation in dialogs; query param shapes in API client |
| `@hrm/types` response shapes | `packages/types/src/...` | `DepartmentListItem`, `DepartmentResource`, `DepartmentChildRef`, `PositionResource`, `PaginationMeta`, `ApiResponse`, `PaginatedResponse` | Type-safe API client + hooks |

## File Inventory

### Files to Create

```text
specs/035-departments-positions-pages/
├── plan.md                                            # This file
├── research.md                                        # Phase 0 — pattern decisions
├── data-model.md                                      # Phase 1 — Department + Position shapes
├── quickstart.md                                      # Phase 1 — manual smoke test
└── contracts/
    ├── departments.md                                 # Department endpoint contracts
    └── positions.md                                   # Position endpoint contracts

apps/web/app/[locale]/(dashboard)/departments/page.tsx    # Department list page (RSC shell + client child)
apps/web/app/[locale]/(dashboard)/positions/page.tsx       # Position list page

apps/web/components/dashboard/departments/
├── DepartmentTable.tsx
├── DepartmentFormDialog.tsx
├── DepartmentFilters.tsx
├── DepartmentRowActions.tsx
└── DepartmentsClient.tsx

apps/web/components/dashboard/positions/
├── PositionList.tsx
├── PositionFormDialog.tsx
├── PositionFilters.tsx
├── PositionRowActions.tsx
└── PositionsClient.tsx

apps/web/lib/api/dashboard/departments.ts
apps/web/lib/api/dashboard/positions.ts

apps/web/lib/hooks/dashboard/useDepartments.ts
apps/web/lib/hooks/dashboard/usePositions.ts
```

### Files to Modify

```text
apps/web/components/dashboard/layout/nav-links.ts     # Add `organization` group with Departments + Positions entries
apps/web/messages/en.json                              # Add `departments` and `positions` namespaces
apps/web/messages/ar.json                              # Same key set, Arabic copy

docs/STATUS.md                                          # Mark M035 status `complete` with date and notes (final task only — not part of implementation tasks)
```

### Files to Delete

(none)

## Constitution Re-Check (Post-Design)

Re-evaluated after Phase 1 (data-model + contracts + quickstart):

| # | Principle | Post-design status | Notes |
|---|-----------|--------------------|-------|
| I | CLAUDE.md Integrity | ✅ PASS | No design artifact mentions editing `CLAUDE.md`. The deferred-TODO step (`update-agent-context.sh`) is intentionally skipped for this run. |
| II | Spec-Driven Development | ✅ PASS | All Phase 0/1 artifacts now exist. |
| III | Module Scope Discipline | ✅ PASS | Final modify list is exactly: `nav-links.ts`, `messages/{en,ar}.json`, `docs/STATUS.md`. Each is a direct consequence of this module's contract. |
| IV | Architectural Conventions | ✅ PASS | data-model.md mirrors `@hrm/types` shapes verbatim; contracts/ document the exact M005 endpoints; quickstart.md uses `apiFetch` + TanStack Query + RHF + i18n key references — no architectural deviations introduced. |
| V | Service-Layer Test Coverage | ✅ PASS (N/A scope) | Frontend feature; backend coverage already exists in M005 service tests. |
| VI | Bilingual Platform | ✅ PASS | data-model.md and contracts/*.md note that user-facing strings come from `next-intl` (frontend) and server-translated `message` (backend). quickstart.md includes an Arabic locale smoke step. |

**Result:** No new violations introduced by Phase 1 design. No Complexity Tracking entries required.

## Post-`/speckit-analyze` Updates

`/speckit-analyze` (run 2026-05-10) surfaced 1 CRITICAL + 2 HIGH + 3 MEDIUM + 3 LOW findings.
All resolved with no constitution violations. Key changes propagated across artifacts:

| Finding | Resolution | Artifacts touched |
|---------|------------|-------------------|
| **I1 (CRITICAL)** — `children_count` not on the wire | Frontend always sends `?include_children=true`; API client derives `children_count = children.length` | spec.md, data-model.md, contracts/departments.md, research.md (R15), tasks.md (T003, T008, T012) |
| **C1 (HIGH)** — RBAC fallback unimplemented | Drop bespoke "no-permission" UI; rely on global `apiFetch` 403 → toast | spec.md, research.md (R16) |
| **U1 (HIGH)** — Descendant exclusion ambiguous | Lock BFS-over-parent-graph algorithm with pseudocode | research.md (R17), tasks.md (T007) |
| **C2 (MED)** — Position list skeleton missing | Add 3-group skeleton when `isLoading && !data.length` | research.md (R18), tasks.md (T021) |
| **I2 (MED)** — Spec wording on sidebar group | Clarify: new "Organization" group; Employees stays in Workspace | spec.md |
| **A1 (MED)** — Sidebar icon picks ambiguous | Lock to `Building2` (Departments) + `IdCard` (Positions) | research.md (R19), tasks.md (T025) |
| **C3 (LOW)** — Position 409-race AC missing | Add explicit Position AC mirroring D-AC13 | spec.md |
| **U2 (LOW)** — Position name uniqueness unverified | Verify during T014 implementation; record finding in spec Log | research.md (R20), tasks.md (T014) |
| **D1 (LOW)** — Spec/plan file-list duplication | Note plan.md is authoritative; spec list is illustrative | spec.md |

Constitution Re-Check after these updates: **still all six principles ✅ PASS**. The
`include_children=true`-default on the list query stays inside frontend code (one URLSearchParam
key) — no backend code, no migrations, no Prisma changes — so Principle III remains satisfied.

## Complexity Tracking

> Empty — no constitution violations to justify.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| (none)    |            |                                      |
