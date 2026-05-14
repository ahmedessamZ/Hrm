# Quickstart — M26 Holiday & Notification Pages

**Phase:** 1 (Design & Contracts) — output of `/speckit-plan 026`.

A manual smoke-test checklist plus i18n parity / RTL / test-suite verification. Run after `/speckit-implement 026` lands its commits and **before** opening the PR.

---

## 0. Prerequisites

```bash
# Backend — ensure M08 + M13 are seeded with sample data
pnpm --filter api db:migrate
pnpm --filter api db:seed
pnpm --filter api dev    # http://localhost:3001/api/v1

# Frontend — separate terminal
pnpm --filter web dev    # http://localhost:3000
```

Sign in with the seed admin account (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `apps/api/.env`). The seed admin has the `super_admin` role with all permissions.

---

## 1. Holidays page — happy path (English)

Navigate to `http://localhost:3000/en/holidays`.

- [ ] Sidebar entry **Holidays** appears under "Operations", between "Documents" and "Notifications", with the `CalendarDays` icon.
- [ ] Page header reads **"Holidays"** with an "Add Holiday" button (right-aligned, `Plus` icon).
- [ ] Toolbar has: search input, year select (current year selected by default), type select, recurring select, department select, "Show inactive" toggle, "Add Holiday" button.
- [ ] Table columns: Name (with leading color dot), Date, Type, Recurring, Departments, Description, Actions.
- [ ] Holidays render in **ascending date order** within the selected year (per spec Q5).
- [ ] Multi-day holidays show a date range (e.g., `2026-04-12 – 2026-04-14`).
- [ ] Recurring badge shows "Recurring" (blue) or "One-time" (gray).
- [ ] Type badge shows the localized type with a deterministic per-type color (public=slate, religious=indigo, national=green, company=amber).
- [ ] Departments column shows up to 2 chips followed by a `+N` pill (tooltip lists the rest), or a "Company-wide" badge when `departments` is null.
- [ ] Pagination controls (if > 100 holidays in the year) advance and the URL updates with `?page=N`.

### Add Holiday flow

- [ ] Click **Add Holiday**. Dialog opens with all 10 fields per spec Q2.
- [ ] Try to save with no name → required-field error on `Name`.
- [ ] Set name "Test Holiday", date `2026-12-25`. Leave end_date empty. Save → success toast `"Holiday created"` (English) and the row appears in the table.
- [ ] Click the row's overflow menu → Edit. Dialog prefills all fields including the chosen color and is_active toggle.
- [ ] Toggle `is_recurring` ON, set `end_date = 2027-01-02`, save → form rejects with the cross-year error (R3): `"Recurring holidays cannot span across years..."`. Helper text appears under `is_recurring`.
- [ ] Set `end_date` back to `2026-12-25` (same year). Submit succeeds.
- [ ] Multi-select Departments: pick 3 departments → save → row shows 2 chips + `+1` pill.
- [ ] Reopen edit dialog → all 3 chips prefilled in the multi-select.
- [ ] Empty the multi-select → save → row shows the "Company-wide" badge (departments=null).
- [ ] Click overflow → Delete. Confirm dialog appears with the holiday name interpolated. Confirm → success toast.

### Filters

- [ ] Type a holiday name in search → list debounces and refines.
- [ ] Year filter set to a different year → list reloads.
- [ ] Type filter set to "Religious" → list filters **client-side** (R4) over the cached page; URL does NOT include `?type=`.
- [ ] Recurring filter set to "Recurring" → list filters via `?is_recurring=true`.
- [ ] Department filter set to a single department → list filters via `?department_id=<uuid>`. Matches both holidays whose `departments[]` contains this UUID AND company-wide holidays (departments=null).
- [ ] "Show inactive" toggle → URL gains `?include_inactive=true`. Inactive rows render with `opacity-60` and an "Inactive" badge after the name.

### Permissions (optional — needs a non-super-admin role)

- [ ] As a user without `HOLIDAYS_CREATE`: "Add Holiday" button is hidden.
- [ ] As a user without `HOLIDAYS_UPDATE`: row's Edit action is hidden.
- [ ] As a user without `HOLIDAYS_DELETE`: row's Delete action is hidden.
- [ ] As a user without `HOLIDAYS_VIEW`: sidebar entry is hidden, direct URL hits redirect to / or shows a 403 fallback.

---

## 2. Notifications page — happy path (English)

Navigate to `http://localhost:3000/en/notifications`.

- [ ] Sidebar entry **Notifications** appears after **Holidays**, with the `Bell` icon.
- [ ] Page header reads **"Notifications"** with a "New Broadcast" button (right-aligned).
- [ ] Above the list: a collapsed **Send Notification** card. Click "New Broadcast" → expands.
- [ ] Below: card-based broadcast history sorted newest-first.

### Broadcast form

- [ ] Title input — required, max 255 chars.
- [ ] Body textarea — required, max 2000 chars (frontend cap), with live character-count display.
- [ ] Type select — 4 options: Announcement / Reminder / Alert / System (R1 — M13 enum, NOT spec.md's stale enum).
- [ ] Send To radio — 3 options: All Employees / Specific Departments / Individual Employees (R2 — `position` not exposed).
- [ ] Selecting "Specific Departments" reveals a multi-select chip combobox.
  - Pick 2–3 departments → recipient preview text updates: `"Will reach ~K employees across N departments"` where K is the deduped sum.
- [ ] Selecting "Individual Employees" reveals a multi-select employee picker.
  - Pick 5 employees → preview text: `"Will reach 5 employees"`.
- [ ] Try to send with target type "Specific Departments" but zero selections → form blocks with `"Select at least one department"`.
- [ ] Send a successful "All Employees" broadcast → success toast: `"Notification sent to {count} recipients"`. Form resets and collapses. New card appears at the top of the list.

### Notification cards

- [ ] Each card shows: title, body preview (truncated), target type badge (All=blue / Department=green / Individual=purple), recipients count, sender name, sent date.
- [ ] Click a card → chevron rotates 180°, accordion expands showing full body, target detail (department or employee names, capped at 10 with `+N more`), and stats row (`recipients_count`, `read_count`, `unread_count` when present).
- [ ] Click a different card → previous card collapses; new one expands. Single-card-open invariant verified.
- [ ] Click the same card again → collapses.
- [ ] Filter by Type → list reloads.
- [ ] Filter by Target → list reloads.
- [ ] Search → debounces and refines.

### Permissions

- [ ] As a user without `NOTIFICATIONS_VIEW`: sidebar entry is hidden, direct URL hits show 403 fallback.
- [ ] As a user without `NOTIFICATIONS_SEND`: "New Broadcast" button is hidden; the form card is not rendered.

---

## 3. Arabic + RTL — `/ar/holidays` and `/ar/notifications`

Navigate to `http://localhost:3000/ar/holidays`.

- [ ] `<html dir="rtl" lang="ar">` is set on the document root.
- [ ] Sidebar is on the **right** edge of the viewport. Page content flows right-to-left.
- [ ] All visible strings are in Arabic — no English fallbacks. Verify against `messages/ar.json`:
  - Toolbar buttons, page title, table column headers, badge labels, form field labels, helper text, error messages, toast messages.
- [ ] Recurring badge: `متكرر` / `مرة واحدة`.
- [ ] Departments column: `على مستوى الشركة` for company-wide.
- [ ] Add Holiday → all form labels in Arabic. Submit a holiday with Arabic name → renders correctly in the table.
- [ ] Notifications: target_type badge labels, "Send To" radio options, recipient-preview text — all in Arabic with correct number formatting.
- [ ] Backend errors flow back in Arabic — induce a 422 (e.g., missing required `name`) → error message is Arabic.

Repeat for `/ar/notifications`.

---

## 4. 375 px mobile responsiveness

Open Chrome DevTools → toggle device toolbar → set viewport to **iPhone SE (375 × 667)**.

### `/en/holidays`

- [ ] Toolbar wraps to multiple rows. Search input takes full width on a row of its own; filters wrap below.
- [ ] Table is **hidden** at < 768 px. Mobile card list is **shown** at < 768 px.
- [ ] Each holiday card shows: name + color dot, date row, type badge, recurring badge, departments chip wrap, overflow menu.
- [ ] Add Holiday dialog adapts to viewport — fields stack vertically; date and end_date pickers don't overlap.

### `/en/notifications`

- [ ] Broadcast form fields stack vertically. Target picker (departments / individuals) chip combobox renders full-width.
- [ ] Notification cards stack with no horizontal overflow. Accordion expand/collapse works on tap.

Repeat at 375 px in `/ar/holidays` and `/ar/notifications` — RTL flow preserved, no layout-shift artifacts.

---

## 5. RTL grep checklist

The following search MUST return zero matches in M26-owned files:

```bash
# From repo root
git diff origin/development -- apps/web/components/dashboard/holidays apps/web/components/dashboard/notifications apps/web/components/shared/DepartmentMultiSelect.tsx apps/web/app/[locale]/'(dashboard)'/holidays apps/web/app/[locale]/'(dashboard)'/notifications | grep -E '\b(ml-|mr-|pl-|pr-|left-|right-|text-left|text-right|border-l|border-r|rounded-l|rounded-r)\b'
```

Each match indicates a physical CSS property that breaks RTL. Replace with the logical equivalent (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s`, `border-e`, `rounded-s`, `rounded-e`).

---

## 6. i18n parity verification

```bash
pnpm --filter web i18n:parity   # if the script exists; otherwise see below
```

Manual fallback:

```bash
# From apps/web/
node -e '
  const en = require("./messages/en.json");
  const ar = require("./messages/ar.json");
  function flatten(o, p="") {
    return Object.entries(o).flatMap(([k, v]) =>
      typeof v === "object" && v !== null && !Array.isArray(v)
        ? flatten(v, p + k + ".")
        : [p + k]
    );
  }
  const enKeys = new Set(flatten(en));
  const arKeys = new Set(flatten(ar));
  const onlyEn = [...enKeys].filter(k => !arKeys.has(k));
  const onlyAr = [...arKeys].filter(k => !enKeys.has(k));
  if (onlyEn.length || onlyAr.length) {
    console.error("PARITY MISMATCH");
    if (onlyEn.length) console.error("Only in en:", onlyEn);
    if (onlyAr.length) console.error("Only in ar:", onlyAr);
    process.exit(1);
  } else {
    console.log("✅ i18n parity OK");
  }
'
```

Expected output: `✅ i18n parity OK`. The new `holidays.*` and `notifications.*` namespaces must have identical key sets in both files.

---

## 7. Test suite

```bash
pnpm --filter web test -- holidays notifications computeBroadcastRecipientPreview
```

Expected:

- [ ] `lib/helpers/__tests__/computeBroadcastRecipientPreview.test.ts` — all/department/individual/empty cases pass.
- [ ] `components/dashboard/holidays/__tests__/HolidayForm.test.tsx` — required fields, edit prefill, end_date < date, recurring-cross-year (R3), color hex, multi-dept serialization, 422 → setError.
- [ ] `components/dashboard/holidays/__tests__/HolidayTable.test.tsx` — column rendering, type-badge mapping, recurring-badge mapping, dept chip cap, "Show inactive" wires `?include_inactive=true`, mobile swap, client-side type filter (R4).
- [ ] `components/dashboard/notifications/__tests__/BroadcastForm.test.tsx` — discriminated-union target validation, conditional pickers, character count, 422 → setError.
- [ ] `components/dashboard/notifications/__tests__/NotificationCard.test.tsx` — accordion open/close, single-open invariant, target detail rendering, stat row visibility.

All tests pass. No skipped suites.

---

## 8. Build + type check

```bash
pnpm --filter @hrm/types build       # if any types changed (M26 doesn't change them, but safe)
pnpm --filter @hrm/dto build         # ditto
pnpm --filter web type-check
pnpm --filter web build
```

All green. Build output in `apps/web/.next/` is generated without warnings.

---

## 9. Pre-PR checklist (Constitution Principle I + III)

```bash
git diff origin/development -- CLAUDE.md
# Expected: empty output (Principle I — CLAUDE.md unchanged)

git diff origin/development -- apps/web/lib/permissions.ts
# Expected: only the additive HOLIDAYS_* + NOTIFICATIONS_* keys (Cross-Module Edit #1)

git diff origin/development -- apps/web/components/dashboard/layout/nav-links.ts
# Expected: only the two added entries (Cross-Module Edit #2)

git diff origin/development -- 'apps/web/components/shared/*'
# Expected: one new file (DepartmentMultiSelect.tsx) (Cross-Module Edit #3); existing
# shared components untouched
```

The PR description must call out:
1. Three explicit Cross-Module Edits (Principle III exceptions).
2. R1 spec/code drift (notification `type` enum) — corrective edit.
3. R2 deferral (`target_type=position` not exposed in M26 UI).
4. CLAUDE.md unchanged (Principle I).

---

**Quickstart complete.** When this checklist is fully ticked, the M26 PR is ready for review.
