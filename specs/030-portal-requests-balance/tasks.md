# Tasks: M030 — Portal Requests & Balance

**Input**: Design documents from `/specs/030-portal-requests-balance/`
**Branch**: `030-portal-requests-balance`
**Status**: Majority implemented during M029 session. Remaining tasks are targeted fixes and completions.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to
- `[X]` = already complete; `[ ]` = still needs implementation

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: API client, TanStack Query hooks, shared types — prerequisite for all user stories.

- [X] T001 Add `RequestDetailItem` type extending `RequestListItem` in `apps/web/lib/api/portal/leaves.ts`
- [X] T002 Update `portalGetRequest()` return type to `ApiResponse<RequestDetailItem>` in `apps/web/lib/api/portal/leaves.ts`
- [X] T003 [P] Add `portalListVacationTypes()`, `portalListAttendanceTypes()`, `portalGetBalance()`, `portalCreateRequest()`, `portalCancelRequest()` to `apps/web/lib/api/portal/leaves.ts`
- [X] T004 [P] Add all hooks (`usePortalMyRequests`, `usePortalMyRequest`, `usePortalMyBalance`, `usePortalVacationTypes`, `usePortalAttendanceTypes`, `usePortalSubmitRequest`, `usePortalCancelRequest` with optimistic update) in `apps/web/lib/hooks/portal/usePortalLeaves.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: i18n key completeness — all components depend on these keys being present.

- [X] T005 [P] Add `portalWizard.noLimit`, `portalWizard.pending`, `portalWizard.daysUnit` to `apps/web/messages/en.json`
- [X] T006 [P] Add same 3 keys in Arabic to `apps/web/messages/ar.json`
- [X] T007 [P] Add `portalRequests.escalated` and full `portalRequests.detail.*` sub-namespace (14 keys) to `apps/web/messages/en.json`
- [X] T008 [P] Add same keys in Arabic to `apps/web/messages/ar.json`
- [X] T009 Fix hardcoded `" days"` string — use `t('daysUnit')` instead in `apps/web/components/portal/requests/RegulationCard.tsx:87`

---

## Phase 3: User Story 1 — View Requests & Request Detail (Priority: P1) 🎯 MVP

**Goal**: Employee can see all their requests in a filterable list and tap through to a full detail view with cancel action.

**Independent Test**: Navigate to `/portal/requests`, see request cards; tap one → detail page loads with correct type name, status badge, dates, reason, and cancel button (for pending only).

### Implementation for User Story 1

- [X] T010 [P] [US1] Build `MyRequestsList` with status tabs (All/Pending/Approved/Rejected/Cancelled), `RequestCard` with status badge and cancel button, in `apps/web/components/portal/requests/MyRequestsList.tsx`
- [X] T011 [P] [US1] Create `apps/web/app/[locale]/portal/(portal)/requests/page.tsx` (RSC page wrapping `MyRequestsList`)
- [X] T012 [P] [US1] Build `RequestDetail` component (type name, status badge, date rows, review section, cancel dialog) in `apps/web/components/portal/requests/RequestDetail.tsx`
- [X] T013 [P] [US1] Create `apps/web/app/[locale]/portal/(portal)/requests/[id]/page.tsx` (RSC page wrapping `RequestDetail`)
- [X] T014 [US1] Add `<Link href={`/portal/requests/${r.id}`}>` wrapping each request card in `apps/web/components/portal/requests/MyRequestsList.tsx` so tapping navigates to the detail page

**Checkpoint**: Employee can browse request list, tap a card, view full detail, and cancel a pending request.

---

## Phase 4: User Story 2 — Submit Vacation Request (Priority: P2)

**Goal**: Employee can submit a vacation request through the 4-step wizard with balance preview and regulation checks.

**Independent Test**: Start wizard → select "Vacation" → pick a type → set date range → see `VacationRegulationCard` update → add reason → submit → redirected to the created request detail page.

### Implementation for User Story 2

- [X] T015 [P] [US2] Build `RequestWizard` with step 0 (category select), step 1 (vacation type cards), step 2 (date range + `VacationRegulationCard`), step 3 (reason + attachments + submit) in `apps/web/components/portal/requests/RequestWizard.tsx`
- [X] T016 [P] [US2] Build `VacationRegulationCard` (notice days, monthly limit, balance tile) in `apps/web/components/portal/requests/RegulationCard.tsx`
- [X] T017 [P] [US2] Create `apps/web/app/[locale]/portal/(portal)/requests/new/page.tsx` (RSC page wrapping `RequestWizard`)
- [X] T018 [US2] After successful submit, redirect to created request detail — change `router.push('/portal/requests')` to `router.push(`/portal/requests/${result.data.id}`)` using the response `id` in `apps/web/components/portal/requests/RequestWizard.tsx:onSubmit`
- [X] T019 [US2] Disable vacation type card when remaining balance = 0 — check `selectedBalance?.available === 0` in `VacationTypeCard` and add `disabled` + `{t('noBalance')}` label in `apps/web/components/portal/requests/RequestWizard.tsx`
- [X] T020 [US2] Change reason Zod schema from `min(1)` to `min(10)` in `WizardSchema` in `apps/web/components/portal/requests/RequestWizard.tsx:41`

**Checkpoint**: Vacation request wizard submits and lands on the new request's detail page; zero-balance types are disabled.

---

## Phase 5: User Story 3 — Submit Attendance Request (Priority: P3)

**Goal**: Employee can submit an attendance adjustment request with date, time range, and regulation checks.

**Independent Test**: Start wizard → select "Attendance Adjustment" → pick a type → set date + start/end time → see `AttendanceRegulationCard` → add reason → submit → redirected to detail page. If monthly limit exhausted, Next button is disabled on step 2.

### Implementation for User Story 3

- [X] T021 [P] [US3] Build attendance branch of `RequestWizard` — step 1 attendance type cards with limit-reached disabled state, step 2 date + 24h time selects + `AttendanceRegulationCard` in `apps/web/components/portal/requests/RequestWizard.tsx`
- [X] T022 [P] [US3] Build `AttendanceRegulationCard` and `isAttendanceLimitReached` in `apps/web/components/portal/requests/RegulationCard.tsx`
- [X] T023 [US3] Add client-side 5MB file size validation in `handleFiles` — reject files where `f.size > 5 * 1024 * 1024` with `pushToast({ variant: 'error', title: t('fileTooLarge') })` in `apps/web/components/portal/requests/RequestWizard.tsx:handleFiles`
- [X] T024 [US3] Add `portalWizard.fileTooLarge` key to `apps/web/messages/en.json` and `ar.json` (required by T023)

**Checkpoint**: Attendance requests submit correctly; oversized files are rejected client-side.

---

## Phase 6: User Story 4 — View Leave Balance (Priority: P4)

**Goal**: Employee can see their vacation balance per type (with progress bar) and attendance type usage for the current month.

**Independent Test**: Navigate to `/portal/balance` → see vacation tiles with Total/Used/Pending/Available + progress bar, and attendance usage tiles for types with limits.

### Implementation for User Story 4

- [X] T025 [P] [US4] Build `BalancePage` component (vacation `BalanceTile` cards + attendance usage tiles) in `apps/web/components/portal/requests/BalancePage.tsx`
- [X] T026 [P] [US4] Create `apps/web/app/[locale]/portal/(portal)/balance/page.tsx` (RSC page wrapping `BalancePage`)

**Checkpoint**: Balance page shows complete vacation and attendance usage data.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: RTL verification, a11y checks, STATUS.md update.

- [X] T027 [P] Verify all request card touch targets ≥ 44px (min-h-11) and wizard navigation buttons ≥ 44px in `apps/web/components/portal/requests/MyRequestsList.tsx` and `RequestWizard.tsx`
- [X] T028 [P] Verify RTL layout: wizard step dots left→right, `ChevronLeft`/`ChevronRight` have `rtl:rotate-180`, `ArrowLeft` in `RequestDetail` has `rtl:rotate-180`, no `ml-`/`mr-`/`pl-`/`pr-` classes across all M030 components
- [X] T029 Update `docs/STATUS.md` — change M030 from `not-started` to `complete`, set completed date to 2026-05-12, update Employee Portal summary row counts

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: ✅ Complete
- **Foundational (Phase 2)**: ✅ Complete — i18n keys in place
- **User Story 1 (Phase 3)**: 1 task remaining (T014 — add card link)
- **User Story 2 (Phase 4)**: 3 tasks remaining (T018 redirect, T019 zero-balance disable, T020 min(10))
- **User Story 3 (Phase 5)**: 2 tasks remaining (T023 5MB validation, T024 i18n key)
- **User Story 4 (Phase 6)**: ✅ Complete
- **Polish (Phase 7)**: 3 tasks (RTL/a11y check + STATUS.md)

### Remaining Tasks (execution order)

```
T024 (add i18n key) → T023 (file size guard) — sequential, same file
T014 (card link)    — independent, MyRequestsList.tsx
T018 (redirect)     — independent, RequestWizard.tsx
T019 (zero balance) — independent, RequestWizard.tsx
T020 (min 10)       — independent, RequestWizard.tsx
T027–T028 (a11y/RTL review) — after above
T029 (STATUS.md)    — last
```

### Parallel Opportunities

```
# These can run simultaneously (different files / independent logic):
T014  apps/web/components/portal/requests/MyRequestsList.tsx
T024  apps/web/messages/en.json + ar.json

# Then in parallel:
T018  RequestWizard.tsx — onSubmit redirect
T019  RequestWizard.tsx — VacationTypeCard zero-balance
T020  RequestWizard.tsx — WizardSchema min(10)
T023  RequestWizard.tsx — handleFiles 5MB guard
```

---

## Implementation Strategy

### Remaining Work Only

All phases 1–2 and phase 6 are complete. The remaining open tasks are:

1. **T014** — Add `<Link>` to request cards (5 min)
2. **T018** — Redirect wizard to detail after submit (5 min)
3. **T019** — Zero-balance vacation type disable (10 min)
4. **T020** — min(10) reason validation (2 min)
5. **T024 → T023** — File size i18n key + 5MB guard (10 min)
6. **T027–T028** — RTL/a11y spot-check (10 min)
7. **T029** — Mark STATUS.md complete (2 min)

**Total remaining effort: ~45 minutes**

### Validation

Run after all tasks complete:
- `pnpm tsc --noEmit` — zero errors
- Navigate `/portal/requests` → tap card → detail loads
- Navigate `/portal/requests/new` → submit vacation → lands on `/portal/requests/:id`
- Attempt to add a 10MB file → rejected with toast
- Switch to Arabic locale — all strings translated, RTL layout correct
