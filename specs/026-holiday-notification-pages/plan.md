# Implementation Plan: M26 — Holiday & Notification Pages

**Branch**: `feature/026-Holiday-And-Notif-Pages` | **Date**: 2026-05-10 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/026-holiday-notification-pages/spec.md`

---

## Summary

Build the HR Dashboard **Holidays** page and **Notifications** page. Both consume the shipped M08 (Holiday API) and M13 (Notification API) admin endpoints. The Holidays page is a CRUD table with year filter, search, type/recurring/department filters, a "Show inactive" toggle, and a Dialog form covering all M08 fields ratified in spec Q2 (`name`, `date`, optional `end_date`, `description`, `type`, `is_recurring`, `is_paid`, `color`, `is_active`, multi-department `departments`). The Notifications page is a card-based broadcast history with an inline-accordion detail panel (spec Q4) and a separate **BroadcastForm** card above it that supports `all` / multi-department / multi-employee targeting (spec Q3). Both pages use the V2 design-system pattern (Tailwind utilities + existing shadcn primitives — no raw CSS class porting per `apps/web/.claude/rules/styling.md`).

The user attached the `HRM Platform Design System-handoff (1).zip` bundle. Per `apps/web/.claude/rules/design-system.md`, the V2 visuals are realized as Tailwind utility compositions on existing shadcn primitives (Card, Button, Badge, Avatar, Dialog) using design tokens from `app/globals.css` — **no `.toolbar-v2` / `.data-table-v2` raw class names** appear in source. This is the same approach used in M25 (Medical Insurance).

Module is **frontend only** with no Prisma migrations and no API edits. Plan-time backend reconciliation surfaced four spec/code drifts that did not exist at clarification time:

1. **Notification `type` enum drift** — spec text reads `general / announcement / request_update / system`; shipped M13 schema is `announcement / reminder / alert / system`. Backend wins; the form options + translation keys + `Type` filter follow the M13 enum. (R1)
2. **Notification `target_type: position`** — M13 supports a 4th target type (`position`); M26's ratified clarification keeps three (`all`, `department`, `individual`). The position branch is **not** exposed in this UI; documented as a follow-up. (R2)
3. **Holiday recurring-cross-year refinement** — `CreateHolidaySchema` rejects recurring holidays whose `end_date` year differs from `date`. Surfaced as a Zod validation error in the form. (R3)
4. **Holiday `type` is not a backend filter param** — `AdminHolidayQuerySchema` has `year`, `department_id`, `is_recurring`, `search`, `include_inactive`, but no `type`. The Type filter operates **client-side** over the cached page results (acceptable because typical year holiday counts are well under `per_page=100`). (R4)

Three small Principle-III-exception cross-module edits ship in this PR: (1) extend `apps/web/lib/permissions.ts` with the `HOLIDAYS_*` and `NOTIFICATIONS_*` constants (frontend-only mirror of `apps/api/src/rbac/constants/permissions.ts`); (2) extend `components/dashboard/layout/nav-links.ts` with `holidays` and `notifications` entries; (3) extract a new shared `DepartmentMultiSelect` to `components/shared/` because both `HolidayForm` and `BroadcastForm` need it (rule of three not yet met — kept inside M26 only).

---

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS

**Primary Dependencies**:
- Next.js 15 App Router (React 19) + shadcn/ui + Tailwind CSS
- TanStack Query v5 (server state) + TanStack Table v8 (existing `DataTable` wrapper)
- React Hook Form + Zod (`zodResolver`; schemas re-exported from `@hrm/dto/holiday` and `@hrm/dto/notification`)
- next-intl (i18n; `en` + `ar` lockstep)
- Zustand (`useAuthStore`, `useUIStore`)
- lucide-react (icons; `CalendarDays` for holidays nav, `Bell` for notifications nav, `Plus`, `Search`, `Filter`, `MoreHorizontal`, `Trash2`, `Pencil`, `ChevronDown`, `Eye`, `EyeOff`, `Send`, `Users`, `Building2`, `User`, `X`)
- sonner (toast — accessed only via `useUIStore.pushToast`)

**Storage**: N/A — frontend module. All persistence via M08 + M13 REST endpoints.

**Testing**: Vitest + React Testing Library for hooks, forms, helpers (`computeBroadcastRecipientPreview`, year-list builder, target-mode discriminated union). No e2e scope per Constitution V (deferred to M32).

**Target Platform**: Modern evergreen browsers (Chrome 120+, Safari 17+, Firefox 120+). Full mobile parity at 375 px including a holiday-table-to-card-grid swap below `md` (768 px) and a stacked broadcast form.

**Project Type**: Web — frontend route module within the existing Turborepo `apps/web/` workspace.

**Performance Goals**: Holiday list TTFP < 200 ms after data; notifications card list TTFP < 250 ms (cards include hydrated `sent_by` join); broadcast recipient preview < 600 ms (parallel-fan-out across selected departments). Inline-accordion expand/collapse < 16 ms (no layout thrash). Form open/close < 100 ms; mutation round-trip toast < 1 s on local network.

**Constraints**: NON-NEGOTIABLE bilingual (en + ar) at parity per Constitution VI; logical CSS only (`ms-` / `me-` / `ps-` / `pe-`); no `tenant_id`; `apiFetch` is the only HTTP entry point for JSON requests; no new shadcn primitives (existing ones only per `apps/web/.claude/rules/design-system.md`); RSC by default with explicit client boundaries.

**Scale/Scope**: 2 routes, 2 server components + 2 client wrappers, 9 feature components (`HolidayTable`, `HolidayMobileCard`, `HolidayForm`, `HolidayToolbar`, `NotificationList`, `NotificationCard`, `BroadcastForm`, `BroadcastTargetField`, `BroadcastRecipientPreview`), 1 new shared component (`DepartmentMultiSelect`), 1 multi-mode helper (`EmployeeMultiSelect` lives next to `BroadcastForm` until rule-of-three is met), 2 API client modules, 2 hook modules, 1 pure helper (`computeBroadcastRecipientPreview`), ~115 new translation keys per locale (~230 total), plus the 1-line `nav-links.ts` extension and the `lib/permissions.ts` extension.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no new violations.*

| # | Principle | Status | Notes |
|---|---|---|---|
| I | CLAUDE.md Integrity | ✅ Pass | M26 is a feature PR; CLAUDE.md is **not** edited. The plan workflow's `update-agent-context.sh` step is skipped per the constitution's deferred TODO at the top of `.specify/memory/constitution.md`. The PR description will assert "CLAUDE.md unchanged" and the pre-PR checklist (`git diff origin/main -- CLAUDE.md` returns empty) runs before review. |
| II | Spec-Driven Development | ✅ Pass | spec.md → /speckit-clarify (5 Q/A, Session 2026-05-10) → plan.md (this file) → tasks.md (next) → analyze → implement. **No deviations from ratified clarifications.** Two plan-time discoveries that affect the user-visible enum surface (R1: notification type enum drift, R2: `target_type=position` exists in backend) are recorded as research findings and surfaced as candidate follow-up clarifications, not silent overrides. |
| III | Module Scope Discipline | ✅ Pass with three explicit cross-module edits | M26 owns `apps/web/app/[locale]/(dashboard)/holidays/**`, `apps/web/app/[locale]/(dashboard)/notifications/**`, `apps/web/components/dashboard/holidays/**`, `apps/web/components/dashboard/notifications/**`, `apps/web/components/shared/DepartmentMultiSelect.tsx`, `apps/web/lib/api/dashboard/holidays.ts`, `apps/web/lib/api/dashboard/notifications.ts`, `apps/web/lib/hooks/dashboard/useHolidays.ts`, `apps/web/lib/hooks/dashboard/useNotifications.ts`, `apps/web/lib/helpers/computeBroadcastRecipientPreview.ts`, plus `apps/web/messages/{en,ar}.json` keys under `holidays.*` and `notifications.*`. **Three single-line cross-module edits** (justified under Principle III's exception clause): (1) extend `lib/permissions.ts` with `HOLIDAYS_*` + `NOTIFICATIONS_*` keys; (2) append `holidays` and `notifications` entries to `components/dashboard/layout/nav-links.ts`; (3) extract `DepartmentMultiSelect` to `components/shared/` (used 2× in M26 — first usage of a multi-dept picker in the codebase). All three are direct consequences of M26's contract and are listed under "Cross-Module Edits" below. **No Prisma migrations, no API edits, no @hrm/dto edits, no @hrm/types edits.** |
| IV | Architectural Conventions Are Normative | ✅ Pass | RSC by default; client boundaries only where state/effects are required (page wrappers, dialogs, form, accordion). Logical CSS only. Existing shadcn primitives only — **no new shadcn primitives installed**. `apiFetch` for every JSON request. Named function exports for the API client (codebase convention beats spec illustration's object pattern — `holidaysApi.list(...)` in spec → `listHolidays(...)` in code, matching M24 + M25 plans). **V2 design-system divergence:** spec doesn't ratify a V2-specific layout (M25 was the first), but M26 follows the same V2-via-Tailwind+shadcn approach for visual consistency with M25. Recorded as R5. |
| V | Service-Layer Test Coverage | ✅ Pass (frontend-adapted) | No Nest services — frontend module. Vitest + RTL coverage: (a) `computeBroadcastRecipientPreview(targetMode, deptCounts, individualIds)` — `all`/`departments` aggregation/`individuals` count/empty-selection guard; (b) `HolidayForm` — required-field validation, edit-mode prefill, `end_date < date` cross-field rule, recurring-cross-year refinement (R3), color hex validation, multi-department serialization (`[]` vs `null`), 422 → `setError` mapping; (c) `HolidayTable` — column renderers, type-badge color mapping, recurring-badge mapping, departments-chip cap-and-overflow rendering, "Show inactive" toggle wires `?include_inactive=true`, mobile card swap at < 768 px, **client-side type filter behavior**; (d) `BroadcastForm` — discriminated-union target-mode validation (`all` / `department` / `individual`), conditional picker visibility, character-count display, 422 → `setError`; (e) `NotificationCard` — accordion open/close behavior with single-card-open invariant, target detail rendering (capped at 10 with `+N more`), stat row rendering when `read_count`/`unread_count` are present and hidden when absent. |
| VI | Bilingual Platform — en + ar (NON-NEGOTIABLE) | ✅ Pass | Every visible string flows through `next-intl`. New keys land in `apps/web/messages/{en,ar}.json` with identical key sets — CI parity check enforces. RTL verified at 375 px and 1280 px in Arabic per [quickstart.md §3-4](./quickstart.md). The `Accept-Language` header on every `apiFetch` call ensures M08 + M13 translated 404 / 422 / 409 messages flow back in the user's language. The Arabic-rendering acceptance criteria in spec.md ("All text strings come from `next-intl` translations" + "RTL layout works correctly") are satisfied by the manual smoke test and the i18n key-parity check. |

**Result:** No constitution violations. Three cross-module edits are explicit Principle III exceptions, listed under "Cross-Module Edits" below. Complexity Tracking is empty.

---

## Project Structure

### Documentation (this feature)

```text
specs/026-holiday-notification-pages/
├── plan.md                # This file (/speckit-plan output)
├── research.md            # Phase 0 — endpoint reconciliation, enum drift, V2 mapping, multi-select extraction
├── data-model.md          # Phase 1 — frontend type aliases, form schemas, query keys, target-mode discriminated union
├── contracts/
│   ├── holidays.api.ts            # TypeScript signatures for holiday client + hooks + query keys
│   ├── notifications.api.ts       # TypeScript signatures for notification client + hooks + query keys
│   └── data-model.types.ts        # HolidayFilterState, NotificationFilterState, BroadcastTargetMode
├── quickstart.md          # Phase 1 — manual smoke-test script (en + ar + RTL + 375 px)
└── tasks.md               # /speckit-tasks output (NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
apps/web/
├── app/
│   └── [locale]/
│       └── (dashboard)/
│           ├── holidays/                                      # NEW (M26 owns)
│           │   ├── page.tsx                                   # Server component — initial list + filters from searchParams
│           │   └── holidays-page-client.tsx                   # Client wrapper — table state, dialog open/close, "Show inactive"
│           └── notifications/                                 # NEW (M26 owns)
│               ├── page.tsx                                   # Server component — initial broadcast history
│               └── notifications-page-client.tsx              # Client wrapper — accordion state, broadcast form open/close
├── components/
│   ├── ui/                                                    # untouched (shadcn primitives)
│   ├── shared/
│   │   └── DepartmentMultiSelect.tsx                          # NEW (M26 — first multi-dept picker; placed here for reuse)
│   └── dashboard/
│       ├── layout/
│       │   └── nav-links.ts                                   # MODIFY — add holidays + notifications entries — M26 cross-module edit #2
│       ├── holidays/                                          # NEW (M26 owns)
│       │   ├── HolidayTable.tsx                               # Desktop V2 table (DataTable + custom column renderers)
│       │   ├── HolidayMobileCard.tsx                          # Mobile card (< 768 px)
│       │   ├── HolidayForm.tsx                                # Dialog form for create + edit (RHF + zodResolver)
│       │   ├── HolidayToolbar.tsx                             # Search + year + type + recurring + department + show-inactive toggle + add button
│       │   └── HolidayDeleteConfirm.tsx                       # Wraps shared ConfirmDialog (i18n + name interpolation)
│       └── notifications/                                     # NEW (M26 owns)
│           ├── NotificationList.tsx                           # Card list with single-open accordion state
│           ├── NotificationCard.tsx                           # One card with collapsible detail panel
│           ├── NotificationToolbar.tsx                        # Search + type + target-type filters
│           ├── BroadcastForm.tsx                              # Collapsible card with RHF + Zod + discriminated-union target mode
│           ├── BroadcastTargetField.tsx                       # Radio group + conditional multi-select pickers
│           ├── BroadcastRecipientPreview.tsx                  # Live recipient count below the form
│           └── EmployeeMultiSelect.tsx                        # Multi-employee picker (lives here until rule-of-three)
├── lib/
│   ├── api/
│   │   └── dashboard/
│   │       ├── holidays.ts                                    # NEW (M26)
│   │       └── notifications.ts                               # NEW (M26)
│   ├── hooks/
│   │   └── dashboard/
│   │       ├── useHolidays.ts                                 # NEW (M26)
│   │       └── useNotifications.ts                            # NEW (M26)
│   ├── helpers/
│   │   └── computeBroadcastRecipientPreview.ts                # NEW (M26) — pure helper
│   └── permissions.ts                                         # MODIFY — add HOLIDAYS_* + NOTIFICATIONS_* — M26 cross-module edit #1
└── messages/
    ├── en.json                                                # MODIFY — add holidays.* + notifications.* namespaces
    └── ar.json                                                # MODIFY — mirror keys
```

**Structure Decision**: Web-app feature module. Owns the `(dashboard)/holidays/**` and `(dashboard)/notifications/**` route segments and the matching `components/dashboard/holidays/` + `components/dashboard/notifications/` folders. One new shared component (`DepartmentMultiSelect`) and three single-line cross-module edits (`lib/permissions.ts` extension, `nav-links.ts` extension, `DepartmentMultiSelect` placement in `shared/`) are scoped here under Principle III's exception clause and documented below.

---

## Phase 0 — Outline & Research

Outputs: [research.md](./research.md). Highlights:

1. **Endpoint reconciliation against M08 + M13** — four drifts surfaced (R1–R4 above + R6 below) all resolved without backend edits. See [research.md §1](./research.md#1-endpoint-reconciliation).
2. **Notification `type` enum drift** (R1) — spec text reads `general / announcement / request_update / system`; M13 backend ships `announcement / reminder / alert / system`. Backend wins. Form options, `notifications.type.*` translation keys, and the type filter use the M13 enum. The spec's Translation Keys section will be updated by `/speckit-implement` (or as part of this PR's commit) to reflect the final enum — recorded as a corrective edit per Principle II.
3. **Notification `target_type=position`** (R2) — M13 supports a 4th option. M26's ratified clarification keeps three. The position branch is intentionally not exposed; if a deployment needs position-targeted broadcasts, that lands in a follow-up spec. Recorded for reviewer awareness.
4. **Holiday recurring-cross-year refinement** (R3) — `CreateHolidaySchema` rejects recurring holidays whose `end_date` year differs from `date`. The form surfaces this as a Zod error mapped to `holidays.form.recurringCrossYearError`. Helper text appears under `is_recurring` when an end_date is set.
5. **Holiday `type` filter is client-side** (R4) — `AdminHolidayQuerySchema` lacks a `type` param. The toolbar Type filter operates over the cached page results. Acceptable because typical year holiday counts are < 100 (one `per_page=100` request fits a year). For deployments that exceed it, a backend extension (single-line) is the future fix.
6. **Multi-select pickers — extraction decision** (R6) — `DepartmentMultiSelect` is used 2× in M26 (HolidayForm + BroadcastForm) — first multi-dept picker in the codebase. Per the design-system rule of three ("two is coincidence; three is a pattern") I would not normally extract; however, the two callers live in different feature folders, and shared placement is materially simpler than cross-feature import. Placed in `components/shared/`. `EmployeeMultiSelect` is used 1× in M26 — kept in `components/dashboard/notifications/` until a third caller appears.
7. **V2 design-system styling — Tailwind + shadcn, no class porting** (R5) — same approach as M25. V2 visuals are realized via Tailwind utilities + existing shadcn primitives + design tokens. No `.toolbar-v2` / `.data-table-v2` class names appear in source per `apps/web/.claude/rules/styling.md`.
8. **Permission gating** — both routes use existing `usePermission()` from `@/lib/hooks/usePermission.ts`. Holidays page guards Add / Edit / Delete actions by `HOLIDAYS_CREATE` / `HOLIDAYS_UPDATE` / `HOLIDAYS_DELETE`; broadcast Send button by `NOTIFICATIONS_SEND`; both pages guarded at the route level by the existing `AdminGuard`-equivalent layout shell. **Cross-module edit:** the `PERMISSIONS` constant in `lib/permissions.ts` only contains M24 (assets/documents) keys today; we extend it with the M26 keys (mirroring the API-side `apps/api/src/rbac/constants/permissions.ts`).
9. **Sidebar nav placement** — extend `NAV_GROUPS`. Add `holidays` (`CalendarDays` icon, after `documents`) to the `operations` group; add `notifications` (`Bell` icon, after `holidays`) to the same group. The `system` group keeps `settings` last.
10. **Recipient-preview multi-dept aggregation** — N parallel `/admin/employees?department_id=X&per_page=1` calls; sum `meta.total` across departments. Cached via TanStack Query keyed by sorted department IDs. No double-counting because employees have a single `department_id` per the M03 schema.
11. **Holiday default sort** (per spec Q5) — backend default (`date asc, id asc`) is honored. Frontend sends no `sort` param. No client-side resort.

---

## Phase 1 — Design & Contracts

### Data model (frontend types)

See [data-model.md](./data-model.md). All shapes mirror M08 + M13 response envelopes; types come from `@hrm/types/holiday` and `@hrm/types/notification` with M26-local interfaces only for purely client-side concerns:

- `HolidayFilterState` — URL-syncable filter state (search, year, type, is_recurring, department_id, include_inactive, page, per_page).
- `NotificationFilterState` — URL-syncable filter state (search, type, target_type, page, limit).
- `BroadcastTargetMode` — discriminated union: `{ kind: 'all' } | { kind: 'department'; department_ids: string[] } | { kind: 'individual'; employee_ids: string[] }`.
- `BroadcastRecipientPreview` — `{ kind: 'all' } | { kind: 'department'; total: number; departments: number } | { kind: 'individual'; total: number }`.
- TanStack Query key factories `holidayKeys` and `notificationKeys` with `all` / `lists` / `list(filters)` / `details` / `detail(id)` and (notifications only) `recipientPreview(deptIds[])`.

### Interface contracts

See `contracts/`. Each file declares the TypeScript signatures of the API client functions and TanStack Query hooks the components consume — agreed in advance so component authors and hook authors can work in parallel.

| File | Owns |
|---|---|
| `contracts/holidays.api.ts` | `listHolidays`, `getHoliday`, `createHoliday`, `updateHoliday`, `deleteHoliday`, `useHolidays`, `useHoliday`, `useCreateHoliday`, `useUpdateHoliday`, `useDeleteHoliday`, `holidayKeys` factory, mutation invalidation rules. |
| `contracts/notifications.api.ts` | `listNotifications`, `getNotification`, `broadcastNotification`, `getRecipientCountForDepartments`, `useNotifications`, `useNotification`, `useBroadcastNotification`, `useRecipientCountForDepartments`, `notificationKeys` factory, mutation invalidation rules. |
| `contracts/data-model.types.ts` | `HolidayFilterState`, `NotificationFilterState`, `BroadcastTargetMode`, `BroadcastRecipientPreview` local type aliases referenced from the two API contracts above. |

### Quickstart

See [quickstart.md](./quickstart.md). Manual smoke-test checklist after `pnpm dev` covering English + Arabic + 375 px mobile, plus an RTL grep checklist, i18n parity verification, and the test-suite list.

### Agent context update

**Skipped** per Constitution Principle I. The script `.specify/scripts/bash/update-agent-context.sh` writes to `CLAUDE.md`; the constitution forbids feature PRs from mutating `CLAUDE.md`. The plan-template step is documented as a deferred TODO at the top of `.specify/memory/constitution.md`. The plan-time discoveries that would warrant agent-context updates (notification enum drift, `target_type=position` gap, recurring-cross-year refinement, multi-dept aggregation pattern) are captured in `research.md` and `contracts/` instead.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch`, `API_BASE`, `ApiError` | `apps/web/lib/api/client.ts` | HTTP wrapper with auto-refresh, `Accept-Language`, error normalization | All hooks |
| `DashboardShellClient` + Sidebar/TopNav | `apps/web/components/dashboard/layout/*` | Auth-hydrated shell, nav, breadcrumbs | M26 routes inherit shell from `(dashboard)/layout.tsx` |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper (sorting, server-side pagination, loading skeleton, empty state) | `HolidayTable` (desktop) |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Status pill with color map | Recurring badge ("Recurring" green / "One-time" gray), Inactive badge ("Inactive" gray); type badge uses `Badge` directly (custom color per type) |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Imperative confirm modal | `HolidayDeleteConfirm` |
| `EmptyState`, `LoadingSpinner`, `Pagination`, `SearchInput` | `apps/web/components/shared/*` | Standard table affordances | `HolidayTable`, `HolidayToolbar`, `NotificationList`, `NotificationToolbar` |
| `EmployeeSelect` | `apps/web/components/shared/EmployeeSelect.tsx` | Single-select employee picker (extracted in M25) | Reference pattern for `EmployeeMultiSelect` (not imported directly) |
| `ComboboxField`, `DatePickerField`, `SelectWithError` | `apps/web/components/shared/*` | RHF-bound form fields | `HolidayForm` fields (start/end date pickers, type select, color hex input). Verify exact prop shape at task time; fall back to direct shadcn primitives if API differs. |
| `useAuthStore` | `apps/web/stores/auth.ts` | Hydrated current admin profile | (Read-only — page-level RBAC via `usePermission`) |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue → sonner | Every mutation hook (success / error toasts) |
| `usePermission` | `apps/web/lib/hooks/usePermission.ts` | `can(permission)` gate | Sidebar visibility, action button visibility |
| `cn` | `apps/web/lib/utils.ts` | clsx + tailwind-merge | Every component |
| `formatDate`, `formatDateTime` | `apps/web/lib/date.ts` | Locale-aware date formatting | `date` / `end_date` columns, notification `created_at` rendering |
| `formatNumber` | `apps/web/lib/format.ts` | Locale-aware number | Recipient count, departments count, read/unread stats |
| `useDepartments` (existing) | `apps/web/lib/hooks/dashboard/useEmployees.ts` | List of `{id, name}[]` from `/admin/departments?per_page=100` | `DepartmentMultiSelect`, `HolidayToolbar` (department filter), `BroadcastForm` (department mode) |
| `useEmployeesSelect` (existing) | `apps/web/lib/hooks/dashboard/useEmployees.ts` | List of `{id, name, employee_id}[]` from `/admin/employees?per_page=200` | `EmployeeMultiSelect` |
| shadcn primitives | `apps/web/components/ui/*` | Card, Button, Dialog, AlertDialog, Sheet, DropdownMenu, Avatar, Badge, Input, Label, Textarea, Select, Calendar, Popover, Skeleton, Tooltip, Switch, RadioGroup, Command, Checkbox, Collapsible | Composed throughout — no new primitives installed |
| `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` | `apps/web/i18n/navigation.ts` | Locale-aware routing | URL ↔ filter state sync; `nav-links.ts` link |
| `@hrm/types` shapes | `packages/types/src/holiday/holiday.ts`, `packages/types/src/notification.ts` | `HolidayResource`, `HolidayDepartmentRef`, `HolidayType`, `NotificationResource`, `ApiResponse`, `PaginatedResponse` | Hooks, contracts, components |
| `@hrm/dto` schemas | `packages/dto/src/holiday/*`, `packages/dto/src/notification/*` | `CreateHolidaySchema`, `UpdateHolidaySchema`, `AdminHolidayQuerySchema`, `CreateBroadcastSchema`, `QueryNotificationSchema` | RHF `zodResolver` in `HolidayForm` and `BroadcastForm`; query-string serialization in API client |

---

## Existing Code to Extend

| Artifact | Path | Modification | Why |
|---|---|---|---|
| `apps/web/messages/en.json` | new keys under `holidays.*` and `notifications.*` (~115 keys) | Module-local i18n, parity-locked with `ar.json` | Constitution VI |
| `apps/web/messages/ar.json` | mirror of `en.json` keys with Arabic translations | Same as above | Constitution VI |
| `apps/web/components/shared/StatusBadge.tsx` | If the existing color map doesn't already cover `recurring` / `oneTime` / `inactive` / `targetAll` / `targetDepartment` / `targetIndividual`, extend the map (additive — does not change existing entries) | Map M26 statuses to colors | Spec AC: "Recurring badge shows 'Recurring' (blue) or 'One-time' (gray)" + target-type badges + Inactive badge |

---

## Cross-Module Edits

These are explicit Principle-III-exception edits, scoped here as direct consequences of M26's contract per spec Q1–Q4 and the design-system rule of three. Each is single-line additive (or single-file create with no behavior change to existing code).

| # | File | Change | Why |
|---|---|---|---|
| 1 | `apps/web/lib/permissions.ts` | Append `HOLIDAYS_VIEW`, `HOLIDAYS_CREATE`, `HOLIDAYS_UPDATE`, `HOLIDAYS_DELETE`, `NOTIFICATIONS_VIEW`, `NOTIFICATIONS_SEND`, `NOTIFICATIONS_MANAGE` keys (additive — does not alter existing keys) | Mirror of `apps/api/src/rbac/constants/permissions.ts` keys M26 needs. Without these, `usePermission().can(PERMISSIONS.HOLIDAYS_CREATE)` cannot type-check. |
| 2 | `apps/web/components/dashboard/layout/nav-links.ts` | Append two entries to the `operations` group: `{ key: 'holidays', href: '/holidays', icon: CalendarDays }` after `documents`, and `{ key: 'notifications', href: '/notifications', icon: Bell }` after `holidays` | Routes without sidebar entries are unreachable from the dashboard shell — direct consequence of M26's contract. |
| 3 | `apps/web/components/shared/DepartmentMultiSelect.tsx` | New file. Multi-select chip-combobox over `useDepartments()`. Used 2× in M26 (`HolidayForm` + `BroadcastForm`). | Two callers in two feature folders — placement in `shared/` is simpler than cross-feature import. Rule of three is borderline; this is a pragmatic exception scoped to M26. If a future module needs a single-select department picker, the same file gains a `mode: 'single' | 'multi'` prop or a sibling `DepartmentSelect.tsx` is added. |

These changes ship inside the M26 PR. The PR description must call them out explicitly per Principle III. None of them require backend changes, migrations, or i18n key additions outside the M26-owned files.

---

## File Inventory

### Files to Create

**App routes (4):**
- `apps/web/app/[locale]/(dashboard)/holidays/page.tsx` — Server component; reads `searchParams`, calls `apiFetch` server-side for the initial list, renders `HolidaysPageClient`.
- `apps/web/app/[locale]/(dashboard)/holidays/holidays-page-client.tsx` — Client component; owns table state (TanStack Query hooks), filter URL sync, dialog open/close.
- `apps/web/app/[locale]/(dashboard)/notifications/page.tsx` — Server component; reads `searchParams`, calls `apiFetch` server-side for the initial broadcast history, renders `NotificationsPageClient`.
- `apps/web/app/[locale]/(dashboard)/notifications/notifications-page-client.tsx` — Client component; owns accordion state (`useState<string | null>`), broadcast form expand/collapse, filter URL sync.

**Holiday components (5):**
- `apps/web/components/dashboard/holidays/HolidayTable.tsx` — Wraps `DataTable`; columns Name (with leading color dot), Date (range when end_date is set), Type (colored badge), Recurring (badge), Departments (chip cap-and-overflow), Description, Actions overflow menu. Inactive rows muted with `opacity-60` + Inactive badge. Hidden at `< md` via `hidden md:block`.
- `apps/web/components/dashboard/holidays/HolidayMobileCard.tsx` — Card layout for `< md` swap; same data, vertical stack with name + color dot, date row, type + recurring badges, departments chip wrap, overflow menu. Visible only at `< md` via `md:hidden`.
- `apps/web/components/dashboard/holidays/HolidayForm.tsx` — Dialog + RHF + Zod (`CreateHolidaySchema | UpdateHolidaySchema`); fields per spec Component Specifications (name, date, end_date, description, type, is_recurring, is_paid, color, is_active, departments[]). `defaultValues?: HolidayResource` switches to edit mode. Submit → `useCreateHoliday` or `useUpdateHoliday(id)` mutation → toast + close + invalidate. End-date helper text reads "Optional — leave empty for a single-day holiday". Recurring + multi-year end_date triggers `holidays.form.recurringCrossYearError` (R3).
- `apps/web/components/dashboard/holidays/HolidayToolbar.tsx` — Search input (debounced via `SearchInput`), Year select (current year ±2), Type select (client-side filter — R4), Recurring select (All / Recurring / One-time), Department single-select (filter), "Show inactive" toggle (`Switch`), "Add Holiday" button (`Plus` icon, gated by `HOLIDAYS_CREATE`).
- `apps/web/components/dashboard/holidays/HolidayDeleteConfirm.tsx` — Wraps shared `ConfirmDialog` with i18n: title `holidays.delete.title`, body `holidays.delete.message` with `{name}` interpolation, confirm `holidays.delete.confirm`. Triggers `useDeleteHoliday`.

**Notification components (7):**
- `apps/web/components/dashboard/notifications/NotificationList.tsx` — Card grid (vertical stack, max width capped). Owns `openCardId` state via `useState<string | null>`; passes down `isOpen` + `onToggle` to each card. Single-open invariant enforced here (opening a new card sets `openCardId` to that id, closing the previous via reactive state).
- `apps/web/components/dashboard/notifications/NotificationCard.tsx` — Card with header (title, target badge, sent date) + body preview + chevron. Expanded state slides down a panel (Tailwind `data-[state=open]` + height/opacity transitions; uses shadcn `Collapsible` primitive). Panel shows: full body, target detail (departments named or employees named, capped at 10 with `+N more`), stat row (`recipients_count`, `read_count`, `unread_count` when present).
- `apps/web/components/dashboard/notifications/NotificationToolbar.tsx` — Search (debounced), Type select (M13 enum: announcement/reminder/alert/system — R1), Target type select (all/department/individual — keeps M26's three; `position` not exposed — R2).
- `apps/web/components/dashboard/notifications/BroadcastForm.tsx` — Collapsible card above the list. RHF + Zod (`CreateBroadcastSchema`). Fields: title (max 255), body (max 2000 with character count), type, BroadcastTargetField, BroadcastRecipientPreview, Send button (gated by `NOTIFICATIONS_SEND`). Submit → `useBroadcastNotification` → toast (`notifications.broadcast.success` with `{count}`) → reset form → close → invalidate notifications list.
- `apps/web/components/dashboard/notifications/BroadcastTargetField.tsx` — Radio group (3 options) with conditional `DepartmentMultiSelect` (when "Specific Departments") or `EmployeeMultiSelect` (when "Individual Employees"). Validates "at least one" via Zod superRefine.
- `apps/web/components/dashboard/notifications/BroadcastRecipientPreview.tsx` — Reads the current target mode + selections; calls `useRecipientCountForDepartments(deptIds)` (parallel-fan-out hook) when `department` mode. Renders one of three localized preview strings.
- `apps/web/components/dashboard/notifications/EmployeeMultiSelect.tsx` — Multi-select chip combobox over `useEmployeesSelect()`. Mirrors `EmployeeSelect`'s typeahead pattern but multi. Stays here until rule-of-three is met.

**New shared component (1):**
- `apps/web/components/shared/DepartmentMultiSelect.tsx` — Multi-select chip combobox over `useDepartments()`. Cross-module edit #3 — see above.

**API client (2):**
- `apps/web/lib/api/dashboard/holidays.ts` — `listHolidays`, `getHoliday`, `createHoliday`, `updateHoliday`, `deleteHoliday`. All call `apiFetch`. Query-string serialization via `URLSearchParams` per `apps/web/.claude/rules/api-client.md`.
- `apps/web/lib/api/dashboard/notifications.ts` — `listNotifications`, `getNotification`, `broadcastNotification`, `getRecipientCountForDepartments` (parallel-fan-out helper that issues N `/admin/employees?department_id=X&per_page=1` calls and sums `meta.total`).

**Hooks (2):**
- `apps/web/lib/hooks/dashboard/useHolidays.ts` — `useHolidays`, `useHoliday`, `useCreateHoliday`, `useUpdateHoliday`, `useDeleteHoliday`. Each mutation invalidates per the rules in `contracts/holidays.api.ts`. 422 errors map to `setError` for callers using RHF.
- `apps/web/lib/hooks/dashboard/useNotifications.ts` — `useNotifications`, `useNotification`, `useBroadcastNotification`, `useRecipientCountForDepartments`. Each mutation invalidates per `contracts/notifications.api.ts`.

**Pure helper (1):**
- `apps/web/lib/helpers/computeBroadcastRecipientPreview.ts` — `computeBroadcastRecipientPreview(targetMode, deptCounts, individualIds): BroadcastRecipientPreview`. Pure function; no side effects.

**Translation keys (2 files modified, ~115 new keys per locale):**
- `apps/web/messages/en.json` — `holidays.*` (~80 keys) + `notifications.*` (~35 keys) per spec.md Translation Keys section, with R1 corrections (notification type enum: `announcement / reminder / alert / system`).
- `apps/web/messages/ar.json` — Arabic translations of the exact same key set.

**Tests (per Constitution V — frontend-adapted):**
- `apps/web/lib/helpers/__tests__/computeBroadcastRecipientPreview.test.ts` — `all`, `department` (0/1/N depts), `individual` (0/1/N employees), nullish guard.
- `apps/web/components/dashboard/holidays/__tests__/HolidayForm.test.tsx` — required-field validation, edit-mode prefill, `end_date < date` cross-field rule, recurring-cross-year refinement (R3), color hex validation, multi-department serialization (`[]` vs `null`), 422 → `setError` mapping.
- `apps/web/components/dashboard/holidays/__tests__/HolidayTable.test.tsx` — column rendering, type-badge color mapping (public / religious / national / company), recurring-badge mapping, departments-chip cap-and-overflow rendering, "Show inactive" toggle wires `?include_inactive=true`, mobile card swap at `< 768 px`, **client-side type filter** (R4).
- `apps/web/components/dashboard/notifications/__tests__/BroadcastForm.test.tsx` — discriminated-union target-mode validation, conditional picker visibility, character-count display, 422 → `setError`.
- `apps/web/components/dashboard/notifications/__tests__/NotificationCard.test.tsx` — accordion open/close, single-open invariant, target detail rendering, stat row rendering when read/unread present and hidden when absent.

### Files to Modify

**Frontend (i18n + cross-module edits, justified above):**
- `apps/web/messages/en.json` — add `holidays.*` and `notifications.*` namespaces.
- `apps/web/messages/ar.json` — add the parallel keys.
- `apps/web/components/shared/StatusBadge.tsx` — extend color map for `recurring` / `oneTime` / `inactive` / `targetAll` / `targetDepartment` / `targetIndividual` (additive — verify whether any exist; if so, skip).
- `apps/web/lib/permissions.ts` — extend with `HOLIDAYS_*` + `NOTIFICATIONS_*` constants — Cross-Module Edit #1.
- `apps/web/components/dashboard/layout/nav-links.ts` — append `holidays` + `notifications` entries — Cross-Module Edit #2.

**Documentation:**
- `docs/STATUS.md` — when M26 ships, update its row to `complete`.

### Files to Delete

(none)

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| (none) | n/a | n/a |

The three cross-module edits (`lib/permissions.ts` extension + `nav-links.ts` extension + `DepartmentMultiSelect` placement in `shared/`) are not Principle-III violations — they fall under the documented exception clause ("Cross-module edits are permitted only when explicitly scoped in the feature's `plan.md` under 'Files to Modify' AND the edit is a direct consequence of the feature's contract"). All three are listed above; reviewer approval of the M26 PR includes approval of all three.

The plan-time enum drift (R1: notification type) is not a Principle-II violation because (a) no clarification ratified the spec's stale enum, and (b) the corrective action — using the M13 backend enum — is documented as research and surfaced in the implementation, not silently ignored. The spec's Translation Keys section will be updated to match by the implementation PR.

The `position` target-type omission (R2) is intentional — keeping M26's UI to the three target types ratified in spec Q3. Adding `position` would require a new clarification.

---

## Open Questions / Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | **Notification type enum drift** — spec text reads `general / announcement / request_update / system`; M13 backend ships `announcement / reminder / alert / system`. | Backend wins. Form options + translation keys + Type filter use the M13 enum. The spec's Translation Keys section is updated as part of the implementation PR (Principle II — corrective edit, not silent override). Reviewer must verify the `notifications.type.*` keys in `en.json` / `ar.json` match the M13 enum values. |
| R2 | **`target_type=position` exists in M13 backend** but M26's ratified clarification keeps three target types (`all`, `department`, `individual`). | Position branch intentionally not exposed. If a deployment needs it, file a follow-up spec. Documented for reviewer awareness. |
| R3 | **Holiday recurring-cross-year refinement** — `CreateHolidaySchema` rejects recurring holidays whose `end_date` year differs from `date`. Spec didn't surface this. | The form catches the Zod refinement and renders `holidays.form.recurringCrossYearError` near the `end_date` field. Helper text "Recurring holidays must end in the same year" appears under `is_recurring` when `is_recurring=true` and `end_date` is set. |
| R4 | **Holiday `type` is not a backend filter param** — `AdminHolidayQuerySchema` has no `type`. | Type filter operates **client-side** over the cached page results. Acceptable because typical year holiday counts are < 100 (we set `per_page=100` so a year fits in one request). For deployments crossing this, a backend extension is the future fix — track as a follow-up. |
| R5 | **V2 design-system divergence** consistent with M25 — V2-via-Tailwind+shadcn (no class porting). M24 explicitly chose plain shadcn; M25 chose V2; M26 chose V2 to match M25. | Tracked. A future platform-wide migration is a separate effort. |
| R6 | **`DepartmentMultiSelect` placement in `shared/`** is borderline rule-of-three (only 2 callers in M26). | Pragmatic exception. If a future module needs a single-select department picker, the same file gains a `mode` prop or a sibling `DepartmentSelect.tsx` is added. |
| R7 | **Recipient-preview multi-dept aggregation** uses N parallel `/admin/employees?department_id=X&per_page=1` calls. | Acceptable for typical deployments (≤ 20 departments). N-call latency stays under 600 ms at p95. If a deployment exceeds 30 departments, switch to a single-call backend extension (`?department_ids=...`). |
| R8 | **`ComboboxField` / `DatePickerField` / `SelectWithError` shared components** exist in `components/shared/` but their exact prop shapes need verification at task time. | Verify in the first form-implementation task. Fallback path is direct shadcn primitives + RHF `Controller` (well-trodden by M24/M25). |
| R9 | **Notification card `target_ids` resolution** — for the expanded panel's "department names" and "employee names" lists, the API returns only UUIDs. | Reuse `useDepartments()` and `useEmployeesSelect()` to hydrate names client-side (cache shared across the page). For position UUIDs (R2), the panel falls back to "(unknown target)" — should never appear since M26 doesn't create position-targeted broadcasts, but the M13 backend could have legacy data. |

---

**Plan complete.** Phase 0 research and Phase 1 contracts are in their own files; this document is the index. Next step: `/speckit-tasks 026`.
