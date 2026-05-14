---
description: "Task list for M035 — Departments & Positions Pages"
---

# Tasks: Departments & Positions Pages (M035)

**Input**: Design documents from `/specs/035-departments-positions-pages/`
**Prerequisites**: `plan.md` ✓, `spec.md` ✓, `research.md` ✓, `data-model.md` ✓, `contracts/{departments,positions}.md` ✓, `quickstart.md` ✓

**Tests**: SKIPPED. Per plan.md Technical Context: frontend Vitest infra is not yet in `apps/web`; M032 owns frontend test infrastructure. Acceptance is the manual `quickstart.md` smoke recipe (Phase 5 below).

**Organization**: Tasks are organized by user story so each story is independently completable. The spec's single broad User Story ("HR admins can manage the company's organizational structure") is split here along its natural seam — one CRUD entity per story — because each entity has its own page, its own API client, and its own acceptance criteria block in `spec.md`. US1 (Departments) is the MVP; US2 (Positions) builds independently on the same foundation.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Parallelizable — different files, no dependency on incomplete tasks.
- **[Story]**: Maps to a user story (US1, US2). Setup / Foundational / Polish phases have no story label.

## Path conventions

- Web app frontend, no `src/` wrapper. All paths are absolute under the repo root `/home/basem-elgamal/Desktop/hrm/`.
- Frontend code: `apps/web/...`
- Spec artifacts: `specs/035-departments-positions-pages/...`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the environment and reserve the directories. Zero new dependencies are added (verified during `/speckit-plan` — all shadcn primitives already present).

- [ ] T001 Verify the working environment: from repo root run `pnpm install` (no-op if already installed); run `git diff origin/main -- CLAUDE.md apps/web/CLAUDE.md` and confirm the output is empty (Constitution Principle I baseline).
- [ ] T002 [P] Create empty directories `apps/web/components/dashboard/departments/` and `apps/web/components/dashboard/positions/` and `apps/web/app/[locale]/(dashboard)/departments/` and `apps/web/app/[locale]/(dashboard)/positions/` so parallel file creation does not race on directory existence.

**Checkpoint**: Setup complete — both stories can proceed once Foundational tasks land.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the shared `useDepartments` hook + departments API client. Both stories' dialogs consume this (US1 for the parent picker, US2 for the department picker on positions). Doing this once in Foundational keeps US1 and US2 truly independent after this phase completes.

**⚠️ CRITICAL**: No US1/US2 task may begin until Phase 2 is complete.

- [ ] T003 Create `apps/web/lib/api/dashboard/departments.ts` exporting `listDepartments(filters)`, `getDepartment(id)`, `createDepartment(data)`, `updateDepartment(id, data)`, `deleteDepartment(id)`. Match the M020 employees API client style: import `apiFetch` from `@/lib/api/client`; build query strings with `URLSearchParams` (only set keys that have values); type all returns from `@hrm/types` (`DepartmentListItem`, `DepartmentResource`, `PaginatedResponse`, `ApiResponse`); type request bodies from `@hrm/dto` (`CreateDepartmentDto`, `UpdateDepartmentDto`, `DepartmentQueryDto`). Endpoint base path is `/admin/departments` (the global API prefix `/api/v1` is added by `apiFetch`). **Always set `params.set('include_children', 'true')` in `listDepartments` and `getDepartment`** (research R15 — required so `children` is present on every row). Export an additional client-derived row type `DepartmentRow = DepartmentListItem & { children_count: number }` and have `listDepartments` map each response item to attach `children_count = (item as DepartmentResource).children?.length ?? 0` before returning.
- [ ] T004 Create `apps/web/lib/hooks/dashboard/useDepartments.ts` exporting `useDepartments(filters)`, `useDepartment(id)`, `useCreateDepartment()`, `useUpdateDepartment(id)`, `useDeleteDepartment()`. `queryKey: ['departments', filters]` for the list, `['departments', id]` for detail. Mutations call `useUIStore.getState().pushToast({ variant: 'success', title: result.message })` on success (server-translated `message` is already localized) and `pushToast({ variant: 'error', title: error.message })` on `ApiError`. On success of create/update/delete, invalidate `['departments']`; on update, also invalidate `['departments', id]`. Match the M020 `useEmployees.ts` shape verbatim.

**Checkpoint**: Foundational ready — US1 and US2 may now proceed in parallel.

---

## Phase 3: User Story 1 — Department Pages (Priority: P1) 🎯 MVP

**Goal**: HR admins can list, search, filter, sort, paginate, create, edit, activate/deactivate, and (when no references exist) delete departments via `/[locale]/departments`, in both English and Arabic.

**Independent test** (matches `quickstart.md` §1 — English locale): With the API running and a seeded admin user, visiting `/en/departments` shows a populated table; clicking "Add Department" opens a working modal that creates a new row; clicking the row opens the edit modal pre-filled; activating/deactivating the row flips the badge optimistically; the Delete action is disabled on rows with employees/positions/children attached and shows a tooltip listing the blockers. **No code from US2 is needed for this test to pass.**

### Implementation for User Story 1

- [ ] T005 [P] [US1] Add the `departments` namespace to `apps/web/messages/en.json`. Required keys (final list — match `spec.md` "i18n" section): `title`, `subtitle`, `add`, `edit`, `delete`, `name`, `parent`, `no_parent`, `description`, `active`, `inactive`, `employees_count` (ICU plural), `positions_count` (ICU plural), `children_count` (ICU plural), `delete_blocked_tooltip` (ICU interpolation `{employees}, {positions}, {children}`), `delete_confirm_title`, `delete_confirm_body` (interpolates `{name}`), `search_placeholder`, `filter_parent_all`, `filter_parent_root`, `filter_status_all`, `filter_status_active`, `filter_status_inactive`, `empty_title`, `empty_cta`, `created_toast`, `updated_toast`, `deleted_toast`, `activated_toast`, `deactivated_toast`. English copy authoritative.
- [ ] T006 [P] [US1] Add the `departments` namespace to `apps/web/messages/ar.json` with the **same key set** as T005 and Arabic translations. Pay attention to ICU plural branches — Arabic uses `zero`, `one`, `two`, `few`, `many`, `other`. Verify parity with `diff <(jq -r 'paths(scalars) | join(".")' apps/web/messages/en.json | sort) <(jq -r 'paths(scalars) | join(".")' apps/web/messages/ar.json | sort)` — output must be empty.
- [ ] T007 [P] [US1] Create `apps/web/components/dashboard/departments/DepartmentFormDialog.tsx`. Client component (`'use client'`). Props: `{ open, onOpenChange, mode: 'create' | 'edit', department?: DepartmentResource, allDepartments: DepartmentListItem[] }`. Use `useForm<CreateDepartmentDto>` with `zodResolver(mode === 'edit' ? UpdateDepartmentSchema : CreateDepartmentSchema)` (cast `as any` for the resolver argument — same pattern as `VacationTypeForm.tsx`), `mode: 'onBlur'`. Fields: Name (`Input`), Parent (`ComboboxField` from `@/components/shared/ComboboxField`), Description (`Textarea`), Active (`Switch`). **In edit mode, exclude the current department and all its descendants from the parent combobox using the BFS algorithm specified in research.md R17:**

  ```ts
  function descendantsOf(currentId: string, all: DepartmentListItem[]): Set<string> {
    const blocked = new Set<string>([currentId]);
    let added = true;
    while (added) {
      added = false;
      for (const dept of all) {
        if (!blocked.has(dept.id) && dept.parent && blocked.has(dept.parent.id)) {
          blocked.add(dept.id);
          added = true;
        }
      }
    }
    return blocked;
  }
  ```

  Compute once via `useMemo` keyed on `[department?.id, allDepartments]`; in create mode pass an empty Set. Filter the combobox items to `allDepartments.filter(d => !blocked.has(d.id)).map(d => ({ id: d.id, label: d.name }))`. On submit call `useCreateDepartment` or `useUpdateDepartment`; on `ApiError` with `error.errors.name` or `error.errors.parent_id`, call `setError` for the matching field; otherwise call `pushToast` with the error message. Use `useTranslations('departments')` for all labels.
- [ ] T008 [P] [US1] Create `apps/web/components/dashboard/departments/DepartmentRowActions.tsx`. Client component. Props: `{ row: DepartmentRow, onEdit: () => void, onDelete: () => void, onToggleActive: () => void }` where `DepartmentRow = DepartmentListItem & { children_count: number }` (the API client attaches `children_count` per T003). Use shadcn `DropdownMenu` with items: Edit, Activate or Deactivate (depending on `row.is_active`), Delete. The Delete item's `disabled` is `row.employees_count + row.positions_count + row.children_count > 0`. When disabled, wrap the item in a `Tooltip` whose content uses `t('departments.delete_blocked_tooltip', { employees: row.employees_count, positions: row.positions_count, children: row.children_count })`. The tooltip wrapping must work for both enabled and disabled states without layout shift — a safe pattern is wrapping the whole `DropdownMenuItem` in `<TooltipProvider><Tooltip><TooltipTrigger asChild>` and letting the tooltip simply not render its content when not disabled.
- [ ] T009 [P] [US1] Create `apps/web/components/dashboard/departments/DepartmentFilters.tsx`. Client component. Props: `{ search, onSearchChange, parentId, onParentIdChange, status, onStatusChange, departments }` where `departments: DepartmentListItem[]` is the option list for the parent filter. Renders: `SearchInput` (debounced 300ms — that's the `SearchInput`'s default; verify), shadcn `Select` for parent (options: All / Root only / each department), shadcn `Select` for status (Active / Inactive / All). Translation keys all under `departments.filter_*`.
- [ ] T010 [US1] Create `apps/web/components/dashboard/departments/DepartmentTable.tsx`. Client component. Props: `{ data, pageCount, pageIndex, pageSize, sorting, isLoading, onPaginationChange, onSortingChange, onRowClick, onEdit, onDelete, onToggleActive }`. Use the shared `DataTable` from `@/components/shared/DataTable`. Define `columns: ColumnDef<DepartmentListItem>[]` with cells: Name (clickable → `onRowClick`), Parent (`row.parent?.name ?? '—'`), Employees (numeric badge), Positions (numeric badge), Status (`StatusBadge`), Actions (renders `<DepartmentRowActions row={row} onEdit={...} onDelete={...} onToggleActive={...} />`). Sorting enabled on Name and Created At only.
- [ ] T011 [US1] Create `apps/web/components/dashboard/departments/DepartmentsClient.tsx`. Client component, the page's interactive shell. Props: `{ initialData: PaginatedResponse<DepartmentListItem>, initialFilterDepartments: DepartmentListItem[] }`. Owns: dialog state (`open: boolean`, `mode: 'create' | 'edit'`, `editing?: DepartmentResource`), filter state synced to `useSearchParams` (search, parent_id, is_active, sort_by, sort_order, page, per_page), confirm-delete state. Calls `useDepartments(filters)` with `initialData` from props; calls `useDepartments({ per_page: 100, is_active: 'all' })` separately to feed the parent filter and the dialog combobox. Renders: page header (title + subtitle + Add button), `<DepartmentFilters>`, `<DepartmentTable>`, `<DepartmentFormDialog>`, and `<ConfirmDialog>` for delete. The "Add Department" button sets `mode='create'`, opens dialog. Row click sets `mode='edit'`, `editing=<row converted to DepartmentResource>` (cast list item to detail; equivalent shape minus optional `children`), opens dialog. Activate/deactivate calls `useUpdateDepartment(id)` with `{ is_active }` and uses TanStack Query's `onMutate` for an optimistic cache patch on the list, with rollback on error. Delete: open `ConfirmDialog`, on confirm call `useDeleteDepartment()`; on success show success toast; on 409 show error toast and close (the row will re-fetch via invalidation).
- [ ] T012 [US1] Create `apps/web/app/[locale]/(dashboard)/departments/page.tsx`. **Server component** (no `'use client'`). Use `getLocale()` from `next-intl/server` and `serverApiFetch` from `@/lib/api/server-fetch` to prefetch: (a) `GET /admin/departments?page=1&per_page=15&is_active=all&include_children=true&sort_by=created_at&sort_order=desc` → first list page (the `include_children=true` flag is required so each row carries its `children` array, which `DepartmentsClient` uses to derive `children_count` for the disabled-Delete pre-check); (b) `GET /admin/departments?per_page=100&is_active=all` → option list for the parent filter (no `include_children` needed here; we only need `id`, `name`, `parent`). Render `<DepartmentsClient initialData={...} initialFilterDepartments={...} />`. Add `export const metadata = { title: 'Departments' }` (Next will localize via the layout).
- [ ] T013 [US1] Manual smoke test for US1 — run `pnpm dev`, log in, walk through `quickstart.md` Section 1 ("Smoke test 1 — English locale"). Document any issues as follow-up tasks; do NOT mark this checkbox until all 12 steps pass without exception.

**Checkpoint**: At this point Department CRUD is fully working and demoable as MVP. The page renders correctly in English; create / edit / activate / delete flows succeed; the disabled-Delete tooltip explains blockers. The Arabic test runs in Phase 5.

---

## Phase 4: User Story 2 — Position Pages (Priority: P2)

**Goal**: HR admins can list (grouped by department), search, filter by department/status, create, edit, activate/deactivate, and (when no employees attached) delete positions via `/[locale]/positions`, in both English and Arabic.

**Independent test** (matches `quickstart.md` §2): With the API running, visiting `/en/positions` shows departments as collapsible accordions/`<details>` groups, each containing its positions. Add Position opens a working modal requiring a department selection. Disabled-Delete tooltip surfaces `employees_count` blockers. **Does not require US1 frontend code** — only the foundational `useDepartments` hook from Phase 2.

### Implementation for User Story 2

- [ ] T014 [P] [US2] Create `apps/web/lib/api/dashboard/positions.ts` exporting `listPositions`, `getPosition`, `createPosition`, `updatePosition`, `deletePosition`. Same patterns as T003 (departments client) but **no `include_children` flag** — positions don't have a children concept. Endpoint base is `/admin/positions`. Types from `@hrm/types` (`PositionResource`) and `@hrm/dto` (`CreatePositionDto`, `UpdatePositionDto`, `PositionQueryDto`). **Verification step (research R20):** while creating this file, open `apps/api/src/position/position.service.ts` and check whether `create()` enforces name uniqueness within a department. If it does, no extra work — server 409 maps to RHF as documented. If it does NOT, add a one-line note to `spec.md`'s Log section: "Position name uniqueness is not enforced by M005; duplicates within a department are accepted." Do NOT add a frontend pre-check.
- [ ] T015 [P] [US2] Create `apps/web/lib/hooks/dashboard/usePositions.ts` mirroring T004. Query keys `['positions', filters]` and `['positions', id]`. Mutations invalidate `['positions']` and (for update) `['positions', id]`.
- [ ] T016 [P] [US2] Add the `positions` namespace to `apps/web/messages/en.json` per `spec.md` "i18n" section. Required keys: `title`, `subtitle`, `add`, `edit`, `delete`, `name`, `department`, `department_required`, `description`, `active`, `search_placeholder`, `filter_department_all`, `filter_status_all`, `filter_status_active`, `filter_status_inactive`, `empty_title`, `empty_cta`, `delete_blocked_tooltip` (ICU plural `{employees}`), `delete_confirm_title`, `delete_confirm_body` (interpolates `{name}`), `created_toast`, `updated_toast`, `deleted_toast`, `group_header` (interpolates `{department}, {count}`).
- [ ] T017 [P] [US2] Add the `positions` namespace to `apps/web/messages/ar.json` with the same key set as T016 and Arabic copy. Verify parity via the `jq` diff command from T006.
- [ ] T018 [P] [US2] Create `apps/web/components/dashboard/positions/PositionFormDialog.tsx`. Client component. Props: `{ open, onOpenChange, mode, position?: PositionResource, allDepartments: DepartmentListItem[] }`. Same RHF + zodResolver pattern as T007, but using `CreatePositionSchema` / `UpdatePositionSchema`. Fields: Name (`Input`), Department (`ComboboxField`, REQUIRED — show inline error if empty), Description (`Textarea`), Active (`Switch`). On 409 with `errors.name` or `errors.department_id`, `setError` accordingly.
- [ ] T019 [P] [US2] Create `apps/web/components/dashboard/positions/PositionRowActions.tsx`. Client component. Same pattern as T008 but the disabled-Delete predicate is `row.employees_count > 0` and the tooltip key is `positions.delete_blocked_tooltip` with `{employees: row.employees_count}`.
- [ ] T020 [P] [US2] Create `apps/web/components/dashboard/positions/PositionFilters.tsx`. Client component. Props: `{ search, onSearchChange, departmentId, onDepartmentIdChange, status, onStatusChange, departments }`. Renders `SearchInput`, shadcn `Select` for department (All / each), shadcn `Select` for status. Keys under `positions.filter_*`.
- [ ] T021 [US2] Create `apps/web/components/dashboard/positions/PositionList.tsx`. Client component. Props: `{ data: PositionResource[], filters, isLoading, onEdit, onDelete, onToggleActive }`. Group `data` by `position.department.id` → `Map<departmentId, { department: PositionDepartmentRef, items: PositionResource[] }>`. Render each group as a `<details><summary>...</summary>` block with translation key `positions.group_header` (`{department, count}`). Inside each group, list the position rows with `PositionRowActions` per row. **Loading skeleton (research R18):** when `isLoading && !data.length`, render 3 group-shaped placeholders: each contains a `<Skeleton className="h-10 w-full" />` for the group header followed by 3× `<Skeleton className="h-12 w-full" />` for rows. Use the existing `<Skeleton>` from `@/components/ui/skeleton`. Empty state (across all groups): render `<EmptyState>` with `positions.empty_title` + `positions.empty_cta` button. The chevron in `<summary>` mirrors via Tailwind's `rtl:rotate-180`.
- [ ] T022 [US2] Create `apps/web/components/dashboard/positions/PositionsClient.tsx`. Client component, page shell. Props: `{ initialData: PaginatedResponse<PositionResource>, initialDepartments: DepartmentListItem[] }`. Calls `usePositions({ per_page: 100, is_active: 'all', ...filters })` with `initialData`. Calls the foundational `useDepartments({ per_page: 100, is_active: 'all' })` to feed `PositionFilters` and `PositionFormDialog`. Owns dialog state + confirm-delete state mirroring `DepartmentsClient`. If `meta.total > meta.limit`, render a "Load more" button at the bottom that increments `page` and merges results client-side.
- [ ] T023 [US2] Create `apps/web/app/[locale]/(dashboard)/positions/page.tsx`. Server component. Same pattern as T012: prefetch (a) `GET /admin/positions?page=1&per_page=100&is_active=all` and (b) `GET /admin/departments?per_page=100&is_active=all` via `serverApiFetch`. Render `<PositionsClient />`.
- [ ] T024 [US2] Manual smoke test for US2 against `quickstart.md` Section 2. Do NOT mark complete until all 8 steps pass.

**Checkpoint**: Department CRUD AND Position CRUD both work independently in English. Polish phase covers Arabic, mobile, a11y, and final integration.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Sidebar integration, exhaustive bilingual / accessibility / responsive validation, and the STATUS.md update marking M035 complete.

- [ ] T025 Add a new `organization` group to `apps/web/components/dashboard/layout/nav-links.ts` containing two entries: `{ key: 'departments', href: '/departments', icon: Building2 }` and `{ key: 'positions', href: '/positions', icon: IdCard }`. Both icons are imported from `lucide-react` (research R19 — these picks avoid the `Briefcase` already used by Recruitment). Insert the new group between `workspace` and `operations`. **Do NOT move the existing `employees` link** — Constitution Principle III bars cross-module IA changes in this PR.
- [ ] T026 Add the new sidebar group label keys to `apps/web/messages/en.json` and `apps/web/messages/ar.json` under the existing `dashboard.navGroups` namespace (or wherever existing group labels live — read `apps/web/components/dashboard/layout/Sidebar.tsx` for the exact path). Required keys: `organization` (en: "Organization", ar: "التنظيم" or equivalent vetted copy) plus per-link labels (`departments`, `positions`) under whichever namespace the existing `employees` label uses. Verify parity again via the `jq` diff command.
- [ ] T027 [P] Run `pnpm --filter web typecheck`. Fix any type errors introduced by the new files. Do not silence with `as any` except where the existing pattern already does (`zodResolver` arg is the documented exception in `VacationTypeForm.tsx`).
- [ ] T028 [P] Run `pnpm --filter web lint`. Fix any new lint findings. Pay attention to logical-CSS rule violations — `ml-/mr-/pl-/pr-` are forbidden per Constitution VI.
- [ ] T029 [P] Manual i18n parity verification: run `diff <(jq -r 'paths(scalars) | join(".")' apps/web/messages/en.json | sort) <(jq -r 'paths(scalars) | join(".")' apps/web/messages/ar.json | sort)` — output must be empty.
- [ ] T030 [P] Run `quickstart.md` Section 3 — Arabic locale (RTL) smoke test. Verify both pages, dialogs, tooltips, accordion chevrons, and toasts render in Arabic. **Any English string leaking into the Arabic UI is a Principle VI CRITICAL violation — block PR.**
- [ ] T031 [P] Run `quickstart.md` Section 4 — error / race-condition smoke test. Confirm 409 paths work for: duplicate department name, parent cycle, delete-with-employees race, 403 no-permission.
- [ ] T032 [P] Run `quickstart.md` Section 5 — mobile responsive smoke at 375px. Confirm both pages remain usable; dialogs go full-width with sticky footer.
- [ ] T033 [P] Run `quickstart.md` Section 6 — keyboard / a11y smoke. Tab order, focus-visible rings, Esc to close, Enter to submit, screen-reader spot check.
- [ ] T034 Verify `git diff origin/main -- CLAUDE.md apps/web/CLAUDE.md` is empty (Constitution Principle I final check). If non-empty, run `git checkout origin/main -- CLAUDE.md apps/web/CLAUDE.md` and investigate which step modified it — document in the spec's Log section.
- [ ] T035 Update `docs/STATUS.md`: change M035 row's `Status` from `not-started` to `complete`, set `Completed` date to today's date (ISO `YYYY-MM-DD`), update Notes with a one-line summary (e.g. "Flat dept table + grouped positions list, modal CRUD, disabled-Delete pre-check, 30+ i18n keys parity-locked en+ar"). Update the table at the top of `STATUS.md` so the Frontend HR Dashboard row's Complete count rises by 1 and Not Started falls by 1. Add an entry to the "Cross-cutting Work Log" with date and one-line summary.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)** — no dependencies; can start immediately.
- **Phase 2 (Foundational)** — depends on Phase 1; **blocks both user stories**.
- **Phase 3 (US1) and Phase 4 (US2)** — both depend on Phase 2. Once Phase 2 lands they can proceed **in parallel**.
- **Phase 5 (Polish)** — depends on US1 + US2 being complete (T013 and T024 both checked).

### User Story Dependencies

- **US1 — Department Pages**: depends only on Phase 2 (foundational `useDepartments` hook). Independently testable per `quickstart.md` §1.
- **US2 — Position Pages**: depends only on Phase 2 (because `PositionFormDialog` uses `useDepartments` to populate the department combobox, AND `PositionFilters` uses it to populate the department filter). Independently testable per `quickstart.md` §2 — does not import from US1's components.

### Within Each User Story (intra-story dependencies)

US1 ordering:
- T005, T006, T007, T008, T009 are all parallelizable [P] (different files, no inter-dependency).
- T010 (Table) depends on T008 (RowActions, used as a column cell renderer).
- T011 (Client) depends on T007 (FormDialog), T009 (Filters), T010 (Table) — composes them.
- T012 (page.tsx) depends on T011 (renders Client).
- T013 (manual smoke) depends on everything in US1 + Phase 2.

US2 ordering:
- T014, T015, T016, T017, T018, T019, T020 are all parallelizable [P].
- T021 (List) depends on T019 (RowActions).
- T022 (Client) depends on T018 (FormDialog), T020 (Filters), T021 (List).
- T023 (page.tsx) depends on T022 (Client).
- T024 (manual smoke) depends on everything in US2 + Phase 2.

### Polish phase

- T025, T026 sequential (T025 introduces the keys, T026 adds the translations — but they touch different files; if you trust your `lucide-react` icon picks they can run [P]).
- T027–T033 are all [P] (independent verifications/file checks; nobody mutates the same file).
- T034 must run after all code changes settle.
- T035 (STATUS.md) must be the last task — it claims completion.

---

## Parallel Opportunities

### Phase 2 → blastoff

Once T003 + T004 land (Foundational), launch in parallel for maximum throughput:

```bash
# US1 stream (engineer A) — first wave (all [P])
T005  [US1] add `departments` keys to en.json
T006  [US1] add `departments` keys to ar.json
T007  [US1] DepartmentFormDialog.tsx
T008  [US1] DepartmentRowActions.tsx
T009  [US1] DepartmentFilters.tsx

# US2 stream (engineer B) — first wave (all [P])
T014  [US2] lib/api/dashboard/positions.ts
T015  [US2] lib/hooks/dashboard/usePositions.ts
T016  [US2] add `positions` keys to en.json
T017  [US2] add `positions` keys to ar.json
T018  [US2] PositionFormDialog.tsx
T019  [US2] PositionRowActions.tsx
T020  [US2] PositionFilters.tsx
```

After the first wave settles, the dependent compositions (T010–T013 for US1; T021–T024 for US2) run in their own intra-story order.

### Within Phase 5

T027 (typecheck), T028 (lint), T029 (i18n parity), T030–T033 (manual smoke sections 3–6) are all independent verifications and can be split across reviewers / sessions.

---

## Implementation Strategy

### MVP scope (US1 only)

1. Phase 1 (Setup) — T001, T002.
2. Phase 2 (Foundational) — T003, T004.
3. Phase 3 (US1 Department Pages) — T005 through T013.
4. Stop. The `/departments` page is shippable on its own. Mark MVP demo-ready.

### Incremental delivery

After MVP, add US2 (T014–T024) → smoke-test → Polish (T025–T035) → merge. Each story produces a demoable increment.

### Parallel team strategy

With two engineers after Phase 2:

1. **Engineer A**: T005–T013 (Department Pages, US1).
2. **Engineer B**: T014–T024 (Position Pages, US2).
3. **Both**: meet for Phase 5 polish, divide T027–T033 across them.

---

## Notes

- `[P]` = different file, no dependency on any incomplete task in this list.
- `[US1]` / `[US2]` map to the user stories defined in this file (derived from `spec.md` along its CRUD-entity seam).
- Manual smoke tasks (T013, T024, T030–T033) replace automated test tasks because frontend test infra is M032 work, per `plan.md` Technical Context.
- Constitution Principle I (`CLAUDE.md` integrity) is asserted at T001 (baseline) and T034 (final). Any drift must be reverted with `git checkout origin/main -- CLAUDE.md apps/web/CLAUDE.md` and the cause investigated.
- Constitution Principle VI (bilingual en + ar) is asserted at T006/T017 (parity at write time), T029 (parity at end), and T030 (Arabic UI smoke).
- Commit cadence: at minimum, one commit at the end of US1 (T013 passing) and one at the end of US2 (T024 passing), plus one for Phase 5 polish. Commits are owned by the engineer per the repo's Git workflow (CLAUDE.md "Don't run git commands").
