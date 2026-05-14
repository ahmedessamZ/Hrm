# Quickstart — M21 Attendance & Work Plan Pages

Manual smoke-test script for verifying M21 in dev. Run after `pnpm dev` (api on :3001, web on :3000) and a fresh seed.

---

## Pre-requisites

```bash
# 1. Reset + seed the database (creates seed admin + demo data)
pnpm --filter api db:reset

# 2. Confirm M03 seed includes the granular permission keys for M21
psql "$DATABASE_URL" -c "SELECT key FROM permissions WHERE key LIKE 'attendance.%' OR key LIKE 'work-plans.%' ORDER BY key;"
# Expected rows:
#  attendance.create
#  attendance.delete
#  attendance.update
#  attendance.view
#  attendance.view-reports
#  work-plans.assign
#  work-plans.create
#  work-plans.delete
#  work-plans.update
#  work-plans.view

# 3. Make sure the seed admin has all of them attached (check the role)
psql "$DATABASE_URL" -c "SELECT r.name, p.key FROM admins a JOIN admin_roles ar ON ar.admin_id = a.id JOIN roles r ON r.id = ar.role_id JOIN role_permissions rp ON rp.role_id = r.id JOIN permissions p ON p.id = rp.permission_id WHERE a.email = '$SEED_ADMIN_EMAIL';"

# 4. Start the dev servers
pnpm dev
```

---

## Smoke tests (English, dark theme)

Sign in at `http://localhost:3000/en/login` with `$SEED_ADMIN_EMAIL` / `$SEED_ADMIN_PASSWORD`.

### A. Attendance list page

1. Navigate to `/en/attendance`. **Expected:**
   - Top bar shows `Workspace · Attendance` breadcrumbs.
   - Stats bar with 6 cards loads (Total / Present / Late / Absent / On Leave / Attendance Rate). Numbers are **today's snapshot** — even if the date range filter is set to a past month.
   - Below the stats: a filter row (date range + Department dropdown + Employee combobox).
   - Below the filter: the attendance table for the current month.
   - URL shows `?date_from=YYYY-MM-01&date_to=YYYY-MM-DD` matching the current month.

2. Click **This Week** preset. **Expected:** URL params update; table refetches; stats stay constant (today-only).
3. Pick a `From` date 13 months in the past in the calendar. **Expected:** end-date calendar disables every cell beyond +366 days; a translated info toast appears: "Maximum range is 1 year."
4. Hand-edit the URL to `?date_from=2024-01-01&date_to=2026-04-30` and reload. **Expected:** URL is rewritten to clamp `date_to` to `2025-01-01`; toast appears.
5. Pick a department in the Department dropdown. **Expected:** table refetches with `?department_id=`; stats unchanged.
6. Open the Employee combobox and search "Ahmed". **Expected:** typeahead filters the static candidate list; selecting a candidate adds `?employee_id=` to the URL and narrows the table.
7. Click a column header (e.g., Date). **Expected:** sort toggles; pagination resets to page 1.

### B. Manual entry — happy path

1. Click **Manual Entry**. **Expected:** dialog opens with title "Manual Attendance Entry" (translated copy).
2. Pick an employee, today's date, check-in `09:00`, leave check-out empty, save. **Expected:** toast "Attendance created"; dialog closes; list refetches; the new row appears tagged with the gray "Manual" badge.

### C. Manual entry — 409 pivot

1. Click **Manual Entry** again, pick the SAME employee + today's date. **Expected:** on save, the dialog stays open and shows an inline `Alert`: "An attendance record already exists for this employee on this date." with an "Edit existing record" button.
2. Click **Edit existing record**. **Expected:** dialog re-mounts in edit mode; title now reads "Edit Attendance"; Employee + Date fields are disabled; check-in time field is prefilled with `09:00`; the typed-but-unsubmitted fields (e.g. notes) are preserved into the prefill.
3. Change check-out to `17:30`, save. **Expected:** toast "Attendance updated"; dialog closes; list refetches; row reflects new check-out.

### D. Edit attendance from row Actions

1. Click the Actions kebab on any row, pick **Edit**. **Expected:** dialog opens directly in edit mode with that row's data prefilled.
2. Change late minutes, save. **Expected:** toast + table refetch.

### E. Permission gating — read-only admin

1. Sign out. Sign in as a seeded "viewer" admin who has only `attendance.view` and `work-plans.view`. **(If no such seed exists, create one ad-hoc via `prisma studio` or the seed script.)**
2. Navigate to `/en/attendance`. **Expected:**
   - Stats bar **hidden** (no `attendance.view-reports`).
   - **No** "Manual Entry" button.
   - **No** Actions column on rows (no `attendance.update`).
3. Navigate to `/en/attendance/work-plans`. **Expected:**
   - **No** "Create Work Plan" button.
   - **No** Edit / Delete actions in row Actions menu.
4. Direct-navigate to `/en/attendance/work-plans/new`. **Expected:** form renders, but submit is disabled with a tooltip "You don't have permission to create work plans."

### F. Work-plan list and CRUD

1. Sign back in as the admin user. Go to `/en/attendance/work-plans`.
2. Click **Create Work Plan**. Fill in: name "Standard Shift", start `08:00`, end `17:00`, grace 15, working days Sun-Thu. Pick 3 employees. **Expected:** if any selected employee has a current plan, `WorkPlanReassignConfirm` opens listing them; on confirm, plan is created and assigned; toast: "Assigned 3 · Ended N previous assignments". Redirected to list.
3. Open the new plan's row Actions, click Edit. **Expected:** form is prefilled. Change name to "Standard Day Shift", save. **Expected:** toast + redirect.
4. Click row Actions → Delete. **Expected:** `ConfirmDialog` opens; on confirm, plan deletes (or 409s if it still has active assignments — backend enforces).

### G. Locale switch — Arabic / RTL

1. Click the locale switcher in the top nav, switch to العربية (`ar`).
2. **Expected:**
   - URL is now `/ar/attendance`.
   - `<html dir="rtl">`, the entire layout mirrors.
   - All labels and copy are in Arabic — no English fallbacks anywhere.
   - Stats cards still arrange logically (right-to-left on desktop).
   - Date picker presets ("Today", "This Week", "This Month") are translated.
   - Table column headers are translated.
   - Row colors (late = warning, absent = error, on leave = info) work identically in dark + light.
3. Repeat tests B–D briefly — copy in toasts must arrive in Arabic (`Accept-Language: ar` is sent on every request).
4. Toggle to light theme via the page-level theme toggle (if exposed) or via `<html data-theme="light">` in DevTools. **Expected:** colors flip; tokens still resolve; row tints remain accessible.

---

## Automated checks

Before merging:

```bash
# Lint + typecheck
pnpm --filter web lint
pnpm --filter web typecheck

# Unit tests
pnpm --filter web test -- attendance work-plans usePermission

# Translation parity
pnpm --filter web i18n:check   # script verifies en/ar key parity
```

---

## Definition of Done

A human can:
- Filter the attendance list to a date range, a department, and a single employee, and the table updates correctly in both `en` and `ar`.
- Create a manual entry, hit a duplicate, and pivot to edit the existing record without losing typed values.
- Edit an attendance record from the row Actions menu.
- Create a work plan, assign employees who already have other plans, see the re-assignment confirmation, and verify the previous-plan headcount drops while the new plan's increases.
- See gated UI hide for an admin who lacks the relevant permission.
- Reach all four routes in `ar` with a fully RTL layout and no English copy.
