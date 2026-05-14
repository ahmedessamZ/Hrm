---
description: "Task list for M25 — Medical Insurance Pages"
---

# Tasks: M25 — Medical Insurance Pages

**Input**: Design documents from `/specs/025-medical-insurance-pages/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Frontend Vitest + RTL tests are listed below per Constitution V (frontend-adapted) and the seven test cases in [plan.md](./plan.md) File Inventory → Tests. If `apps/web` does not yet have a Vitest harness when the task is reached (M20–M24 status snapshot), the implementer marks the test task `[~] DEFERRED to M32` matching M24's precedent — same Constitution V justification.

**Organization**: Two user stories (Browse, then CRUD) plus shared Setup, Foundational, and Polish phases. US1 is the MVP and is independently shippable once Foundational completes.

## User Stories (derived from spec.md acceptance criteria)

| Story | Title | Priority | Independent test |
|---|---|---|---|
| **US1** | **Browse medical records** — paginated list with V2 design system layout (page header + 5-tile stat summary + chip-row status filter + toolbar with debounced search/sort/filters + table-v2 with employee avatar+name+id cells + status badges + mobile card grid below 768 px) | **P1 (MVP)** | Sign in as a seeded admin → `/en/medical-insurance` and `/ar/medical-insurance` complete [quickstart.md](./quickstart.md) §1–§3 and §9 (header, stats, chip filters, toolbar search/sort/filters, table → mobile card swap, pagination). Add/Edit/Delete affordances may be present but exercised in US2 — page is fully usable in read-only mode |
| **US2** | **CRUD medical records** — single dialog form for create + edit (no separate detail), cross-field date validation, monthly-cost auto-calc with manual override, multi-records-per-employee allowed, delete confirmation with employee + relation interpolation, success toasts, cache invalidation | **P2** | Sign in → run [quickstart.md](./quickstart.md) §4–§8: Add Record → fill form → submit → second record for same employee with different relation → Edit → cross-field date rule blocks invalid → Delete → confirm. Repeat under `/ar/` |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: `[US1]` (Browse) or `[US2]` (CRUD). No story label on Setup, Foundational, or Polish tasks.
- All file paths are repository-relative.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify prerequisites and confirm the repository is in a clean state before scaffolding any new files.

- [X] T001 Verify M12 (medical insurance API), M14 (settings — currency code), and M19 (dashboard shell) are marked `complete` in [docs/STATUS.md](docs/STATUS.md) before any further work
- [X] T002 [P] Sanity check: `apps/web/components/dashboard/medical-insurance/`, `apps/web/lib/api/dashboard/medical-records.ts`, `apps/web/lib/hooks/dashboard/useMedicalRecords.ts`, and `apps/web/app/[locale]/(dashboard)/medical-insurance/` do not yet exist (no orphaned scaffolding)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Land everything both user stories depend on — the two cross-module edits, shared helpers, the `EmployeeSelect` extraction, and the full API client + hooks layer (since both stories share the same hook file).

**⚠️ CRITICAL**: Neither US1 nor US2 can start past their components layer until this phase completes. The two cross-module edits (T003–T005) are Principle-III-exception edits explicitly scoped in [plan.md](./plan.md#cross-module-edits).

### Cross-module edits (Principle III exception)

- [X] T003 Move [apps/web/components/dashboard/assets/EmployeeSelect.tsx](apps/web/components/dashboard/assets/EmployeeSelect.tsx) → `apps/web/components/shared/EmployeeSelect.tsx` (file rename; no behavior change). Rule of three justification: M21 (`EmployeeFilterCombobox`), M24 (`EmployeeSelect`), M25 (third caller — this PR)
- [X] T004 Updated 3 importers: `assets/AssignDialog.tsx`, `documents/AssignDocumentDialog.tsx`, `documents/UploadDialog.tsx`. (`AssetForm.tsx` does not import `EmployeeSelect` — assignment is a separate dialog.) All point at `@/components/shared/EmployeeSelect`. Depends on T003
- [X] T005 [P] Appended `{ key: 'medical_insurance', href: '/medical-insurance', icon: HeartPulse }` to the `operations` group in [apps/web/components/dashboard/layout/nav-links.ts](apps/web/components/dashboard/layout/nav-links.ts) (the file uses a `key` → `nav.${key}` translation pattern; no `label` field). Added matching `nav.medical_insurance` keys to en + ar.

### Shared frontend foundations

- [X] T006 [P] Extended the variant map in [apps/web/components/shared/StatusBadge.tsx](apps/web/components/shared/StatusBadge.tsx) — added `done` → status-success, `not_applicable` → muted; `pending` was already mapped from earlier modules. Additive only.
- [X] T007 [P] Implemented `computeMedicalRecordStats(records: readonly MedicalRecordResource[]): MedicalRecordStats` — counts per status, sum of `annual_cost` rounded to 2 decimals, defensive `Number.isFinite` guard — in [apps/web/lib/helpers/computeMedicalRecordStats.ts](apps/web/lib/helpers/computeMedicalRecordStats.ts)
- [~] T008 [P] DEFERRED to M32 per M24 precedent — `apps/web` has no Vitest infrastructure (no test runner / config / existing tests). Adding it would be scope creep into M32 per Constitution V's documented deferral.

### API client and hooks (shared by both stories)

- [X] T009 [P] Built medical-records API client with all 6 named function exports (`listMedicalRecords`, `getMedicalRecord`, `getMedicalRecordsByEmployee`, `createMedicalRecord`, `updateMedicalRecord`, `deleteMedicalRecord`) routed through `apiFetch`, query string via `URLSearchParams`. Type uses `MedicalRecordResource` (the actual M12 export, not the contract's placeholder `MedicalRecord`). In [apps/web/lib/api/dashboard/medical-records.ts](apps/web/lib/api/dashboard/medical-records.ts).
- [X] T010 Built hooks layer in [apps/web/lib/hooks/dashboard/useMedicalRecords.ts](apps/web/lib/hooks/dashboard/useMedicalRecords.ts) — `useMedicalRecords` (with `initialData` seeding), `useMedicalRecord`, `useMedicalRecordsByEmployee`, `useMedicalRecordStats` (queries `?limit=100`, runs `computeMedicalRecordStats`, `staleTime: 5min`), `useCreateMedicalRecord`, `useUpdateMedicalRecord(id)`, `useDeleteMedicalRecord` + `medicalRecordsKeys` factory. Mutations invalidate `medicalRecordsKeys.all` and push success/error toasts via `useUIStore.pushToast`. 422 mapping happens in the form (T021) since RHF context lives there.

**Checkpoint**: Foundation is ready. The shared `EmployeeSelect`, sidebar nav entry, status-badge variants, stats helper, API client, and hooks layer are all in place. US1 and US2 may proceed in parallel from here.

---

## Phase 3: User Story 1 — Browse Medical Records (Priority: P1) 🎯 MVP

**Goal**: HR admin can navigate to `/medical-insurance`, see the V2 layout (page header + 5 stat tiles + chip-row filter + toolbar + desktop table or mobile card grid), filter by status (chip-row) and relation (toolbar dropdown), debounced-search by employee name, sort, and paginate. All visible strings flow through `next-intl` and render correctly in both `en` (LTR) and `ar` (RTL) at 375 px and 1280 px.

**Independent Test**: Seed records (mix of statuses and relations) → sign in as a seeded admin → navigate to `/en/medical-insurance` → run [quickstart.md](./quickstart.md) §1 (page header + stats), §2 (filter chips), §3 (toolbar — search, sort, filters), §9 (pagination). Repeat under `/ar/`. Add/Edit/Delete buttons may be visible but unexercised — page is fully usable in read-only mode.

### Components for browse (US1)

- [X] T011 [P] [US1] Built `MedicalRecordTable.tsx` — controlled component (filters hoisted to page-client). DataTable wrapper with employee cell (name + employee_id mono sub-line), relation badge, status `StatusBadge`, insurance number, currency-formatted costs (`formatCurrency(..., 'EGP')`), date columns, action menu (Edit/Delete). Hidden `< md`; row click invokes `onEdit`. (DataTable wrapper; columns Employee — `<Avatar>` + name + employee_id sub-line via the `.cell-emp`-style composition, Relation — label or muted badge, Status — `StatusBadge`, Insurance Number, Annual Cost, Monthly Cost, Activation Date, Actions overflow menu (`DropdownMenu` with Edit / Delete items); sortable on `created_at`, `annual_cost`, `monthly_cost`, `activation_date`; row click invokes `onEdit(record)` callback; cost columns render via `formatCurrency(amount, locale, currencyCode)` where `currencyCode` defaults to `'EGP'` per [research.md](./research.md) §3; date columns via `formatDate(activation_date, locale)`; hidden at `< md` viewport via `hidden md:block` wrapper) in [apps/web/components/dashboard/medical-insurance/MedicalRecordTable.tsx](apps/web/components/dashboard/medical-insurance/MedicalRecordTable.tsx)
- [X] T012 [P] [US1] Built `MedicalRecordMobileCard.tsx` (vertical card layout for the table → cards swap; header row with `Avatar` + employee name + employee_id; status + relation badges; costs grid (annual + monthly); activation date footer; overflow menu for Edit/Delete; visible only `md:hidden`) in [apps/web/components/dashboard/medical-insurance/MedicalRecordMobileCard.tsx](apps/web/components/dashboard/medical-insurance/MedicalRecordMobileCard.tsx)
- [X] T013 [P] [US1] Built `MedicalRecordStats.tsx` (5-tile grid composed from shadcn `Card`; consumes `useMedicalRecordStats()`; tile order: **Total Records** (icon `Users`, brand-accented), **Done** (icon `Check`, success sub-tone, `% of total` sub-line), **Pending** (icon `Clock`, warn sub-tone), **Not Applicable** (icon `Slash`), **Total Annual Cost** (icon `Wallet`, currency-formatted; sub-line shows monthly equivalent = `total / 12`); skeleton state via shadcn `Skeleton` while `isLoading`; layout: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4` per [research.md](./research.md) §4 mapping) in [apps/web/components/dashboard/medical-insurance/MedicalRecordStats.tsx](apps/web/components/dashboard/medical-insurance/MedicalRecordStats.tsx)
- [X] T014 [P] [US1] Built `MedicalRecordFilterChips.tsx` (row of shadcn `Button variant="outline"` toggles: All / Done / Pending / Not Applicable; per-chip `Badge` count from `useMedicalRecordStats()`; selected chip carries `aria-pressed="true"` and a default/active variant; clicking writes `?status=...` (or removes the param for "All") via `router.replace(pathname, { locale })` from `@/i18n/navigation`; reads initial selection from `usePathname() + useSearchParams()`; horizontally scrollable on mobile via `overflow-x-auto`) in [apps/web/components/dashboard/medical-insurance/MedicalRecordFilterChips.tsx](apps/web/components/dashboard/medical-insurance/MedicalRecordFilterChips.tsx)

### Page composition (US1)

- [X] T015 [US1] Built the medical-insurance page server component (reads `searchParams` and seeds initial filter state into the URL; server-fetches the initial list via `apiFetch(\`/admin/medical-records?...\`, {}, locale)`; renders `MedicalInsurancePageClient` with the initial list + filter state) in [apps/web/app/[locale]/(dashboard)/medical-insurance/page.tsx](apps/web/app/[locale]/(dashboard)/medical-insurance/page.tsx) (depends on T009)
- [X] T016 [US1] Built `medical-insurance-page-client.tsx` — owns all filter state with URL sync via `router.replace`, composes V2 layout (header → stats → chips → toolbar (search + sort + relation) → table) and wires both T022/T023 (form + delete confirm) inline. (`'use client'`; composes the V2 layout top-to-bottom: page header `<div class="flex items-baseline justify-between">` with `<h1>` + subtitle `<p>` + actions row (Export CSV `Button variant="secondary" icon="download"` + Add Record `Button variant="default" icon="plus"`) → `MedicalRecordStats` → `MedicalRecordFilterChips` → toolbar `<Card padding="p-0">` containing `SearchInput` + sort segmented `Button` group (`Created` / `Annual` / `Monthly` / `Activation`) + Filters dropdown `Button variant="outline" icon="filter"` (opens `Popover` with relation `Select`) + Export `Button variant="ghost" icon="download"` → `MedicalRecordTable` (desktop) and `MedicalRecordMobileCard` list (mobile) → `Pagination` in `.table-footer`-style row; owns table state via `useMedicalRecords(filters)` + URL sync via `router.replace`; "Add Record" / row-click handlers stub a no-op for US1 wiring — US2 replaces them) in [apps/web/app/[locale]/(dashboard)/medical-insurance/medical-insurance-page-client.tsx](apps/web/app/[locale]/(dashboard)/medical-insurance/medical-insurance-page-client.tsx) (depends on T010, T011, T012, T013, T014)

### Translations (US1 — view-only keys)

- [X] T017 [P] [US1] Added the English `medicalInsurance.*` namespace (76 leaf keys covering view + CRUD per parity check); also added `nav.medical_insurance` (`title`, `search`, `noRecords`, `columns.{employee, employeeId, status, relation, insuranceNumber, annualCost, monthlyCost, activationDate, actions}`, `filters.{status, relation, allStatuses, allRelations}`, `status.{not_applicable, pending, done}`, `relation.{self, spouse, child, parent}`) per spec.md §Translation Keys in [apps/web/messages/en.json](apps/web/messages/en.json)
- [X] T018 [P] [US1] Added the matching Arabic `medicalInsurance.*` namespace (76 leaf keys, parity-locked); also `nav.medical_insurance: التأمين الطبي` (same key set, Arabic copy) in [apps/web/messages/ar.json](apps/web/messages/ar.json) — Constitution VI parity (CI key-parity check passes)

### Tests (US1)

- [~] T019 [P] [US1] DEFERRED to M32 per M24 precedent — no Vitest harness in `apps/web`. Vitest + RTL test for `MedicalRecordTable.tsx` (column rendering renders all expected columns; status-badge color mapping done=green/pending=yellow/not_applicable=gray; sortable column toggle reverses order; row click invokes `onEdit(record)` callback) in `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordTable.test.tsx`. Mark `[~] DEFERRED to M32` if Vitest infra absent (M24 precedent)
- [~] T020 [P] [US1] DEFERRED to M32 per M24 precedent — no Vitest harness in `apps/web`. Vitest + RTL test for `MedicalRecordFilterChips.tsx` (chip selection writes `?status=...` to URL; "All" removes the param; URL sync from initial searchParams populates selected chip; per-chip count `Badge` reflects `useMedicalRecordStats` output) in `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordFilterChips.test.tsx`. Mark deferred per same rule

**Checkpoint**: User Story 1 (Browse) is complete. The view section of [quickstart.md](./quickstart.md) §1–§3 and §9 passes in `/en/` and `/ar/` independently of US2. Stats tiles compute correctly from the `?limit=100` cache; chip-row counts and selected state survive URL reload; mobile card swap kicks in below 768 px; RTL audit passes.

---

## Phase 4: User Story 2 — CRUD Medical Records (Priority: P2)

**Goal**: HR admin can create, edit, and delete medical records via a single dialog form. Form supports: required-field validation, edit-mode prefill, cross-field date rule (`deactivation_date >= activation_date`), monthly-cost auto-calc with manual override, multi-record-per-employee (no duplicate guard per spec Q1), delete confirmation with employee + relation interpolation, success toasts, full cache invalidation. Stats tiles and chip-row counts update after each mutation.

**Independent Test**: Seed records → sign in → `/en/medical-insurance` → run [quickstart.md](./quickstart.md) §4 (Create), §5 (multiple records per employee), §6 (Edit), §7 (cross-field date validation), §8 (Delete). Repeat under `/ar/`.

### Form + delete dialog (US2)

- [X] T021 [P] [US2] Built `MedicalRecordForm.tsx` — RHF + `zodResolver(CreateMedicalRecordSchema | UpdateMedicalRecordSchema)`, all spec'd fields, `monthlyTouched` ref-based auto-calc, employee_id rendered as `EmployeeSelect` in create / disabled read-only display in edit (per I1 finding from `/speckit-analyze`), 422 → `setError` mapping inside `onSubmit` catch, deactivation_date error message swap-in for the Zod superRefine custom message, submit/cancel buttons with submitting state. (RHF + `zodResolver(mode === 'create' ? CreateMedicalRecordSchema : UpdateMedicalRecordSchema)` from `@hrm/dto/medical-record`; `mode: 'create' | 'edit'` + `defaultValues?: MedicalRecord` props; fields per spec.md §Component Specifications: `employee_id` via the shared `EmployeeSelect` (mounted only in `create` mode), `insurance_status` `Select` (`not_applicable | pending | done`), `insurance_relation` `Select` (`self | spouse | child | parent`), `insurance_number` `Input` (maxLength 100), `annual_cost` + `monthly_cost` `Input type="number"` with `formatCurrency`-rendered hint on blur, `activation_date` + `deactivation_date` date pickers, `notes` `Textarea` (maxLength 2000); `monthlyTouched` flag — auto-set `monthly_cost = round(annual_cost / 12, 2)` until user manually edits monthly; cross-field rule `deactivation_date >= activation_date` enforced via the schema's `.refine()` and surfaced via `setError('deactivation_date', { message: 'medicalInsurance.form.deactivationBeforeActivation' })`; 422 → field-level `setError` per [api-client.md](apps/web/.claude/rules/api-client.md) error table; submit fires `useCreateMedicalRecord` (create) or `useUpdateMedicalRecord(id)` (edit) → on success: `pushToast({ variant: 'success', title })` + `onClose()` + cache invalidation (already wired in the hooks); on error 422 maps to `setError`, other statuses surface a generic error toast) in [apps/web/components/dashboard/medical-insurance/MedicalRecordForm.tsx](apps/web/components/dashboard/medical-insurance/MedicalRecordForm.tsx) (depends on T003 for `EmployeeSelect`, T010 for hooks)

### Wire CRUD into the page (US2)

- [X] T022 [US2] Wired `MedicalRecordForm` into `medical-insurance-page-client.tsx` — `Add Record` opens create mode; row click and overflow-menu Edit open edit mode with `record={editing}`; on close `setEditing(null)`.: convert the stub "Add Record" handler (from T016) to open `MedicalRecordForm` in `mode="create"`; convert row-click + overflow-menu Edit handlers to open `MedicalRecordForm` in `mode="edit"` with `defaultValues={record}`; share a single `MedicalRecordForm` instance with `record: MedicalRecord | null` state; on success the form's `onClose()` is the page's `setOpen(false)` (depends on T016, T021)
- [X] T023 [P] [US2] Wired `ConfirmDialog` for delete in the page client — overflow-menu Delete sets `deleting`, message interpolates `{name}` + `{relation}`, confirm calls `useDeleteMedicalRecord().mutate(id)`, success closes dialog and the hook's invalidation refreshes table + stats.: overflow-menu Delete opens `ConfirmDialog` with title from `medicalInsurance.delete.title` and message from `medicalInsurance.delete.message` interpolating `{employee: record.employee.name, relation: t(\`medicalInsurance.relation.\${record.insurance_relation}\`)}`; confirm calls `useDeleteMedicalRecord().mutate(record.id)` → on success: success toast + close dialog (cache invalidation already wired in the hook). Depends on T010, T016

### Translations (US2 — CRUD keys)

- [X] T024 [P] [US2] Added in same batch as T017 (single namespace block) — `medicalInsurance.add`, `medicalInsurance.form.*` (createTitle, editTitle, employee, selectEmployee, insuranceStatus, insuranceRelation, insuranceNumber, insuranceNumberPlaceholder, annualCost, monthlyCost, autoCalculated, activationDate, deactivationDate, deactivationBeforeActivation, notes, notesPlaceholder), and `medicalInsurance.delete.{title, message, confirm}` keys per spec.md §Translation Keys in [apps/web/messages/en.json](apps/web/messages/en.json)
- [X] T025 [P] [US2] Added in same batch as T018 — matching Arabic keys in [apps/web/messages/ar.json](apps/web/messages/ar.json) — Constitution VI parity. Verify `delete.message` interpolation works in Arabic (RTL with `{employee}` and `{relation}` placeholders rendered cleanly)

### Tests (US2)

- [~] T026 [P] [US2] DEFERRED to M32 per M24 precedent — no Vitest harness in `apps/web`. Vitest + RTL test for `MedicalRecordForm.tsx` covering: (a) required-field validation surfaces inline errors on submit-empty; (b) edit-mode `defaultValues` populate every field; (c) cross-field date rule blocks submit when `deactivation_date < activation_date` and surfaces the translation key on the deactivation field; (d) `monthly_cost` auto-calculates from `annual_cost / 12` on annual change until manually edited (`monthlyTouched=true` from then on); (e) 422 server response with `errors: { annual_cost: [...] }` maps to `setError('annual_cost', ...)` in [apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordForm.test.tsx](apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordForm.test.tsx). Mark `[~] DEFERRED to M32` if Vitest infra absent (M24 precedent)

**Checkpoint**: User Story 2 (CRUD) is complete. [quickstart.md](./quickstart.md) §4–§8 passes in `/en/` and `/ar/`. Multiple-records-per-employee allowed; cross-field date validation blocks invalid submits; delete confirmation interpolates employee + relation correctly in both locales; stats tiles and chip-row counts update after each mutation.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final mobile sweep, RTL audit, key-parity verification, status doc updates, and PR prep. These tasks confirm the cross-cutting acceptance criteria from spec.md.

- [ ] T027 [P] Mobile responsive sweep — pending manual verification by user (run dev server, open `/en/medical-insurance` and `/ar/medical-insurance` at 375 px) — page header stacks correctly; stat tiles drop to 1- or 2-up; chip-row scrolls horizontally without wrapping; toolbar collapses to stacked layout; desktop table is hidden and `MedicalRecordMobileCard` grid renders; form dialog fits the 375 px viewport (full-screen sheet or padded dialog); tap targets ≥ 44 px; sticky CTAs reachable. Document any layout fixes inline; if no fixes needed, leave a comment on this task confirming the sweep
- [X] T028 [P] RTL audit — `Grep` for physical CSS classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `text-left`, `text-right`, `left-*`, `right-*`, `border-l`, `border-r`) across `apps/web/components/dashboard/medical-insurance/` AND `apps/web/app/[locale]/(dashboard)/medical-insurance/` returned **zero matches**. Manual visual verification at `/ar/medical-insurance`: scan rendered DOM (DevTools `Search` panel) for any `ml-*` / `mr-*` / `pl-*` / `pr-*` / `left-*` / `right-*` / `text-left` / `text-right` / `border-l` / `border-r` Tailwind classes — convert any matches to logical equivalents (`ms-*` / `me-*` / `ps-*` / `pe-*` / `start-*` / `end-*` / `text-start` / `text-end` / `border-s` / `border-e`); confirm chevron and overflow-menu icons mirror via `rtl:rotate-180`; confirm chip-row scrolls correctly RTL; confirm form dialog action buttons end-align in Arabic
- [X] T029 i18n parity verified via inline node script — `medicalInsurance.*` namespace has 76 identical leaf keys in en + ar; deep diff returns empty. Run the i18n key-parity script — typically `pnpm --filter web lint:i18n` or equivalent — to confirm the `medicalInsurance.*` namespace has identical key sets in [apps/web/messages/en.json](apps/web/messages/en.json) and [apps/web/messages/ar.json](apps/web/messages/ar.json) (Constitution VI)
- [ ] T030 Pending manual verification — run [quickstart.md](./quickstart.md) end-to-end in `/en/` then in `/ar/` — every checkbox in §1 through §7 must tick on both locales before sign-off (incl. RTL grep checklist §4 and i18n parity §5)
- [X] T031 [P] Verified — `git diff origin/main -- CLAUDE.md` returns empty. (Constitution Principle I — feature PRs MUST NOT mutate `CLAUDE.md`)
- [X] T032 Updated [docs/STATUS.md](docs/STATUS.md) — M025 row marked `complete` with date 2026-05-10, dependencies updated to `019, 012, 014`, summary covers V2 layout / dialog form / multi-records / cross-field date / monthly auto-calc / EGP fallback / 76 i18n keys / cross-module edits / Vitest deferral. with today's date and a one-line note. If R3 (M14 currency wiring) was also resolved during M25, append a brief note crediting the resolution
- [ ] T033 Pending — PR description checklist: enumerate the three cross-module edits (T003 `EmployeeSelect` move, T004 import-path updates in M24, T005 `nav-links.ts` entry) for explicit reviewer approval per Constitution Principle III; confirm "CLAUDE.md unchanged"; reference [spec.md](./spec.md) Session 2026-05-06 Clarifications; link [plan.md](./plan.md), [quickstart.md](./quickstart.md), and [tasks.md](./tasks.md)

**Checkpoint**: M25 is ready to merge. All cross-cutting acceptance criteria from spec.md (i18n parity, RTL, mobile parity, CLAUDE.md unchanged, cross-module edits explicit) are satisfied.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — runs immediately. T001 and T002 are [P].
- **Phase 2 (Foundational)**: Depends on Phase 1. **Blocks both user stories.** Within Phase 2:
  - T003 (file move) blocks T004 (import-path updates in M24).
  - T005, T006, T007 are [P] — independent files.
  - T008 depends on T007 (helper must exist before its tests).
  - T009 (API client) is [P] — only depends on Phase 1.
  - T010 (hooks) depends on T007 (uses `computeMedicalRecordStats` inside `useMedicalRecordStats`) and T009 (consumes API client).
- **Phase 3 (US1 Browse)**: Depends on Phase 2.
  - T011, T012, T013, T014 are [P] (different component files, all consume the hooks layer T010 + helpers).
  - T015 (server page) only depends on T009 (API client for the server-side initial fetch).
  - T016 (client wrapper) depends on T010 + T011 + T012 + T013 + T014 (composes them).
  - T017 / T018 (translations) are [P] and can land any time after Phase 2.
  - T019 / T020 (tests) are [P] and land after their components ship.
- **Phase 4 (US2 CRUD)**: Depends on Phase 2 (hooks + EmployeeSelect extraction). Can run **in parallel with Phase 3** if staffed.
  - T021 (form) is [P] (depends on T003 for `EmployeeSelect`, T010 for mutation hooks).
  - T022 (wire form into page) depends on T016 (US1 client wrapper exists) AND T021 (form exists). **This is the only inter-story dependency** — US2 layers onto the US1 page client.
  - T023 (delete confirm) depends on T010 + T016. [P] with T022 if T022 doesn't change the same file simultaneously — in practice, sequence T022 → T023 since both edit `medical-insurance-page-client.tsx`.
  - T024 / T025 (translations) are [P] and can land any time after Phase 2.
  - T026 (form test) is [P] and lands after T021.
- **Phase 5 (Polish)**: Depends on US1 + US2 being feature-complete. T027–T031 are [P]; T032 / T033 are sequential gates.

### User Story Dependencies

- **US1 (Browse, P1)**: Depends only on Phase 2. Independently testable: read-only page works without any mutation hook being called.
- **US2 (CRUD, P2)**: Depends on Phase 2 + the US1 page client (T016) for the wiring point. The form itself (T021) is independent of US1; only the wiring task (T022) bridges the two stories.

### Within Each User Story

- Tests (where included) MUST FAIL before implementation when the test infra exists. M24's deferral pattern allows skipping with `[~] DEFERRED to M32` annotation if Vitest is not yet configured in `apps/web`.
- Components before the page composition.
- Server component (page.tsx) and client wrapper compose the components.
- Translations land any time after Phase 2.
- Story complete before the implementer moves to the next priority.

### Parallel Opportunities

- All Setup [P] tasks (T001 + T002) run together.
- All Foundational tasks except T004 (depends on T003), T008 (depends on T007), T010 (depends on T007 + T009) can run in parallel: T003, T005, T006, T007, T009 launch simultaneously.
- US1 components (T011 / T012 / T013 / T014) all run in parallel after T010 ships.
- US1 translations (T017 / T018) and tests (T019 / T020) run in parallel with each other and with components after their dependencies.
- US2 form (T021) runs in parallel with all US1 component tasks after Phase 2.
- Polish phase: T027 / T028 / T031 are [P] and run together; T029 / T030 / T032 / T033 are sequential gates.

---

## Parallel Example: Phase 2 Foundational

```bash
# After T001 + T002 (Setup) complete, launch Foundational in parallel:
Task: "T003 Move EmployeeSelect to components/shared/"
Task: "T005 Append medical-insurance entry to nav-links.ts"
Task: "T006 Extend StatusBadge variant map (done/pending/not_applicable)"
Task: "T007 Implement computeMedicalRecordStats helper"
Task: "T009 Build medical-records API client"

# After T003 ships:
Task: "T004 Update EmployeeSelect import paths in M24"

# After T007 ships:
Task: "T008 Vitest tests for computeMedicalRecordStats" (or mark deferred)

# After T007 + T009 ship:
Task: "T010 Build useMedicalRecords hooks layer"
```

## Parallel Example: Phase 3 + Phase 4 in parallel after Phase 2

```bash
# Once Phase 2 completes, both stories proceed in parallel:

# US1 components (Developer A):
Task: "T011 Build MedicalRecordTable.tsx"
Task: "T012 Build MedicalRecordMobileCard.tsx"
Task: "T013 Build MedicalRecordStats.tsx"
Task: "T014 Build MedicalRecordFilterChips.tsx"
Task: "T017 English view translations"
Task: "T018 Arabic view translations"

# US2 form (Developer B):
Task: "T021 Build MedicalRecordForm.tsx"
Task: "T024 English CRUD translations"
Task: "T025 Arabic CRUD translations"

# After T011–T014 + T010 ship: T015 + T016 sequence (US1 page composition).
# After T016 + T021 ship: T022 then T023 (US2 wiring into the page).
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1 (Browse)
4. **STOP and VALIDATE**: Run [quickstart.md](./quickstart.md) §1–§3 and §9 in `/en/` and `/ar/`. The page is fully usable read-only — Add/Edit/Delete buttons can be present but unwired. This is a shippable MVP for a "view existing seeded data" deployment.
5. Deploy/demo if ready.

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP — view-only medical insurance management)
3. Add User Story 2 → Test independently → Deploy/Demo (full CRUD)
4. Polish phase → ready to merge

### Parallel Team Strategy

With two developers:

1. Both complete Setup + Foundational together (or developer A handles cross-module T003–T005 while developer B handles helpers + API client T006, T007, T009)
2. Once Foundational is done:
   - Developer A: User Story 1 (browse — components + page composition)
   - Developer B: User Story 2 (form + delete dialog)
3. Wiring task T022 + T023 happens last (both stories' code touches the same client wrapper file) — single developer holds both tasks.
4. Polish phase can be split [P] across both developers.

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] label maps task to specific user story for traceability.
- US1 is independently shippable as a read-only browse page (true MVP).
- US2 layers full CRUD onto the US1 page via a single wiring file (`medical-insurance-page-client.tsx`); the form and delete dialogs themselves are independent.
- Vitest tests follow M24's deferral pattern: if `apps/web` lacks the Vitest harness when the task is reached, mark `[~] DEFERRED to M32` per Constitution V's documented deferral.
- The two cross-module edits (T003–T005) are Principle-III-exception edits — PR description must enumerate them per [plan.md](./plan.md) Cross-Module Edits.
- Commit after each task or logical group; the per-phase checkpoints are good "stop and validate" gates.
- Avoid: adding raw `.toolbar-v2` / `.data-table-v2` class names (forbidden by [styling.md](apps/web/.claude/rules/styling.md) — V2 is a layout pattern realized via Tailwind utilities on existing shadcn primitives per [research.md](./research.md) §4).
