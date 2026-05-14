# Quickstart — Departments & Positions Pages (M035)

**Branch**: `035-departments-positions-pages` | **Date**: 2026-05-10

A scripted manual smoke test to verify the feature end-to-end after `/speckit-implement` finishes.
This doubles as the QA recipe a reviewer can follow.

---

## Prerequisites

1. **Postgres up**: `docker start hrm_postgres`
2. **API + web running**: `pnpm dev` from repo root.
3. **Logged in** as an HR admin user with all `DEPARTMENTS_*` and `POSITIONS_*` permissions.
   The seed admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `apps/api/.env`) qualifies.
4. **Test data**: At least 3 departments and 3 positions in the database. The repo's
   `prisma/seed.ts` produces enough; if your DB is fresh, run `pnpm --filter api db:seed`.

---

## Smoke test 1 — English locale (LTR)

1. Visit `http://localhost:3000/en/departments`.
   - **Expect**: a table with columns Name, Parent, Employees, Positions, Status, Actions.
   - Skeleton rows visible briefly during the first load (fed from RSC prefetch — should be near-instant).
2. Type "eng" in the search box.
   - **Expect**: after 300ms, the table filters to departments matching "eng" (case-insensitive).
3. Click the "Active" status filter, change to "All".
   - **Expect**: inactive departments (if any) appear with a grey badge.
4. Click "Add Department".
   - **Expect**: a modal opens with fields Name, Parent (combobox, defaults to "— None"),
     Description, Active (switch, on).
5. Submit with empty Name.
   - **Expect**: inline error "Name is required" (or the localized validation message).
6. Fill Name = "QA Smoke Test", leave Parent empty, click Save.
   - **Expect**: dialog closes; success toast renders the server-translated message
     (e.g. "Department created"); table refreshes to include the new row.
7. Click the new row.
   - **Expect**: edit dialog opens prefilled with Name = "QA Smoke Test".
8. Change Name to "QA Smoke Test 2", set Parent to an existing department via the combobox, Save.
   - **Expect**: success toast; row reflects the new name and parent.
9. Open the row's actions menu, click "Deactivate".
   - **Expect**: optimistic update — status badge goes grey immediately; success toast appears
     after API confirms.
10. Open actions on a department that has employees attached (Engineering from the seed).
    - **Expect**: the Delete item is disabled. Hover it.
    - **Expect**: tooltip shows "Cannot delete — has N employees, M positions, K sub-departments"
      (counts come from the row).
11. Open actions on the new "QA Smoke Test 2" department (which has no references).
    - **Expect**: Delete is enabled.
12. Click Delete → confirm in `ConfirmDialog`.
    - **Expect**: success toast "Department deleted"; row disappears.

---

## Smoke test 2 — Positions page

1. Visit `http://localhost:3000/en/positions`.
   - **Expect**: a list grouped by department, each group an `Accordion`/`<details>` with the
     department name and a count badge ("Engineering (3)").
2. Click a group header.
   - **Expect**: collapses / expands.
3. Click "Add Position".
   - **Expect**: modal opens with Name, Department (required combobox), Description, Active.
4. Submit without picking a department.
   - **Expect**: inline error on the Department field.
5. Fill Name = "Smoke Position", pick the "QA Smoke Test 2" department (or any department),
   Save.
   - **Expect**: dialog closes; success toast; new row appears in the right group.
6. Click the new row.
   - **Expect**: edit dialog prefilled.
7. Open the row's actions on a position with no employees (the new "Smoke Position").
   - **Expect**: Delete enabled. Click → confirm → success.
8. Try to delete a position that has employees attached.
   - **Expect**: Delete disabled with tooltip "Cannot delete — has N employees".

---

## Smoke test 3 — Arabic locale (RTL) — REQUIRED by Constitution VI

1. Switch locale: click the language toggle in the top nav (or visit
   `http://localhost:3000/ar/departments` directly).
2. **Expect**:
   - `<html dir="rtl">` is set (DevTools → Elements).
   - Page title is in Arabic ("الأقسام" or equivalent — final copy locked during
     `/speckit-tasks`).
   - Column headers, filter labels, button labels, status badges are all Arabic.
   - Table mirrors: row actions menu opens to the **start** edge (visually left in RTL).
   - Sidebar group label "Organization" renders in Arabic.
3. Add a department in Arabic. The success toast must come back in Arabic — confirms the
   `Accept-Language` round-trip is live.
4. Visit `/ar/positions` and repeat the dialog smoke test in Arabic.

If any English string leaks into the Arabic UI, that's a Principle VI violation — block the PR.

---

## Smoke test 4 — Error / race-condition paths

1. **409 on duplicate department name**: try to create a second department with the same name
   as an existing one (case-insensitive).
   - **Expect**: dialog stays open; field-level error on the Name field; no toast.
2. **409 on parent cycle**: edit a department, set its parent to one of its descendants.
   - **Expect**: dialog stays open; field-level error on the Parent field.
3. **409 on delete race**: open two browser tabs on `/departments`. Tab A: create an employee in
   "QA Smoke Test 2" via `/employees/new`. Tab B (still showing the dept with `employees_count=0`):
   try to delete "QA Smoke Test 2".
   - **Expect**: confirm dialog → API returns 409 → confirm closes; error toast with the server
     message; table refetches and the row's Delete becomes disabled.
4. **403 no permission**: log in as a user without `DEPARTMENTS_VIEW`.
   - **Expect**: page renders the "no permission" empty state (consistent with M021/M022
     handling). Direct API hits return 403.

---

## Smoke test 5 — Mobile responsive (375px)

Open Chrome DevTools, set device to "iPhone SE (375px)".

1. `/en/departments`:
   - Table scrolls horizontally; sticky first column (Name).
   - Filter bar wraps cleanly.
   - Add Department button visible without horizontal scroll.
2. Open the dialog. **Expect** full-width modal with sticky footer (Cancel / Save).
3. `/en/positions`:
   - Accordion groups stack vertically.
   - Row action menu remains tappable (≥44px touch targets).

---

## Smoke test 6 — Keyboard / a11y

1. Tab through the `/departments` page.
   - **Expect**: focus order: search → parent filter → status filter → Add button → first row → first row's actions menu.
   - **Expect**: visible `focus-visible:` ring on every interactive element.
2. Open the dialog with Enter on the Add button.
   - **Expect**: focus lands inside the dialog (initial focus on the Name input).
   - **Expect**: Esc closes the dialog without saving.
3. Tab to the Parent combobox and press Space/Enter.
   - **Expect**: combobox opens; arrow keys navigate options; Enter selects.
4. Screen reader spot check (VoiceOver / NVDA): the loading skeleton has `role="status"`; the
   disabled Delete announces its blocker tooltip text.

---

## What "done" looks like

- All 6 smoke tests pass on the running dev environment.
- `pnpm --filter web typecheck` passes.
- `pnpm --filter web lint` passes (and the styling guard catches no `ml-/mr-/pl-/pr-`).
- `apps/web/messages/en.json` and `apps/web/messages/ar.json` have identical key sets under
  `departments` and `positions` namespaces (CI parity check passes).
- `git diff origin/main -- CLAUDE.md` is empty (Principle I — `CLAUDE.md` untouched).
- `docs/STATUS.md` updated to mark M035 complete (only after all of the above).

If any of these are red, do not merge.
