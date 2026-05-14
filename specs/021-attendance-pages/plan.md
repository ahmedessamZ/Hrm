# Implementation Plan: M21 — Attendance & Work Plan Pages

**Branch**: `feature/021-Attendance-Pages` | **Date**: 2026-04-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/021-attendance-pages/spec.md`

## Summary

Build the HR Dashboard Attendance section: a server-side-paginated attendance table with date-range / department / employee filters and a stats summary bar; a manual create + edit attendance dialog (`AttendanceFormDialog`) with 409-conflict recovery; a work-plan list page; and a create/edit work-plan form with date-ranged employee assignment. The module is **frontend only** — all backend endpoints exist in M06 (complete). Implementation reuses M19's dashboard shell, the existing shadcn/ui primitives, the `apiFetch` client, and the `useAuthStore` permission set; net new is `apps/web/app/[locale]/(dashboard)/attendance/**` plus `components/dashboard/attendance/**` plus the supporting API/hook layer.

The user input attached the design handoff bundle (`HRM Platform Design System-handoff.zip`) which has been unpacked into `specs/021-attendance-pages/design/`. The bundle does **not** contain a dedicated Attendance V2 mockup, but its design tokens (`colors_and_type.css`), the `EmployeesV2` table+toolbar pattern, and the README's content/visual rules govern this module's look-and-feel. The `V2 Overview.html` itself is **not** implemented as part of M21 (per the user: "but not now as am using spec kit"); only the cross-cutting design system is applied.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies**:
- Next.js 15 App Router (React 19) + shadcn/ui + Tailwind CSS 4
- TanStack Query v5 (server state) + TanStack Table v8 (existing `DataTable`)
- React Hook Form + Zod (form validation; schemas re-exported from `@hrm/dto`)
- next-intl (i18n; `en` + `ar` lockstep)
- Zustand (`useAuthStore`, `useUIStore`)
- lucide-react (icons)
- sonner (toast — accessed only via `useUIStore.pushToast`)
- dayjs (already on the API; web reuses `lib/date.ts` helpers)

**Storage**: N/A — frontend module. All persistence is via M06's REST endpoints.
**Testing**: React Testing Library + Vitest unit tests for hooks and form-logic helpers (date clamping, re-assignment diff). No e2e scope per Constitution V (deferred to M32).
**Target Platform**: Modern evergreen browsers (Chrome 120+, Safari 17+, Firefox 120+). Desktop-first; responsive down to 375px.
**Project Type**: Web — frontend route module within the existing Turborepo `apps/web/` workspace.
**Performance Goals**: Table-render TTFP < 200ms after data; mutation round-trip toast < 1s on local network. Date range capped at 366 days (Q5) ensures backend query stays under M06's pagination budget.
**Constraints**: NON-NEGOTIABLE bilingual (en + ar) at parity per Constitution VI; logical CSS only (`ms-`/`me-`/`ps-`/`pe-`); no `tenant_id`; `apiFetch` is the only HTTP entry point.
**Scale/Scope**: 4 routes, 8 React components (1 page client + 7 reusable), 2 API client modules, 2 hook modules, 1 permission helper, ~80 new translation keys per locale (≈160 total).

## Constitution Check

> Re-evaluated post-design at the end of Phase 1; both gates pass.

| # | Principle | Status | Notes |
|---|---|---|---|
| I | CLAUDE.md Integrity | ✅ Pass | M21 is a feature PR; CLAUDE.md is **not** edited. The plan workflow's `update-agent-context.sh` step is skipped per the constitution's deferred TODO. The PR description will note "CLAUDE.md unchanged". |
| II | Spec-Driven Development | ✅ Pass | spec.md → clarify (5 Q/A) → plan-time follow-ups (4 Q/A added) → plan.md → tasks.md → analyze → implement. All artifacts under `specs/021-attendance-pages/`. The four discoveries during planning are recorded as a separate Clarifications session, not buried here. |
| III | Module Scope Discipline | ✅ Pass | M21 owns only `apps/web/app/[locale]/(dashboard)/attendance/**`, `apps/web/components/dashboard/attendance/**`, `apps/web/lib/api/dashboard/{attendance,work-plans}.ts`, `apps/web/lib/hooks/dashboard/use{Attendance,WorkPlans}.ts`, `apps/web/lib/hooks/usePermission.ts`, plus `apps/web/messages/{en,ar}.json` keys under the `attendance.*` and `work_plans.*` namespaces. **No backend code** is added; M06's API is consumed as-is. **No Prisma migrations**. The optional `EmployeeFilterCombobox` candidate list endpoint is already exposed by M04. |
| IV | Architectural Conventions Are Normative | ✅ Pass | RSC by default; client boundaries only where state/effects are required (`AttendanceFormDialog`, `WorkPlanForm`, the filter bar, the table). Logical CSS only. shadcn primitives only — no new shadcn components installed in M21. `lucide-react` icons throughout. `apiFetch` for every HTTP call. Translation keys for every visible string. |
| V | Service-Layer Test Coverage | ✅ Pass (frontend-adapted) | Frontend module has no Nest services; the principle applies *by analogy* to logic-bearing client code. Unit tests cover: `usePermission`, the date-range clamp helper in `AttendanceFilters`, the re-assignment diff helper in `WorkPlanForm`, and the 409 → edit-mode pivot in `AttendanceFormDialog`. Component-render tests cover row color coding and the gated-action visibility per permission. |
| VI | Bilingual Platform — en + ar (NON-NEGOTIABLE) | ✅ Pass | Every visible string flows through `next-intl`. New keys land in `apps/web/messages/{en,ar}.json` with identical key sets — CI parity check enforces. RTL verified via the `rtl:` prefix and logical CSS audit. The `Accept-Language` header on every `apiFetch` call ensures M06's translated 409 / 400 / validation messages flow back in the user's language. |

**Result:** No constitution violations. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/021-attendance-pages/
├── plan.md                # This file
├── research.md            # Phase 0 — endpoint reconciliation, design-system mapping
├── data-model.md          # Phase 1 — frontend type aliases (re-exports + locals)
├── contracts/
│   ├── attendance.api.ts        # TypeScript signatures for the attendance hooks/clients
│   ├── work-plans.api.ts        # TypeScript signatures for the work-plan hooks/clients
│   └── permissions.ts           # Permission key constants used in M21 UI
├── quickstart.md          # Phase 1 — manual smoke-test script
├── design/                # Unpacked design handoff bundle (READ-ONLY reference)
└── tasks.md               # /speckit-tasks output (NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
apps/web/
├── app/
│   └── [locale]/
│       └── (dashboard)/
│           └── attendance/                    # NEW (M21 owns)
│               ├── page.tsx                   # Server component — list + stats
│               ├── attendance-page-client.tsx # Client wrapper — filters/table state
│               └── work-plans/
│                   ├── page.tsx               # Server component — list
│                   ├── work-plans-page-client.tsx
│                   ├── new/page.tsx           # Server component — wraps WorkPlanForm
│                   └── [id]/edit/page.tsx     # Server component — fetches + wraps form
├── components/
│   ├── ui/                                    # untouched (shadcn primitives)
│   ├── shared/                                # untouched (DataTable, StatusBadge, etc.)
│   └── dashboard/
│       ├── layout/                            # untouched (M19)
│       └── attendance/                        # NEW (M21 owns)
│           ├── AttendanceStats.tsx
│           ├── AttendanceFilters.tsx
│           ├── EmployeeFilterCombobox.tsx
│           ├── AttendanceTable.tsx
│           ├── AttendanceFormDialog.tsx
│           ├── WorkPlanTable.tsx
│           ├── WorkPlanForm.tsx
│           └── WorkPlanReassignConfirm.tsx
├── lib/
│   ├── api/
│   │   ├── client.ts                          # untouched (M18)
│   │   └── dashboard/                         # NEW directory; M21 adds two files
│   │       ├── attendance.ts                  # NEW
│   │       └── work-plans.ts                  # NEW
│   └── hooks/
│       ├── dashboard/
│       │   ├── useAttendance.ts               # NEW (M21)
│       │   └── useWorkPlans.ts                # NEW (M21)
│       └── usePermission.ts                   # NEW (M21) — generic helper
└── messages/
    ├── en.json                                # MODIFY — add attendance.* and work_plans.*
    └── ar.json                                # MODIFY — add attendance.* and work_plans.*
```

**Structure Decision**: Web-app feature module (Option 2 from the template). Owns only the route segment `(dashboard)/attendance/**` and the matching `components/dashboard/attendance/` folder. No new shadcn primitives are installed; everything composes from existing `components/ui/` and `components/shared/`.

## Phase 0 — Outline & Research

Outputs: [research.md](./research.md). Highlights:

1. **API endpoint reconciliation** — verified the singular `/admin/attendance` path, granular permission keys, time-ranged `EmployeeWorkPlan` model, and absence of free-text search. Each finding produced a follow-up clarification recorded in the spec (Session 2026-04-30 plan-time follow-ups).
2. **Permission helper pattern** — confirmed `AdminProfile` (from `@hrm/types`, hydrated via `/auth/me`) carries a `permissions: string[]`. M21's `usePermission` reads from `useAuthStore` and returns a `can(key)` function. Generic helper, lives outside `dashboard/` so other modules can reuse it.
3. **Design system mapping** — design tokens (`colors_and_type.css`) match shadcn's CSS-variable approach; M21 uses semantic Tailwind utilities (`bg-card`, `text-foreground`, `border-border`) that already resolve to those tokens via `globals.css`. No new tokens added.
4. **Attendance row color coding** — backend returns `status`, `is_late`, `is_manual`. Tailwind classes resolve to design tokens: `bg-status-warning/30`, `bg-status-error/30`, `bg-status-info/30` (no raw hex). Light + dark themes inherited from the existing token wiring.
5. **Time picker** — native `<input type="time">` styled with shadcn `Input` (per spec). Confirmed adequate on Chrome / Safari / Firefox; localized labels handled by `next-intl`.
6. **Search debounce** — moot. `EmployeeFilterCombobox` is a typeahead (no debounce needed; `Command` from cmdk filters in-memory). The candidate list is fetched once with a sensible cap (page=1, per_page=200); larger employee directories paginate the dropdown.

## Phase 1 — Design & Contracts

### Data model (frontend types)

See [data-model.md](./data-model.md). All shapes mirror M06's response envelopes; types live in `@hrm/types` where shared with the backend, and locally in `contracts/*.api.ts` for purely frontend concerns (filter state, form values, query keys).

### Interface contracts

See `contracts/`. Each file declares the TypeScript signatures of the API client functions and TanStack Query hooks the components in `components/dashboard/attendance/` consume — agreed in advance so component authors and hook authors can work in parallel.

| File | Owns |
|---|---|
| `contracts/attendance.api.ts` | `listAttendance`, `getAttendanceStats`, `getAttendanceByEmployeeAndDate`, `createAttendance`, `updateAttendance` + matching `useXxx` hook signatures and query-key factory. |
| `contracts/work-plans.api.ts` | `listWorkPlans`, `getWorkPlan`, `createWorkPlan`, `updateWorkPlan`, `deleteWorkPlan`, `assignEmployees` + matching hooks and query-key factory. |
| `contracts/permissions.ts` | `PERMISSIONS` const map for the M21-relevant string keys. Mirrored from `apps/api/src/rbac/constants/permissions.ts` (typed but not imported — frontend doesn't import API server code). |

### Quickstart

See [quickstart.md](./quickstart.md). Manual smoke-test checklist (run after `pnpm dev`):
- Sign in as a seeded admin with `attendance.*` + `work-plans.*` permissions; navigate to `/en/attendance` then `/ar/attendance`.
- Verify stats bar, table rendering, filter behavior, manual entry create + edit, 409 pivot, work-plan create + edit + delete + re-assignment confirmation.
- RTL spot-check: `/ar/attendance/work-plans/new` form mirrors correctly.

### Agent context update

**Skipped** per Constitution Principle I. The script `.specify/scripts/bash/update-agent-context.sh` writes to `CLAUDE.md`; the constitution forbids feature PRs from mutating `CLAUDE.md`. The plan-template step is documented as a deferred TODO at the top of `.specify/memory/constitution.md`. The plan-time discoveries that *would* warrant agent-context updates (granular permissions, singular endpoint path) are captured in `spec.md`'s Clarifications section and in `contracts/` instead.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch` | `apps/web/lib/api/client.ts` | HTTP wrapper with auto-refresh, `Accept-Language`, `ApiError` normalization | All hooks in `lib/hooks/dashboard/use{Attendance,WorkPlans}.ts` |
| `DashboardShellClient` + Sidebar/TopNav | `apps/web/components/dashboard/layout/*` | Auth-hydrated shell, nav, breadcrumbs | M21 routes inherit shell from `(dashboard)/layout.tsx`; the `attendance` nav link already exists in `nav-links.ts` |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper with sorting, server-side pagination, loading skeleton, empty state | `AttendanceTable`, `WorkPlanTable` |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Status pill with color map (already includes `present`, `absent`, `late`, `on_leave`) | `AttendanceTable` Status column |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Imperative confirm modal | Work plan delete; `WorkPlanReassignConfirm` extends this pattern (or reuses) |
| `EmptyState`, `LoadingSpinner`, `Pagination`, `SearchInput` | `apps/web/components/shared/*` | Standard table affordances | `AttendanceTable`, `WorkPlanTable` |
| `useAuthStore` | `apps/web/stores/auth.ts` | Hydrated current admin profile (incl. `permissions: string[]`) | `usePermission` reads from here |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue → sonner | Every mutation hook |
| `cn` | `apps/web/lib/utils.ts` | clsx + tailwind-merge | Every component |
| `formatDate`, `formatDateTime` | `apps/web/lib/date.ts` | Locale-aware date formatting | Date column rendering, time column rendering |
| shadcn primitives | `apps/web/components/ui/*` | Card, Button, Dialog, AlertDialog, Calendar, Popover, Select, Command, DropdownMenu, Table, Avatar, Badge, Checkbox, Input, Label, Textarea, Skeleton, Tabs, Tooltip | Composed throughout M21 — no new primitives required |
| `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` | `apps/web/i18n/navigation.ts` | Locale-aware routing | Page header back-links, "Create Work Plan" navigation, edit-form post-submit redirect |
| `@hrm/types` shapes | `packages/types/src/*` | `AdminProfile`, `ApiResponse`, `PaginatedResponse`, `Employee`, `Department` | Hooks and contracts |
| `@hrm/dto` schemas | `packages/dto/src/{attendance,work-plan}/*` | `CreateAttendanceSchema`, `UpdateAttendanceSchema`, `CreateWorkPlanSchema`, `UpdateWorkPlanSchema`, `AssignWorkPlanSchema` | React Hook Form `zodResolver` for `AttendanceFormDialog` and `WorkPlanForm` |

## Existing Code to Extend (read-only modifications scoped to M21's contract)

| Artifact | Path | Modification | Why |
|---|---|---|---|
| `apps/web/messages/en.json` | new keys under `attendance.*` and `work_plans.*` | Module-local i18n, parity-locked with `ar.json` | Constitution VI |
| `apps/web/messages/ar.json` | mirror of `en.json` keys | Same as above | Constitution VI |

The `nav-links.ts` `attendance` link already exists from M19 — no edit needed.

## File Inventory

### Files to Create

**App routes (4):**
- `apps/web/app/[locale]/(dashboard)/attendance/page.tsx` — Server component; reads `searchParams` for filters, calls `apiFetch` server-side for the initial list + stats, renders `AttendancePageClient`.
- `apps/web/app/[locale]/(dashboard)/attendance/attendance-page-client.tsx` — Client component; owns table state (TanStack Query hooks), filter state, `AttendanceFormDialog` open/close.
- `apps/web/app/[locale]/(dashboard)/attendance/work-plans/page.tsx` — Server component; initial list + `WorkPlansPageClient`.
- `apps/web/app/[locale]/(dashboard)/attendance/work-plans/work-plans-page-client.tsx` — Client wrapper for the table + delete confirm.
- `apps/web/app/[locale]/(dashboard)/attendance/work-plans/new/page.tsx` — Server component; renders `WorkPlanForm` with no `defaultValues`.
- `apps/web/app/[locale]/(dashboard)/attendance/work-plans/[id]/edit/page.tsx` — Server component; fetches the plan and its current assignments, then renders `WorkPlanForm` with `defaultValues`.

**Components (8):**
- `apps/web/components/dashboard/attendance/AttendanceStats.tsx` — 6-card responsive stats bar (server-rendered initial, hydrates with TanStack Query for filter changes).
- `apps/web/components/dashboard/attendance/AttendanceFilters.tsx` — Client; date-range picker (366-day cap), `Select` department dropdown, `EmployeeFilterCombobox`, URL search param sync.
- `apps/web/components/dashboard/attendance/EmployeeFilterCombobox.tsx` — Client; Popover + Command typeahead over `/admin/employees?per_page=200`. Selecting passes `employee_id`.
- `apps/web/components/dashboard/attendance/AttendanceTable.tsx` — Client; wraps `DataTable`, defines columns (Employee, ID, Date, Check-in, Check-out, Working Hours, Late Minutes, Status, Actions). Row className computed from `status` + `is_manual`.
- `apps/web/components/dashboard/attendance/AttendanceFormDialog.tsx` — Client; React Hook Form + Zod (`CreateAttendanceSchema | UpdateAttendanceSchema`); `defaultValues?: AttendanceRecord` switches to edit mode; 409 → inline `Alert` + "Edit existing record" pivot.
- `apps/web/components/dashboard/attendance/WorkPlanTable.tsx` — Client; columns Name, Start, End, Grace, Working Days, Employees Count, Actions.
- `apps/web/components/dashboard/attendance/WorkPlanForm.tsx` — Client; React Hook Form + Zod (`CreateWorkPlanSchema | UpdateWorkPlanSchema`); EmployeeSelect with current-plan secondary text; pre-submit re-assignment diff.
- `apps/web/components/dashboard/attendance/WorkPlanReassignConfirm.tsx` — Client; `AlertDialog` listing employees being moved.

**API client modules (2):**
- `apps/web/lib/api/dashboard/attendance.ts` — `listAttendance`, `getAttendanceStats`, `getAttendanceByEmployeeAndDate`, `createAttendance`, `updateAttendance`. All call `apiFetch`.
- `apps/web/lib/api/dashboard/work-plans.ts` — `listWorkPlans`, `getWorkPlan`, `createWorkPlan`, `updateWorkPlan`, `deleteWorkPlan`, `assignEmployees`. All call `apiFetch`.

**Hooks (3):**
- `apps/web/lib/hooks/dashboard/useAttendance.ts` — `useAttendanceList`, `useAttendanceStats`, `useAttendanceByEmployeeAndDate`, `useCreateAttendance`, `useUpdateAttendance`. Each `useMutation` invalidates the list + stats query keys on success.
- `apps/web/lib/hooks/dashboard/useWorkPlans.ts` — `useWorkPlansList`, `useWorkPlan`, `useCreateWorkPlan`, `useUpdateWorkPlan`, `useDeleteWorkPlan`, `useAssignEmployees`.
- `apps/web/lib/hooks/usePermission.ts` — `usePermission()` returns `can(key: string) => boolean`; reads `useAuthStore.permissions`.

**Translation keys (2 files modified, ≈80 new keys per locale):**
- `apps/web/messages/en.json` — `attendance.*` namespace (page titles, filters, table columns, stats labels, dialog titles, error messages including `attendance.duplicate_record`, `attendance.cap_exceeded`, etc.).
- `apps/web/messages/ar.json` — Arabic translations of the exact same keys.

**Tests (per Constitution V — frontend-adapted):**
- `apps/web/components/dashboard/attendance/__tests__/AttendanceFilters.test.tsx` — 366-day clamp on URL params and on calendar selection.
- `apps/web/components/dashboard/attendance/__tests__/AttendanceFormDialog.test.tsx` — create vs edit mode field-disabling; 409 → edit pivot.
- `apps/web/components/dashboard/attendance/__tests__/WorkPlanForm.test.tsx` — re-assignment diff and confirm flow.
- `apps/web/lib/hooks/__tests__/usePermission.test.ts` — `can()` logic across permission sets.

### Files to Modify

- `apps/web/messages/en.json` — add `attendance.*` and `work_plans.*` namespaces.
- `apps/web/messages/ar.json` — add the parallel keys.

### Files to Delete

(none)

## Complexity Tracking

(empty — no constitution violations require justification)

## Open Questions / Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | M06 stats endpoint signature returns "today's" stats only — does it accept `date_from` / `date_to`? | Phase 0 research will confirm against `attendance.service.ts`'s `todayStats()`. If the endpoint is fixed-to-today, the spec's "stats update when date range changes" criterion is downscoped to "stats reflect today" with a note. To confirm in `/speckit-tasks` ahead of implementation. |
| R2 | `EmployeeFilterCombobox` lists up to 200 employees; deployments with > 200 employees lose entries from the dropdown until a typeahead-server flow lands. | Acceptable for first cut. Track as a follow-up if any deployment crosses the threshold; add server-driven typeahead in a future module. |
| R3 | M06 currently lacks a dedicated `GET /admin/attendance?employee_id=&date=` shortcut for the 409-pivot; the frontend filters the list endpoint with both params. | Acceptable — `AttendanceQuerySchema` already supports both; expecting at most 1 row. No M06 change needed. |

---

**Plan complete.** Phase 0 research and Phase 1 contracts are in their own files; this document is the index.
