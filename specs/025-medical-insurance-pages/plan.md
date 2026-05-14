# Implementation Plan: M25 — Medical Insurance Pages

**Branch**: `feature/025-Medical-Pages` | **Date**: 2026-05-06 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/025-medical-insurance-pages/spec.md`

---

## Summary

Build the HR Dashboard Medical Insurance management page. Single-route module at `/medical-insurance` consuming the shipped M12 admin API. The page composes the **V2 design-system layout** ratified in spec Q2: page header (title + subtitle + Export/Add actions), 5-tile stat summary row (Total · Done · Pending · Not Applicable · Total Annual Cost), chip-row status filter with per-status counts, toolbar (debounced search + sort segmented control + filter dropdown + export), desktop data table with employee avatar+name+id cells and colored status badges, and a mobile card grid below 768 px. A single dialog form drives both create and edit (no separate detail view per spec Q3). Currency renders via the existing `formatCurrency` helper using the M14 settings code with `'EGP'` fallback (spec Q4). Access is gated by `AdminGuard` only — no permission flag (spec Q5).

The user attached the `HRM Platform Design System-handoff (1).zip` bundle. Per spec Q2, M25 adopts the V2 layout pattern from `dashboard-v2/EmployeesV2.jsx`, but per the apps/web styling rules the V2 visual is **realized as Tailwind utility compositions on existing shadcn primitives**, not as raw CSS class porting (`.toolbar-v2`, `.data-table-v2`, etc. do not appear in the source). See [research.md §4](./research.md) for the full mapping. This is a deliberate divergence from M24's plain-shadcn approach (recorded as R1).

Module is **frontend only** — M12 was clarified up-front so zero backend gaps were discovered (contrast with M24, which needed two cross-module M11 extensions). Two small Principle-III-exception cross-module edits ship in this PR: (1) extracting `EmployeeSelect` from `components/dashboard/assets/` to `components/shared/` per the design-system rule of three; (2) adding the `medical-insurance` entry to `components/dashboard/layout/nav-links.ts`.

---

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS

**Primary Dependencies**:
- Next.js 15 App Router (React 19) + shadcn/ui + Tailwind CSS
- TanStack Query v5 (server state) + TanStack Table v8 (existing `DataTable`)
- React Hook Form + Zod (`zodResolver`; schemas re-exported from `@hrm/dto/medical-record`)
- next-intl (i18n; `en` + `ar` lockstep)
- Zustand (`useAuthStore`, `useUIStore`)
- lucide-react (icons; `HeartPulse` for nav, `Users`, `Check`, `Clock`, `Slash`, `Wallet`, `Plus`, `Download`, `MoreHorizontal`, `Search`, `Filter`)
- sonner (toast — accessed only via `useUIStore.pushToast`)

**Storage**: N/A — frontend module. All persistence via M12 REST endpoints.

**Testing**: Vitest + React Testing Library for hooks, form, helpers (`computeMedicalRecordStats`, status-badge mapping, monthly-cost auto-calc behavior). No e2e scope per Constitution V (deferred to M32).

**Target Platform**: Modern evergreen browsers (Chrome 120+, Safari 17+, Firefox 120+). Full mobile parity at 375 px including the table-to-card-grid swap and a stacked toolbar.

**Project Type**: Web — frontend route module within the existing Turborepo `apps/web/` workspace.

**Performance Goals**: List TTFP < 200 ms after data; stat tiles compute in < 50 ms client-side from the cached `?limit=100` payload (research §2); form open / close < 100 ms; mutation round-trip toast < 1 s on local network.

**Constraints**: NON-NEGOTIABLE bilingual (en + ar) at parity per Constitution VI; logical CSS only (`ms-` / `me-` / `ps-` / `pe-`); no `tenant_id`; `apiFetch` is the only HTTP entry point for JSON requests; no new shadcn primitives (existing ones only per `apps/web/.claude/rules/design-system.md`).

**Scale/Scope**: 1 route, 1 server component + 1 client wrapper, 5 feature components (`MedicalRecordTable`, `MedicalRecordMobileCard`, `MedicalRecordForm`, `MedicalRecordStats`, `MedicalRecordFilterChips`), 1 API client module, 1 hook module, 1 pure helper (`computeMedicalRecordStats`), ~50 new translation keys per locale (~100 total), plus the 1-file extraction of `EmployeeSelect` and 1-line `nav-links.ts` addition.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no new violations.*

| # | Principle | Status | Notes |
|---|---|---|---|
| I | CLAUDE.md Integrity | ✅ Pass | M25 is a feature PR; CLAUDE.md is **not** edited. The plan workflow's `update-agent-context.sh` step is skipped per the constitution's deferred TODO at the top of `.specify/memory/constitution.md`. The PR description will assert "CLAUDE.md unchanged" and the pre-PR checklist (`git diff origin/main -- CLAUDE.md` returns empty) runs before review. |
| II | Spec-Driven Development | ✅ Pass | spec.md → /speckit-clarify (5 Q/A, Session 2026-05-06) → plan.md (this file) → tasks.md (next) → analyze → implement. No ratified-clarification deviations in this plan. |
| III | Module Scope Discipline | ✅ Pass with two explicit cross-module edits | M25 owns `apps/web/app/[locale]/(dashboard)/medical-insurance/**`, `apps/web/components/dashboard/medical-insurance/**`, `apps/web/lib/api/dashboard/medical-records.ts`, `apps/web/lib/hooks/dashboard/useMedicalRecords.ts`, `apps/web/lib/helpers/computeMedicalRecordStats.ts`, plus `apps/web/messages/{en,ar}.json` keys under `medicalInsurance.*`. **Two single-line cross-module edits** (justified under Principle III's exception clause): (1) extract `EmployeeSelect` from `components/dashboard/assets/` → `components/shared/` (rule of three: M21 + M24 + M25); (2) append a `medical-insurance` entry to `components/dashboard/layout/nav-links.ts` (a route without a sidebar entry is unreachable). Both are direct consequences of M25's contract and are listed under "Cross-Module Edits" below. **No Prisma migrations, no API edits.** |
| IV | Architectural Conventions Are Normative | ✅ Pass | RSC by default; client boundaries only where state/effects are required (page wrapper, dialogs, form). Logical CSS only. Existing shadcn primitives only — **no new shadcn primitives installed**. `apiFetch` for every JSON request. Named function exports for the API client (per M24 plan note — codebase convention beats spec illustration's object pattern). **V2 design-system divergence:** spec Q2 ratified V2 layout adoption. Per `apps/web/.claude/rules/styling.md` and `design-system.md`, the V2 visual is realized as Tailwind utility compositions on existing shadcn primitives (Card, Button, Badge, Avatar, etc.) using design tokens from `app/globals.css` — **no raw `.toolbar-v2` / `.data-table-v2` class names** appear in source. This is a layout-pattern adoption, not a CSS port. Recorded as R1. |
| V | Service-Layer Test Coverage | ✅ Pass (frontend-adapted) | No Nest services — frontend module. Vitest + RTL coverage: (a) `computeMedicalRecordStats(records)` — 0 records, mixed statuses, all-done, totalAnnualCost rounding; (b) `MedicalRecordForm` — required-field validation, edit-mode prefill, deactivation_date < activation_date cross-field rule, monthly_cost auto-calc + manual-override behavior, 422 → `setError` mapping; (c) `MedicalRecordTable` — column renderers, status-badge color mapping, mobile card swap at < 768 px; (d) `MedicalRecordFilterChips` — chip selection updates URL; "All" clears `?status=`. |
| VI | Bilingual Platform — en + ar (NON-NEGOTIABLE) | ✅ Pass | Every visible string flows through `next-intl`. New keys land in `apps/web/messages/{en,ar}.json` with identical key sets — CI parity check enforces. RTL verified at 375 px and 1280 px in Arabic per [quickstart.md §3-4](./quickstart.md). The `Accept-Language` header on every `apiFetch` call ensures M12 translated 404 / 422 messages flow back in the user's language. The Arabic-rendering acceptance criterion in spec.md is satisfied by the manual smoke and the i18n key-parity check. |

**Result:** No constitution violations. Two cross-module edits are explicit Principle III exceptions, listed under "Cross-Module Edits" below. Complexity Tracking is empty.

---

## Project Structure

### Documentation (this feature)

```text
specs/025-medical-insurance-pages/
├── plan.md                # This file (/speckit-plan output)
├── research.md            # Phase 0 — endpoint reconciliation, V2 mapping, currency source, EmployeeSelect extraction
├── data-model.md          # Phase 1 — frontend type aliases, form schema, query keys
├── contracts/
│   ├── medical-records.api.ts    # TypeScript signatures for client + hooks + query keys
│   └── data-model.types.ts       # MedicalRecordFilterState + MedicalRecordStats local types
├── quickstart.md          # Phase 1 — manual smoke-test script (en + ar + RTL)
└── tasks.md               # /speckit-tasks output (NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
apps/web/
├── app/
│   └── [locale]/
│       └── (dashboard)/
│           └── medical-insurance/                          # NEW (M25 owns)
│               ├── page.tsx                                # Server component — initial list + filters from searchParams
│               └── medical-insurance-page-client.tsx       # Client wrapper — table state, dialogs, filter chips
├── components/
│   ├── ui/                                                 # untouched (shadcn primitives)
│   ├── shared/
│   │   └── EmployeeSelect.tsx                              # NEW (extracted from components/dashboard/assets/) — M25 cross-module edit #1
│   ├── dashboard/
│   │   ├── assets/
│   │   │   └── EmployeeSelect.tsx                          # DELETED — moved to components/shared/
│   │   ├── layout/
│   │   │   └── nav-links.ts                                # MODIFY — add medical-insurance entry — M25 cross-module edit #2
│   │   └── medical-insurance/                              # NEW (M25 owns)
│   │       ├── MedicalRecordTable.tsx                      # Desktop V2 table (DataTable + custom column renderers)
│   │       ├── MedicalRecordMobileCard.tsx                 # Mobile card (< 768 px)
│   │       ├── MedicalRecordForm.tsx                       # Dialog form for create + edit (RHF + zodResolver)
│   │       ├── MedicalRecordStats.tsx                      # 5-tile summary row
│   │       └── MedicalRecordFilterChips.tsx                # Chip-row status filter
├── lib/
│   ├── api/
│   │   ├── client.ts                                       # untouched
│   │   └── dashboard/
│   │       └── medical-records.ts                          # NEW (M25)
│   ├── hooks/
│   │   └── dashboard/
│   │       └── useMedicalRecords.ts                        # NEW (M25)
│   └── helpers/
│       └── computeMedicalRecordStats.ts                    # NEW (M25) — pure helper
└── messages/
    ├── en.json                                             # MODIFY — add medicalInsurance.* namespace
    └── ar.json                                             # MODIFY — mirror keys

apps/web/components/dashboard/assets/AssetForm.tsx           # MODIFY — update EmployeeSelect import path
apps/web/components/dashboard/assets/AssignDialog.tsx        # MODIFY — update EmployeeSelect import path (verify file uses it; otherwise skip)
```

**Structure Decision**: Web-app feature module. Owns the `(dashboard)/medical-insurance/**` route segment and the matching `components/dashboard/medical-insurance/` folder. No new shadcn primitives. Two single-line cross-module edits (`EmployeeSelect` extraction + `nav-links.ts` entry) are scoped here under Principle III's exception clause and documented below.

---

## Phase 0 — Outline & Research

Outputs: [research.md](./research.md). Highlights:

1. **Endpoint reconciliation against M12** — zero gaps discovered. M12 was clarified before M25 (per spec Q1) so all endpoints, enums, and response shapes match exactly. Contrast with M24's two M11 extensions.
2. **Stat-tile computation** — Option 1 chosen: separate `?limit=100` cache call keyed `['medical-records', 'stats']`, aggregated client-side via `computeMedicalRecordStats`. Switch to backend `meta` extension if a deployment exceeds 100 records (R2).
3. **Currency formatting** — `formatCurrency(amount, locale, code)` already exists in `lib/format.ts`. Read code from `useSettings()?.currency_code ?? 'EGP'`. Track as R3 if M14 hasn't shipped the field yet.
4. **V2 design-system styling — port vs compose** — compose chosen. V2 layout is realized via Tailwind utilities + existing shadcn primitives, NOT by porting `.toolbar-v2`-style class names (forbidden by `apps/web/.claude/rules/styling.md`). Full mapping in [research.md §4](./research.md#4-v2-design-system-styling--port-vs-compose).
5. **EmployeeSelect — third caller, extraction decision** — extract to `components/shared/EmployeeSelect.tsx` per design-system rule of three. M24's import path updates in this PR.
6. **Sidebar nav placement** — add a single line to `components/dashboard/layout/nav-links.ts`. Icon `HeartPulse` from `lucide-react`. Position after `documents`, before `settings`.
7. **Permission gating** — `AdminGuard` only per spec Q5. No `usePermission` calls. Sidebar entry unconditional.

---

## Phase 1 — Design & Contracts

### Data model (frontend types)

See [data-model.md](./data-model.md). All shapes mirror M12 response envelopes; types come from `@hrm/types/medical-record` with M25-local interfaces only for purely client-side concerns:

- `MedicalRecordFilterState` — URL-syncable filter state (search, status, relation, sort, page, limit).
- `MedicalRecordStats` — `{ total, done, pending, notApplicable, totalAnnualCost }` computed from the unbounded `?limit=100` cache call.
- TanStack Query key factory `medicalRecordsKeys` with `all` / `lists` / `list(filters)` / `stats` / `details` / `detail(id)` / `byEmployee(employeeId)`.

### Interface contracts

See `contracts/`. Each file declares the TypeScript signatures of the API client functions and TanStack Query hooks the components consume — agreed in advance so component authors and hook authors can work in parallel.

| File | Owns |
|---|---|
| `contracts/medical-records.api.ts` | `listMedicalRecords`, `getMedicalRecord`, `getMedicalRecordsByEmployee`, `createMedicalRecord`, `updateMedicalRecord`, `deleteMedicalRecord`, `computeMedicalRecordStats` (pure helper), `useMedicalRecords`, `useMedicalRecord`, `useMedicalRecordsByEmployee`, `useMedicalRecordStats`, `useCreateMedicalRecord`, `useUpdateMedicalRecord`, `useDeleteMedicalRecord`, `medicalRecordsKeys` factory, mutation invalidation rules. |
| `contracts/data-model.types.ts` | `MedicalRecordFilterState`, `MedicalRecordStats` local type aliases referenced from the API contract. |

### Quickstart

See [quickstart.md](./quickstart.md). Manual smoke-test checklist after `pnpm dev` covering English + Arabic + 375 px mobile, plus an RTL grep checklist, i18n parity verification, and the test-suite list.

### Agent context update

**Skipped** per Constitution Principle I. The script `.specify/scripts/bash/update-agent-context.sh` writes to `CLAUDE.md`; the constitution forbids feature PRs from mutating `CLAUDE.md`. The plan-template step is documented as a deferred TODO at the top of `.specify/memory/constitution.md`. The plan-time discoveries that would warrant agent-context updates (V2 styling approach, the `EmployeeSelect` extraction decision, the stats-aggregation approach) are captured in `research.md` and `contracts/` instead.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch`, `API_BASE`, `ApiError` | `apps/web/lib/api/client.ts` | HTTP wrapper with auto-refresh, `Accept-Language`, error normalization | All hooks |
| `DashboardShellClient` + Sidebar/TopNav | `apps/web/components/dashboard/layout/*` | Auth-hydrated shell, nav, breadcrumbs | M25 route inherits shell from `(dashboard)/layout.tsx` |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper (sorting, server-side pagination, loading skeleton, empty state) | `MedicalRecordTable` (desktop) |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Status pill with color map | Insurance Status column (`done` → green, `pending` → yellow, `not_applicable` → gray). Extend the color map at task time if `not_applicable` isn't already defined. |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Imperative confirm modal | Record delete |
| `EmptyState`, `LoadingSpinner`, `Pagination`, `SearchInput` | `apps/web/components/shared/*` | Standard table affordances | `MedicalRecordTable`, `MedicalRecordStats` (loading skeleton), toolbar |
| `ComboboxField`, `DatePickerField`, `SelectWithError` | `apps/web/components/shared/*` | RHF-bound form fields | `MedicalRecordForm` fields (verify exact prop shape at task time; fall back to direct shadcn primitives if API differs) |
| `useAuthStore` | `apps/web/stores/auth.ts` | Hydrated current admin profile | (Read-only — no permission gating per spec Q5) |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue → sonner | Every mutation hook (success / error toasts) |
| `cn` | `apps/web/lib/utils.ts` | clsx + tailwind-merge | Every component |
| `formatDate`, `formatDateTime` | `apps/web/lib/date.ts` | Locale-aware date formatting | activation_date / deactivation_date columns |
| `formatCurrency`, `formatNumber` | `apps/web/lib/format.ts` | Locale-aware currency / number | Annual / monthly cost columns, Total Annual Cost stat tile, form-input on-blur preview |
| shadcn primitives | `apps/web/components/ui/*` | Card, Button, Dialog, AlertDialog, Sheet, DropdownMenu, Avatar, Badge, Input, Label, Textarea, Select, Calendar, Popover, Skeleton, Tooltip | Composed throughout — no new primitives installed |
| `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` | `apps/web/i18n/navigation.ts` | Locale-aware routing | URL ↔ filter state sync; `nav-links.ts` link |
| `@hrm/types` shapes | `packages/types/src/medical-record.ts` | `MedicalRecord`, `InsuranceStatus`, `InsuranceRelation`, `CreateMedicalRecordPayload`, `UpdateMedicalRecordPayload`, plus `ApiResponse`, `PaginatedResponse` | Hooks, contracts, components |
| `@hrm/dto` schemas | `packages/dto/src/medical-record/*` | `CreateMedicalRecordSchema`, `UpdateMedicalRecordSchema`, `MedicalRecordQuerySchema` | RHF `zodResolver` in `MedicalRecordForm`; query-string serialization in API client |
| Existing M21 `EmployeeFilterCombobox` pattern | `apps/web/components/dashboard/attendance/EmployeeFilterCombobox.tsx` | Reference for the M24/M25 single-select pattern | Pattern reused (not imported) for `EmployeeSelect`'s typeahead UX |
| Existing M24 `EmployeeSelect` component | `apps/web/components/dashboard/assets/EmployeeSelect.tsx` | Single-select employee picker | **Extracted** to `components/shared/EmployeeSelect.tsx` in this PR — see Cross-Module Edits §1 |

---

## Existing Code to Extend

| Artifact | Path | Modification | Why |
|---|---|---|---|
| `apps/web/messages/en.json` | new keys under `medicalInsurance.*` (~50 keys) | Module-local i18n, parity-locked with `ar.json` | Constitution VI |
| `apps/web/messages/ar.json` | mirror of `en.json` keys with Arabic translations | Same as above | Constitution VI |
| `apps/web/components/shared/StatusBadge.tsx` | If the existing color map doesn't already cover `done` / `pending` / `not_applicable`, extend the map (additive — does not change existing entries) | Map M25 statuses to colors | Spec AC: "Status badges display correct colors (done=green, pending=yellow, not_applicable=gray)" |

---

## Cross-Module Edits

These are explicit Principle-III-exception edits, scoped here as direct consequences of M25's contract per spec Q2 / Q4 and the design-system rule of three. Each is single-line additive (or single-file move with a one-line import update).

| # | File | Change | Why |
|---|---|---|---|
| 1 | `apps/web/components/dashboard/assets/EmployeeSelect.tsx` → `apps/web/components/shared/EmployeeSelect.tsx` | Move file (no behavior change). Update its imports if any reference the old path. | Rule of three: M21 (`EmployeeFilterCombobox` — different name), M24 (`EmployeeSelect` — current location), M25 (third caller). Per `apps/web/.claude/rules/design-system.md`, three-time pattern → extract. |
| 2 | `apps/web/components/dashboard/assets/AssetForm.tsx` (and any other M24 file importing `EmployeeSelect`) | Update import: `@/components/dashboard/assets/EmployeeSelect` → `@/components/shared/EmployeeSelect` | Direct consequence of edit #1. Single-line import update per file. |
| 3 | `apps/web/components/dashboard/layout/nav-links.ts` | Append `{ key: 'medical-insurance', href: '/medical-insurance', icon: HeartPulse, label: 'medicalInsurance.title' }` to the dashboard links array (verify exact array name + ordering at task time) | A route without a sidebar entry is unreachable from the dashboard shell — direct consequence of M25's contract. |

These changes ship inside the M25 PR. The PR description must call them out explicitly per Principle III. None of them require backend changes, migrations, or i18n key additions outside the M25-owned files.

---

## File Inventory

### Files to Create

**App routes (2):**
- `apps/web/app/[locale]/(dashboard)/medical-insurance/page.tsx` — Server component; reads `searchParams`, calls `apiFetch` server-side for the initial list, renders `MedicalInsurancePageClient`.
- `apps/web/app/[locale]/(dashboard)/medical-insurance/medical-insurance-page-client.tsx` — Client component; owns table state (TanStack Query hooks), filter URL sync, dialog open/close.

**Components (5):**
- `apps/web/components/dashboard/medical-insurance/MedicalRecordTable.tsx` — Wraps `DataTable`; columns Employee (avatar+name+id), Relation, Status, Insurance Number, Annual Cost, Monthly Cost, Activation Date, Actions overflow menu. Row click → opens edit dialog. Hidden at `< md` breakpoint via `hidden md:block`.
- `apps/web/components/dashboard/medical-insurance/MedicalRecordMobileCard.tsx` — Card layout for < 768 px swap; same data, vertical stack with avatar header, status + relation badges, costs grid, activation date, overflow menu. Visible only at `< md` via `md:hidden`.
- `apps/web/components/dashboard/medical-insurance/MedicalRecordForm.tsx` — RHF + Zod (`CreateMedicalRecordSchema | UpdateMedicalRecordSchema`); fields per spec Component Specifications; `defaultValues?: MedicalRecord` switches to edit mode (employee_id input unmounted in edit). Auto-calculates `monthly_cost = annual_cost / 12` until user manually edits monthly. Submit → `useCreateMedicalRecord` or `useUpdateMedicalRecord(id)` mutation → toast + close + invalidate.
- `apps/web/components/dashboard/medical-insurance/MedicalRecordStats.tsx` — 5-tile grid composed from shadcn `Card`. Reads `useMedicalRecordStats()`. Tile order: Total Records · Done (with `% of total`) · Pending · Not Applicable · Total Annual Cost. Skeleton state via `Skeleton` while loading.
- `apps/web/components/dashboard/medical-insurance/MedicalRecordFilterChips.tsx` — Row of shadcn `Button variant="outline"` toggles (All / Done / Pending / Not Applicable) with count `Badge` per chip. Selected chip carries `aria-pressed="true"` + active variant. Clicking writes `?status=...` (or removes it for "All"); state synced from URL via `usePathname` + `useRouter`.

**API client (1):**
- `apps/web/lib/api/dashboard/medical-records.ts` — `listMedicalRecords`, `getMedicalRecord`, `getMedicalRecordsByEmployee`, `createMedicalRecord`, `updateMedicalRecord`, `deleteMedicalRecord`. All call `apiFetch`. Query-string serialization via `URLSearchParams` per `apps/web/.claude/rules/api-client.md`.

**Hooks (1):**
- `apps/web/lib/hooks/dashboard/useMedicalRecords.ts` — `useMedicalRecords`, `useMedicalRecord`, `useMedicalRecordsByEmployee`, `useMedicalRecordStats`, `useCreateMedicalRecord`, `useUpdateMedicalRecord`, `useDeleteMedicalRecord`. Each mutation invalidates per the rules in `contracts/medical-records.api.ts`. 422 errors map to `setError` for callers using RHF.

**Pure helper (1):**
- `apps/web/lib/helpers/computeMedicalRecordStats.ts` — `computeMedicalRecordStats(records: MedicalRecord[]): MedicalRecordStats`. Aggregates a record array into the 5 tiles (counts per status + sum of `annual_cost`). Pure function; no side effects.

**Translation keys (2 files modified, ~50 new keys per locale):**
- `apps/web/messages/en.json` — `medicalInsurance.*` (title, columns, filters, status, relation, form, delete) per spec.md Translation Keys section.
- `apps/web/messages/ar.json` — Arabic translations of the exact same key set.

**Tests (per Constitution V — frontend-adapted):**
- `apps/web/lib/helpers/__tests__/computeMedicalRecordStats.test.ts` — 0 records, mixed statuses, all-done, all-pending, totalAnnualCost rounding to 2 decimals.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordForm.test.tsx` — required-field validation, edit-mode prefill, deactivation_date < activation_date cross-field rule, monthly_cost auto-calc + manual override (`monthlyTouched` flag), 422 → `setError` mapping.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordTable.test.tsx` — column rendering, status-badge color mapping (done / pending / not_applicable), row click opens edit dialog, action menu Edit / Delete dispatches.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordFilterChips.test.tsx` — chip selection writes `?status=...`; "All" removes the param; URL sync from initial searchParams.

### Files to Modify

**Frontend (i18n + small touches):**
- `apps/web/messages/en.json` — add `medicalInsurance.*` namespace.
- `apps/web/messages/ar.json` — add the parallel keys.
- `apps/web/components/shared/StatusBadge.tsx` — extend color map for `done` / `pending` / `not_applicable` if not already present (additive only).

**Cross-module edits — Principle III exceptions, justified above:**
- `apps/web/components/dashboard/assets/EmployeeSelect.tsx` — moved (file deletion + creation at new path).
- `apps/web/components/shared/EmployeeSelect.tsx` — created (file move target).
- `apps/web/components/dashboard/assets/AssetForm.tsx` — update `EmployeeSelect` import path. Verify any other M24 file importing it (likely just `AssetForm.tsx` and possibly `AssignDialog.tsx`) and update each.
- `apps/web/components/dashboard/layout/nav-links.ts` — append `medical-insurance` entry.

**Documentation:**
- `docs/STATUS.md` — when M25 ships, update its row to `complete`.

### Files to Delete

- `apps/web/components/dashboard/assets/EmployeeSelect.tsx` — file move target (counted under "Files to Modify" as the move pair).

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| (none) | n/a | n/a |

The two cross-module edits (`EmployeeSelect` extraction + `nav-links.ts` entry) are not Principle-III violations — they fall under the documented exception clause ("Cross-module edits are permitted only when explicitly scoped in the feature's `plan.md` under 'Files to Modify' AND the edit is a direct consequence of the feature's contract"). Both are listed above; reviewer approval of the M25 PR includes approval of both edits.

The V2 design-system divergence from M24 (V2 layout vs plain shadcn) is not a Principle-IV violation — it follows directly from spec Q2's ratified clarification, and the V2 visual is realized via Tailwind + existing shadcn primitives (no new primitives, no raw class names) per the apps/web styling rules. Recorded as R1 for tracking, not justification.

---

## Open Questions / Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | V2 design-system divergence from M24's plain-shadcn approach. M24 explicitly chose NOT to adopt V2; M25 explicitly chose YES (per ratified spec Q2). If a platform-wide V2 migration follows, M24 (and earlier modules) need updating. If V2 stays per-page, the codebase becomes visually inconsistent across modules. | Documented for reviewer awareness. M25 follows the ratified spec Q2; the inconsistency is intentional and tracked. A future platform-wide migration is a separate effort. |
| R2 | Stat-tile counts derive from a `?limit=100` cache call (research.md §2). Deployments with > 100 medical records would see truncated stats. | Acceptable for v1 — typical company has ≤ 200 employees → ≤ ~80 records (1 per enrolled employee + dependents on the few full-family plans). If a deployment crosses the threshold, switch to Option 2 (extend M12 list `meta` with aggregates) — track as a follow-up cross-module edit on M12. |
| R3 | Currency code source — M14 Settings module may not yet expose `currency_code` to the frontend. M21 / M24 also default to `'EGP'`. | Default to `'EGP'` in `formatCurrency` until M14 wires it. Documented in research.md §3. Tracked as a follow-up across modules; when M14 ships the field, all three (M21, M24, M25) pick it up via the shared helper. |
| R4 | `EmployeeSelect` extraction touches M24 (single-line import update in `AssetForm.tsx` and possibly `AssignDialog.tsx`). | Justified under Principle III's exception clause (rule of three). Listed in "Cross-Module Edits" §1 + §2. Reviewer approves both M25 + M24 changes in one PR. |
| R5 | Sidebar nav addition touches M19's `nav-links.ts`. | Justified under Principle III's exception clause (a route without a sidebar entry is unreachable). Listed in "Cross-Module Edits" §3. Single-line additive change. |
| R6 | Spec.md's API client illustration uses object exports (`medicalRecordsApi.list(...)`); codebase convention is named function exports (`listMedicalRecords(...)`). M24 made the same call. | Codebase convention wins. Documented in `contracts/medical-records.api.ts` and called out in Constitution Check IV. Pure code-style alignment — no behavior change. |
| R7 | `ComboboxField` / `DatePickerField` / `SelectWithError` shared components exist in `components/shared/` but their exact prop shapes need verification at task time. If they don't fit, fall back to direct shadcn primitives + RHF `Controller`. | Verify in the first form-implementation task. Fallback path is well-trodden — no spec impact. |

---

**Plan complete.** Phase 0 research and Phase 1 contracts are in their own files; this document is the index. Next step: `/speckit-tasks 025`.
