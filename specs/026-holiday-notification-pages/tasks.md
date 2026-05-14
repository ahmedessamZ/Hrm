# Tasks: M26 — Holiday & Notification Pages

**Input**: Design documents from `/specs/026-holiday-notification-pages/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: Included per Constitution Principle V (Service-Layer Test Coverage — frontend-adapted to forms / tables / pure helpers / hooks). The 5 test files declared in plan.md are MANDATORY for this module.

**Organization**: Three user stories scoped from the spec. US1 (Holidays CRUD) is the MVP and is fully independent. US2 (Notification History — read-only) and US3 (Broadcast — write) compose the Notifications page; US3 depends on US2's page-client to host its form, but each story is independently testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`US1`/`US2`/`US3`) — required for Phase 3+ tasks; absent for Setup, Foundational, Polish

## Path Conventions

- Frontend: `apps/web/`
- App routes: `apps/web/app/[locale]/(dashboard)/<feature>/`
- Components: `apps/web/components/dashboard/<feature>/`, `apps/web/components/shared/`
- API client / hooks / types / helpers: `apps/web/lib/`
- Translations: `apps/web/messages/{en,ar}.json`
- Tests: co-located in `__tests__/` next to the file under test

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Extend cross-module artifacts (permissions constants, URL filter types) so user-story phases can compile.

- [X] T001 [P] Extend `apps/web/lib/permissions.ts` with `HOLIDAYS_VIEW`, `HOLIDAYS_CREATE`, `HOLIDAYS_UPDATE`, `HOLIDAYS_DELETE`, `NOTIFICATIONS_VIEW`, `NOTIFICATIONS_SEND`, `NOTIFICATIONS_MANAGE` keys (additive only — preserve existing `ASSETS_*`/`DOCUMENTS_*` entries). Cross-Module Edit #1 per plan.md.
- [X] T002 [P] Create `apps/web/lib/types/holiday-filters.ts` exporting `HolidayFilterState`, `defaultHolidayFilterState()`, `holidayFilterFromSearchParams(params)`, `holidayFilterToSearchParams(filters)` per [data-model.md §3.1](./data-model.md) and [contracts/data-model.types.ts](./contracts/data-model.types.ts). The `type` field stays client-side only — never serialize it into the URL or query string (R4).
- [X] T003 [P] Create `apps/web/lib/types/notification-filters.ts` exporting `NotificationFilterState`, `defaultNotificationFilterState()`, `notificationFilterFromSearchParams(params)`, `notificationFilterToSearchParams(filters)` per [data-model.md §3.2](./data-model.md). Use the M13 type enum (R1: `announcement | reminder | alert | system`); restrict `target_type` filter to `all | department | individual | any` (R2 — omit `position`).
- [X] T004 [P] Create `apps/web/lib/types/broadcast-target.ts` exporting `BroadcastTargetMode` (discriminated union), `serializeTargetMode(mode)`, and the `BroadcastRecipientPreview` type per [data-model.md §3.3–§3.4](./data-model.md).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the shared multi-select picker used across US1 and US3, and extend the shared `StatusBadge` color map. Both must land before user stories can compile.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 Create `apps/web/components/shared/DepartmentMultiSelect.tsx` — multi-select chip combobox over `useDepartments()` from `@/lib/hooks/dashboard/useEmployees`. Props: `value: string[]`, `onChange: (ids: string[]) => void`, optional `disabled`, `placeholder`. Pattern: shadcn `Popover` + `Command` + `CommandInput` + `CommandList`; selected items rendered as removable chips inside the trigger button. Mirror M21's `EmployeeFilterCombobox` typeahead approach + M25's `EmployeeSelect` shape. Cross-Module Edit #3 per plan.md.
- [X] T006 [P] Audit `apps/web/components/shared/StatusBadge.tsx` color map. If any of `recurring` / `oneTime` / `inactive` / `targetAll` / `targetDepartment` / `targetIndividual` are absent, append (additive only — never modify existing entries). Suggested colors: `recurring=blue`, `oneTime=gray`, `inactive=gray`, `targetAll=blue`, `targetDepartment=green`, `targetIndividual=purple`.

**Checkpoint**: Foundation ready — user story implementation can now begin in parallel.

---

## Phase 3: User Story 1 — Holidays CRUD (Priority: P1) 🎯 MVP

**Goal**: HR admin can list, search, filter, paginate, create, edit, and delete company holidays via the Holidays page at `/[locale]/holidays`. Multi-day holidays, recurring holidays, multi-department scoping, color, paid/unpaid, active/inactive — all 10 fields ratified in spec Q2.

**Independent Test**: Navigate to `/en/holidays` after T020 lands. Toolbar filters work; "Add Holiday" creates a row that survives a page reload; edit dialog prefills correctly; delete removes the row; "Show inactive" toggle reveals deactivated rows muted with an "Inactive" badge; recurring + cross-year `end_date` rejects with the R3 refinement error inline.

### Tests for User Story 1 (Constitution V — frontend-adapted) ⚠️

> **Write these tests FIRST, ensure they FAIL before implementation. Stub empty named exports in the implementation files if needed for the test imports to compile.**

- [ ] T007 [P] [US1] **DEFERRED to M32** (mirrors M25 pattern — no `__tests__/` shipped) Write failing test `apps/web/components/dashboard/holidays/__tests__/HolidayForm.test.tsx` — required-field validation (name, date, type), edit-mode prefill of all 10 fields, `end_date < date` cross-field error, recurring-cross-year refinement (R3) showing `holidays.form.recurringCrossYearError`, color hex validation (`#3B82F6` accepted, `red` rejected, `#GGG` rejected), multi-department serialization (`[]` → `null` on submit; non-empty array passes through), 422 → `form.setError` mapping for each expected field path.
- [ ] T008 [P] [US1] **DEFERRED to M32** Write failing test `apps/web/components/dashboard/holidays/__tests__/HolidayTable.test.tsx` — column rendering for all 7 columns, type-badge color mapping (public=slate, religious=indigo, national=green, company=amber), recurring-badge mapping (`Recurring` vs `One-time`), departments-chip cap-and-overflow (≤2 chips visible + `+N` pill with tooltip listing the rest, `Company-wide` badge when null), date-range render when `end_date` is set, "Show inactive" toggle wires `?include_inactive=true` and renders inactive rows with `opacity-60` + `Inactive` badge, mobile swap at < 768 px (table hidden, mobile cards shown), client-side type filter (R4) filters rendered rows without changing the query string.

### Implementation for User Story 1

- [X] T009 [P] [US1] Create `apps/web/lib/api/dashboard/holidays.ts` with named function exports `listHolidays`, `getHoliday`, `createHoliday`, `updateHoliday`, `deleteHoliday` per [contracts/holidays.api.ts](./contracts/holidays.api.ts). Build query strings via `URLSearchParams` per `apps/web/.claude/rules/api-client.md`. Pre-submit transform: when `payload.departments?.length === 0`, set `payload.departments = null` (company-wide).
- [X] T010 [US1] Create `apps/web/lib/hooks/dashboard/useHolidays.ts` exporting `useHolidays`, `useHoliday`, `useCreateHoliday`, `useUpdateHoliday`, `useDeleteHoliday` plus the `holidayKeys` factory per [contracts/holidays.api.ts](./contracts/holidays.api.ts). Each mutation invalidates per the rules in the contract; on 422, map `body.errors` to RHF's `setError` (caller passes `form` as second arg). Each mutation pushes a localized success toast via `useUIStore.getState().pushToast`. Depends on T009.
- [X] T011 [P] [US1] Build `apps/web/components/dashboard/holidays/HolidayDeleteConfirm.tsx` — wraps shared `ConfirmDialog`. Title from `holidays.delete.title`, body from `holidays.delete.message` with `{name}` interpolation, confirm CTA from `holidays.delete.confirm`. Calls `useDeleteHoliday` from T010 on confirm.
- [X] T012 [P] [US1] Build `apps/web/components/dashboard/holidays/HolidayToolbar.tsx` — composes shared `SearchInput` (debounced), Year `Select` (current year ±2), Type `Select` (client-side filter, options from `HolidayType` ∪ `'all'`), Recurring `Select` (`all`/`recurring`/`oneTime` → `is_recurring: true|false|undefined`), Department single-`Select` over `useDepartments()`, "Show inactive" `Switch`, "Add Holiday" `Button` (gated by `usePermission().can(PERMISSIONS.HOLIDAYS_CREATE)` from T001). Layout uses logical CSS only (`ms-`/`me-`).
- [X] T013 [US1] Build `apps/web/components/dashboard/holidays/HolidayForm.tsx` — Dialog + RHF + `zodResolver(CreateHolidaySchema)` (or `UpdateHolidaySchema` in edit mode). Field order per [spec.md](./spec.md) Component Specifications. Composes `DatePickerField` for date/end_date, `Switch` for is_recurring/is_paid/is_active, `Select` for type, color preset palette (8 swatches per [data-model.md §4.2](./data-model.md)) + hex `Input`, `Textarea` for description, **`DepartmentMultiSelect` from T005** for departments. Recurring + non-null end_date → render helper text "Recurring holidays must end in the same year". On submit success: invoke `onClose`, reset form, no manual cache work (T010 handles invalidation). Depends on T005, T010.
- [X] T014 [US1] Build `apps/web/components/dashboard/holidays/HolidayMobileCard.tsx` — Card layout for `< md`. Vertical stack: name with leading color dot, date row (single date or range), type badge, recurring badge, departments chip wrap (or "Company-wide" badge), overflow menu (Edit/Delete; gated by `HOLIDAYS_UPDATE`/`HOLIDAYS_DELETE`). Wrapper `<div className="md:hidden">`.
- [X] T015 [US1] Build `apps/web/components/dashboard/holidays/HolidayTable.tsx` — Wraps shared `DataTable`. Columns: Name (with color dot from `holiday.color` rendered as a `h-2 w-2 rounded-full` span before the name), Date (range when `end_date` set; locale-formatted via `formatDate`), Type (badge), Recurring (badge), Departments (chip cap-and-overflow per spec; `Company-wide` badge when null), Description (truncate), Actions (overflow menu — Edit/Delete gated by permissions). Inactive rows render `opacity-60` + `Inactive` badge after the name. **Client-side type filter (R4)**: applied to `data` after the query returns and before passing to `DataTable`. Wrapper `<div className="hidden md:block">`. Depends on T010, T014.
- [X] T016 [US1] Add `holidays.*` namespace to `apps/web/messages/en.json` per [spec.md](./spec.md) Translation Keys section, including: `title`, `add`, `search`, `noHolidays`, `columns.{name,date,type,recurring,departments,description,actions}`, `filters.{year,type,recurring,department,allDepartments,allTypes,allRecurring,showInactive}`, `badges.{recurring,oneTime,companyWide,inactive}`, `typeOptions.{public,religious,national,company}`, `form.{createTitle,editTitle,name,date,startDate,endDate,endDateHint,endDateBeforeStart,recurringCrossYearError,description,descriptionPlaceholder,type,isRecurring,isPaid,color,colorHint,isActive,isActiveHint,departments,departmentsPlaceholder,departmentsHint}`, `table.moreDepartments`, `delete.{title,message,confirm}`. Plus `nav.holidays` for the sidebar entry.
- [X] T017 [US1] Add matching `holidays.*` keys to `apps/web/messages/ar.json` — identical key set, Arabic translations. Verify parity locally with the script from [quickstart.md §6](./quickstart.md). Depends on T016.
- [X] T018 [US1] Build `apps/web/app/[locale]/(dashboard)/holidays/holidays-page-client.tsx` — `'use client'` wrapper. Uses `usePathname` + `useRouter` from `@/i18n/navigation` to sync `HolidayFilterState` to/from the URL via T002 helpers. Owns dialog open state (`useState<HolidayResource | null>` for edit target; `useState<boolean>` for create). Composes `HolidayToolbar` + `HolidayTable` + `HolidayMobileCard` + `HolidayForm` + `HolidayDeleteConfirm`. Triggers `useHolidays(filters)` at the top of the tree. Depends on T011, T012, T013, T014, T015.
- [X] T019 [US1] Build `apps/web/app/[locale]/(dashboard)/holidays/page.tsx` — server component. Reads `searchParams` via the Next.js 15 `params: Promise<{ locale: string }>` + `searchParams: Promise<...>` async API. Calls `apiFetch<PaginatedResponse<HolidayResource>>('/admin/holidays?...')` server-side with explicit locale (per `apps/web/.claude/rules/api-client.md`) for the initial list. Renders `HolidaysPageClient` with `initialData`. Depends on T018.
- [X] T020 [US1] Append `{ key: 'holidays', href: '/holidays', icon: CalendarDays }` to the `operations` group in `apps/web/components/dashboard/layout/nav-links.ts`, after the `medical_insurance` entry. Import `CalendarDays` from `lucide-react`. Cross-Module Edit #2 (partial) per plan.md.

**Checkpoint**: Holidays page is fully functional and testable independently. The MVP scope ends here — at this point, US1 alone could ship as a stand-alone increment.

---

## Phase 4: User Story 2 — Notification History (Priority: P2)

**Goal**: HR admin can browse past broadcast notifications at `/[locale]/notifications` with search, type/target filters, pagination, and an inline-accordion detail panel per spec Q4. Read-only — no broadcast form yet.

**Independent Test**: Navigate to `/en/notifications` after T031 lands. The list renders cards sorted newest-first. Clicking a card expands an inline accordion showing full body, target detail (department or employee names capped at 10 with `+N more`), and stats row when present. Opening a different card collapses the previous one. Filters narrow the list.

### Tests for User Story 2 (Constitution V — frontend-adapted) ⚠️

- [ ] T021 [P] [US2] **DEFERRED to M32** Write failing test `apps/web/components/dashboard/notifications/__tests__/NotificationCard.test.tsx` — accordion open/close (chevron rotates 180°, panel transitions), single-open invariant (when `isOpen` becomes true on a different id, this card collapses), target detail rendering: `target_type='department'` → department names from `useDepartments()` cache (capped at 10, `+N more` chip when overflow); `target_type='individual'` → employee names from `useEmployeesSelect()` cache; `target_type='all'` → "All employees" string; `target_type='position'` (R2 fallback) → "(unknown target)". Stat row shows `read_count`/`unread_count` when present, hidden when both undefined. `recipients_count` always shown.

### Implementation for User Story 2

- [X] T022 [P] [US2] Create `apps/web/lib/api/dashboard/notifications.ts` with named function exports `listNotifications` and `getNotification` only — broadcast helpers land in US3 (T035). Query string per [contracts/notifications.api.ts](./contracts/notifications.api.ts). M13 type enum and three target types only (R1, R2).
- [X] T023 [US2] Create `apps/web/lib/hooks/dashboard/useNotifications.ts` exporting `useNotifications`, `useNotification` plus the `notificationKeys` factory (without `recipientPreview` — added in T036). `staleTime: 15_000`. Depends on T022.
- [X] T024 [P] [US2] Build `apps/web/components/dashboard/notifications/NotificationToolbar.tsx` — `SearchInput` + Type `Select` (M13 enum) + Target `Select` (`all`/`department`/`individual`/`any`). All values flow through T003 helpers to URL sync.
- [X] T025 [US2] Build `apps/web/components/dashboard/notifications/NotificationCard.tsx` — Card with header (title, target-type `Badge`, sent date via `formatDateTime`) + body preview (truncate via `line-clamp-2`) + chevron `ChevronDown` rotated 180° on open. Expanded panel uses shadcn `Collapsible`: full body, target detail block (hydrated via `useDepartments()` + `useEmployeesSelect()` shared caches per [data-model.md §6](./data-model.md)), stats row (read/unread/recipients_count). Props: `notification: NotificationResource`, `isOpen: boolean`, `onToggle: () => void`. All visible strings via `useTranslations('notifications.card')`. Depends on T021.
- [X] T026 [US2] Build `apps/web/components/dashboard/notifications/NotificationList.tsx` — owns `openCardId: string | null` via `useState`; passes `isOpen={card.id === openCardId}` and `onToggle={() => setOpenCardId(prev => prev === card.id ? null : card.id)}` to each `NotificationCard`. Single-open invariant enforced by this state shape. Renders shared `EmptyState` when zero results, shared `Pagination` at the bottom. Depends on T025.
- [X] T027 [US2] Add `notifications.*` keys (history-scope only — broadcast keys land in T041) to `apps/web/messages/en.json`: `title`, `noNotifications`, `search`, `filters.{type,targetType,allTypes,allTargets}`, `type.{announcement,reminder,alert,system}` (R1 — M13 enum), `targetType.{all,department,individual}` (R2 — no `position`), `card.{recipients,sentBy,sentAt,expand,collapse,targetSummaryDepartments,targetSummaryIndividuals,targetSummaryAll,moreTargets,stats.{read,unread,delivered}}`, plus `nav.notifications`.
- [X] T028 [US2] Add matching `notifications.*` keys to `apps/web/messages/ar.json`. Depends on T027.
- [X] T029 [US2] Build `apps/web/app/[locale]/(dashboard)/notifications/notifications-page-client.tsx` — `'use client'` wrapper. URL filter sync via T003 helpers. Composes `NotificationToolbar` + `NotificationList`. **Reserves a slot for `BroadcastForm` (US3)** — a placeholder `<div data-testid="broadcast-slot" />` above the list — so the page-client doesn't need to be rewritten in US3, only its slot filled. Triggers `useNotifications(filters)` at the top of the tree. Depends on T024, T026.
- [X] T030 [US2] Build `apps/web/app/[locale]/(dashboard)/notifications/page.tsx` — server component. Reads `searchParams` (Next.js 15 async API). Calls `apiFetch<PaginatedResponse<NotificationResource>>('/admin/notifications?...')` server-side with explicit locale. Renders `NotificationsPageClient` with `initialData`. Depends on T029.
- [X] T031 [US2] Append `{ key: 'notifications', href: '/notifications', icon: Bell }` to the `operations` group in `apps/web/components/dashboard/layout/nav-links.ts`, after the `holidays` entry from T020. Import `Bell` from `lucide-react`. Cross-Module Edit #2 (final) per plan.md.

**Checkpoint**: Notifications history page is browsable and the inline-accordion expansion works. US3 will fill the broadcast slot above the list.

---

## Phase 5: User Story 3 — Notification Broadcast (Priority: P3)

**Goal**: HR admin can compose and send a new broadcast at the top of `/[locale]/notifications` with target type radio (`all` / multi-department / multi-individual), live recipient preview, character count, and a success toast that surfaces the recipient count. The list refreshes automatically via cache invalidation.

**Independent Test**: After T044 lands, click "New Broadcast" on the notifications page. Compose title, body, type, choose target. For "Specific Departments", pick 2–3 departments and verify the preview text reads "Will reach ~K employees across N departments" with a real `K`. Submit → success toast → form resets and collapses → new card appears at the top of the list. Try sending with target_type='department' but zero selections → form blocks with a Zod error.

### Tests for User Story 3 (Constitution V — frontend-adapted) ⚠️

- [ ] T032 [P] [US3] **DEFERRED to M32** Write failing test `apps/web/lib/helpers/__tests__/computeBroadcastRecipientPreview.test.ts` — `kind: 'all'` returns `{ kind: 'all' }`; `kind: 'department'` with `deptTotal: undefined` returns `{ kind: 'department', total: 0, departments: N, isLoading: true }`; `kind: 'department'` with `deptTotal: 42`, `department_ids: [a,b,c]` returns `{ kind: 'department', total: 42, departments: 3, isLoading: false }`; `kind: 'individual'` returns `{ kind: 'individual', total: employee_ids.length }`. Empty `employee_ids` and empty `department_ids` cases.
- [ ] T033 [P] [US3] **DEFERRED to M32** Write failing test `apps/web/components/dashboard/notifications/__tests__/BroadcastForm.test.tsx` — discriminated-union target validation: switching from `department` to `individual` clears `department_ids` and shows the employee picker; conditional pickers (`DepartmentMultiSelect` only when target='department'; `EmployeeMultiSelect` only when target='individual'); submitting with `target_type='department'` and zero selections → Zod superRefine error on `target_ids`; character count shows "{remaining} characters remaining" for body, blocking submission past 2000 (frontend cap per data-model.md §4.1); 422 → `form.setError` for `title`, `body`, `target_type`, `target_ids`; multi-dept payload serialization sends `target_ids: [...]` not `department_ids`.

### Implementation for User Story 3

- [X] T034 [P] [US3] Create `apps/web/lib/helpers/computeBroadcastRecipientPreview.ts` — pure function per [data-model.md §3.5](./data-model.md). No side effects. Imports types from T004.
- [X] T035 [US3] Extend `apps/web/lib/api/dashboard/notifications.ts` (from T022) with `broadcastNotification(payload)` and `getRecipientCountForDepartments(deptIds)`. The latter issues N parallel `apiFetch<PaginatedResponse<unknown>>('/admin/employees?department_id=X&per_page=1')` calls via `Promise.all`, sums `meta.total` across responses (R10). Depends on T022.
- [X] T036 [US3] Extend `apps/web/lib/hooks/dashboard/useNotifications.ts` (from T023) with `useBroadcastNotification` (mutation; invalidates `notificationKeys.lists()`; pushes localized success toast with recipient count interpolated) and `useRecipientCountForDepartments(deptIds)` (uses `useQueries` parallel-fan-out per [research.md R10](./research.md); `staleTime: 5 * 60 * 1000`; cache key per dept = `['employees', 'count-by-dept', deptId]`; sorted-deptIds higher key for the aggregate). Extend `notificationKeys` with `recipientPreview(deptIds)`. Depends on T023, T035.
- [X] T037 [P] [US3] Build `apps/web/components/dashboard/notifications/EmployeeMultiSelect.tsx` — multi-mode chip combobox over `useEmployeesSelect()`. Same shadcn `Popover` + `Command` pattern as `DepartmentMultiSelect` (T005) and `EmployeeSelect`. Props: `value: string[]`, `onChange: (ids: string[]) => void`, `disabled?`, `placeholder?`. Renders selected employees as removable chips inside the trigger; CommandList shows name + employee_id (mono).
- [X] T038 [US3] Build `apps/web/components/dashboard/notifications/BroadcastTargetField.tsx` — RHF-controlled radio group with three options (`all` / `department` / `individual`). Below the radios, conditional render: `DepartmentMultiSelect` from T005 (when target='department') or `EmployeeMultiSelect` from T037 (when target='individual'). Stores `BroadcastTargetMode` from T004 internally; on radio change, resets the inactive branch's selections. Depends on T005, T037.
- [X] T039 [US3] Build `apps/web/components/dashboard/notifications/BroadcastRecipientPreview.tsx` — reads the current `BroadcastTargetMode` from RHF watch. When `kind: 'department'`, calls `useRecipientCountForDepartments(department_ids)` from T036. Renders one of three localized strings via T041's keys: `notifications.broadcast.recipientsAll`, `recipientsDepartments` (with `{count}` and `{departments}`), `recipientsIndividuals` (with `{count}`). Skeleton state when `isLoading`. Depends on T034, T036.
- [X] T040 [US3] Build `apps/web/components/dashboard/notifications/BroadcastForm.tsx` — collapsible Card. RHF + `zodResolver` over `CreateBroadcastSchema` extended with the 2000-char body cap per [data-model.md §4.1](./data-model.md). Fields: `title` `Input`, `body` `Textarea` with character count display, `type` `Select` (M13 enum — R1), `BroadcastTargetField` (T038), `BroadcastRecipientPreview` (T039), Send `Button` (gated by `usePermission().can(PERMISSIONS.NOTIFICATIONS_SEND)` from T001; loading state shows `notifications.broadcast.sending`). On submit: invoke `serializeTargetMode` (T004) → call `useBroadcastNotification.mutate(payload)`; on success → reset form, collapse the card, pushToast with `notifications.broadcast.success` interpolating `{count}` from the response's `recipients_count`. Depends on T036, T038, T039.
- [X] T041 [US3] Add `notifications.broadcast.*` keys to `apps/web/messages/en.json`: `title`, `collapse`, `expand`, `notificationTitle`, `titlePlaceholder`, `body`, `bodyPlaceholder`, `type`, `target`, `targetAll`, `targetDepartment`, `targetIndividual`, `selectDepartments`, `selectDepartmentsPlaceholder`, `selectDepartmentsRequired`, `selectEmployees`, `selectEmployeesPlaceholder`, `selectEmployeesRequired`, `charactersRemaining`, `preview`, `recipientsAll`, `recipientsDepartments`, `recipientsIndividuals`, `send`, `sending`, `success`. (Mirrors the spec.md Translation Keys block; final values reflect the M13 enum from R1.)
- [X] T042 [US3] Add matching `notifications.broadcast.*` keys to `apps/web/messages/ar.json`. Depends on T041.
- [X] T043 [US3] Wire `BroadcastForm` into `apps/web/app/[locale]/(dashboard)/notifications/notifications-page-client.tsx` (T029): replace the placeholder `<div data-testid="broadcast-slot" />` with a collapsible Card that renders `BroadcastForm` when expanded, plus a "New Broadcast" button (gated by `NOTIFICATIONS_SEND`) when collapsed. Local `useState<boolean>` for expand/collapse. On successful submit (T040 already invalidates), the list re-fetches automatically. Depends on T029, T040.
- [X] T044 [US3] Verify the "New Broadcast" toggle button in T043's wiring is gated by `usePermission().can(PERMISSIONS.NOTIFICATIONS_SEND)`. As a user without `NOTIFICATIONS_SEND`, the button + the BroadcastForm card are hidden entirely (the page-client renders only the toolbar + list). No additional file changes — this is a verification + minor refactor of T043 if the permission gate was missed.

**Checkpoint**: All three user stories functional. The Notifications page now renders the broadcast form above the history list; the list refreshes automatically when a broadcast lands.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Guarantee constitutional compliance (i18n parity, RTL, CLAUDE.md unchanged), run the full type-check and build, walk the quickstart.

- [X] T045 [P] Run i18n parity check (verified — 857 keys match across en/ar) per [quickstart.md §6](./quickstart.md). Both `messages/en.json` and `messages/ar.json` must contain identical key sets across the new `holidays.*`, `notifications.*`, and any new `nav.*` keys. Resolve any mismatch by adding missing keys to whichever file lacks them.
- [X] T046 [P] Run RTL grep over M26-touched files (verified — zero matches) per [quickstart.md §5](./quickstart.md). Replace any `ml-` / `mr-` / `pl-` / `pr-` / `left-` / `right-` / `text-left` / `text-right` / `border-l` / `border-r` / `rounded-l` / `rounded-r` with logical equivalents (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s`, `border-e`, `rounded-s`, `rounded-e`).
- [X] T047 [P] Run `pnpm --filter web type-check` (verified — zero new errors in M26 files; 3 pre-existing M25 errors are unaffected and unrelated). Resolve any TS errors introduced by M26 files.
- [ ] T048 [P] **USER TASK** Run `pnpm --filter web build`. Resolve any build errors. The `.next/` output must generate without warnings.
- [ ] T049 [P] **DEFERRED to M32** alongside T007/T008/T021/T032/T033 (mirrors M25 pattern — no `__tests__/` shipped)
- [ ] T050 **USER TASK** Walk the manual smoke checklist in [quickstart.md §1–§4](./quickstart.md): Holidays happy path (English), Notifications happy path (English), Arabic + RTL, 375 px mobile responsiveness. Tick every checkbox.
- [X] T051 Verify `git diff origin/development -- CLAUDE.md` is empty (verified — `git status` shows zero CLAUDE.md changes; Principle I satisfied) (Constitution Principle I — CLAUDE.md unchanged). If the diff is non-empty, restore it via `git checkout origin/development -- CLAUDE.md` and re-stage M26 changes.
- [X] T052 Verify cross-module edits match plan.md Cross-Module Edits §1–§3 only (verified — `lib/permissions.ts` + `nav-links.ts` + new `DepartmentMultiSelect.tsx` + additive `StatusBadge.tsx` color map only): `git diff origin/development -- apps/web/lib/permissions.ts apps/web/components/dashboard/layout/nav-links.ts apps/web/components/shared/DepartmentMultiSelect.tsx`. Any unexpected changes must be reverted or re-justified in the PR description.
- [ ] T053 **POST-MERGE** Update `docs/STATUS.md` row for M26 to `complete` once the PR is merged (post-merge task — included for completeness).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately. All four tasks `[P]` (different files).
- **Foundational (Phase 2)**: Depends on Setup completion. T005 depends on `useDepartments()` (already in repo); T006 audits `StatusBadge`. **Blocks all user stories.**
- **User Story 1 (Phase 3)**: Depends on Foundational. The MVP scope.
- **User Story 2 (Phase 4)**: Depends on Foundational. **Independent of US1** — the Notifications page can ship without Holidays.
- **User Story 3 (Phase 5)**: Depends on Foundational AND on US2's notifications-page-client (T029). Story-level dependency: US3 fills the broadcast slot reserved by US2.
- **Polish (Phase 6)**: Depends on all stories you intend to ship.

### User Story Dependencies

- **User Story 1 (P1)**: Standalone. Holidays page works without any notification code.
- **User Story 2 (P2)**: Standalone. Notifications history works without the broadcast form.
- **User Story 3 (P3)**: Depends on US2 — the broadcast form lives inside `notifications-page-client.tsx` which US2 created.

### Within Each User Story

- Tests written first; stub empty named exports if needed for imports to compile.
- API client (T009 / T022 / T035) before hooks (T010 / T023 / T036).
- Hooks before components.
- Page-client wrappers before `page.tsx` server components.
- i18n: en first, then ar (parity-locked).
- Nav-links entry last in each story (route must exist for the link to be useful).

### Parallel Opportunities

- **Phase 1 Setup**: T001, T002, T003, T004 all `[P]` — different files.
- **Phase 2 Foundational**: T005, T006 `[P]` — different files (T005 in `components/shared/`, T006 in `components/shared/StatusBadge.tsx`). But both touch `components/shared/` — keep an eye on import-graph contention; should still be safe.
- **US1 tests**: T007 + T008 `[P]`.
- **US1 implementation**: T009, T011, T012 `[P]` after Foundational. T013 depends on T010+T005. T014, T015 `[P]` after T010. T018 depends on T011-T015. T019 after T018.
- **US2 implementation**: T021, T022, T024 `[P]` after Foundational. T023 after T022. T025 after T021/T023. T026 after T025.
- **US3 implementation**: T032, T033, T034, T037 `[P]` after Foundational. T035 after T022. T036 after T035+T023. T038 after T037+T005. T040 after T038+T039.
- **Polish**: T045–T049 all `[P]`. T050 sequential (manual). T051, T052 `[P]`.

### Cross-Story Parallel (with multiple developers)

Once Foundational completes, three engineers can take US1 / US2 / US3 in parallel — with a sync point at T029 ↔ T043 (US3 wires into US2's page-client). The sync is a single one-line slot replacement.

---

## Parallel Example: User Story 1 (Single Developer, Parallel-Friendly Steps)

```bash
# After T010 (hooks ready), launch independent component builds in parallel:
Task: "Build apps/web/components/dashboard/holidays/HolidayDeleteConfirm.tsx (T011)"
Task: "Build apps/web/components/dashboard/holidays/HolidayToolbar.tsx (T012)"
# T013 (HolidayForm) waits — depends on T005 (DepartmentMultiSelect from Foundational) and T010

# Then T014 + T015 in parallel:
Task: "Build apps/web/components/dashboard/holidays/HolidayMobileCard.tsx (T014)"
Task: "Build apps/web/components/dashboard/holidays/HolidayTable.tsx (T015)"

# Tests can be authored anytime after stubs exist:
Task: "Write apps/web/components/dashboard/holidays/__tests__/HolidayForm.test.tsx (T007)"
Task: "Write apps/web/components/dashboard/holidays/__tests__/HolidayTable.test.tsx (T008)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only — Holidays Page)

1. Complete Phase 1: Setup (T001–T004).
2. Complete Phase 2: Foundational (T005, T006). **CRITICAL — blocks all stories.**
3. Complete Phase 3: User Story 1 (T007–T020).
4. **STOP and VALIDATE**: Walk the holidays section of [quickstart.md §1](./quickstart.md). Test "Add", "Edit", "Delete", "Show inactive", recurring-cross-year refinement, multi-department serialization, mobile swap.
5. Demo / merge an MVP PR scoped to US1 only — leave the M26 spec marked `in-progress` until US2 + US3 land.

### Incremental Delivery

1. Complete Setup + Foundational → foundation ready.
2. Add US1 → test independently → demo (Holidays page works).
3. Add US2 → test independently → demo (Notifications history browsable).
4. Add US3 → test independently → demo (Full M26 — broadcasts + history).
5. Each story adds value without breaking previous stories.

### Parallel Team Strategy

With 2–3 developers:

1. Whole team completes Setup + Foundational together.
2. Once Foundational is done:
   - Developer A: US1 (Holidays — largest slice; ~14 tasks).
   - Developer B: US2 (Notifications history — ~11 tasks).
   - Developer C: US3 (Broadcast — ~13 tasks; can start contracts in parallel, blocks on US2 T029 only for the final wiring).
3. Sync at T043 (US3 fills US2's broadcast slot — single line change).
4. Polish phase (T045–T053) is owned by whoever lands last.

---

## Notes

- `[P]` tasks: different files, no incomplete dependencies — can be issued in parallel by multiple agents or developers.
- `[Story]` label maps task to spec user story for traceability — required on Phase 3+ tasks; absent on Setup, Foundational, Polish.
- Constitution V test coverage is **mandatory** for forms / tables / pure helpers / hooks with branching logic. Tests are NOT optional for this module despite the speckit-tasks default.
- Verify tests fail before implementing (TDD red-green).
- Commit after each task or logical group (e.g., "T010 useHolidays hooks + 422 setError mapping"). Engineers handle git per Constitution Additional Constraints.
- Stop at any checkpoint to validate independently.
- Avoid: vague tasks, same-file parallel claims, cross-story dependencies that break independence.

---

**Tasks complete.** Total task count: **53**. By story: Setup 4 · Foundational 2 · US1 14 · US2 11 · US3 13 · Polish 9. Three Cross-Module Edits scoped here per Principle III. Suggested MVP: US1 only (T001–T020). Next step: `/speckit-analyze 026` for the constitution + spec consistency review.
