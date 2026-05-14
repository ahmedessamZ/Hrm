# M25 — Quickstart Smoke Test

Manual verification checklist after `pnpm dev` (or `pnpm --filter web dev` + `pnpm --filter api dev`). Both `en` and `ar` locales must pass before requesting review.

Pre-requisites: M12 backend running with seeded medical records (a few `done`, a few `pending`, a few `not_applicable`, mixed relations).

---

## 1. English (`/en/`)

### Page header + stats
- [ ] Navigate to `/en/medical-insurance`. Page title reads "Medical Insurance"; subtitle reads "{N} records · {M} employees covered".
- [ ] Header actions: `Export CSV` (secondary, with download icon) + `Add Record` (primary, with plus icon).
- [ ] 5 stat tiles render in a single row on `lg+` viewports: Total Records · Done (with `% of total` sub-line) · Pending · Not Applicable · Total Annual Cost (currency-formatted).
- [ ] Tile values match `useMedicalRecordStats()` cache; refresh page → values stable.

### Filter chips
- [ ] Chip-row shows 4 chips with counts: All / Done / Pending / Not Applicable.
- [ ] Click "Done" — table filters; URL becomes `?status=done`; chip pressed state visible.
- [ ] Click "All" — filter clears; URL `status` param removed.

### Toolbar
- [ ] Search input: type partial employee name → 300 ms debounce → table filters.
- [ ] Sort segmented (Created / Annual / Monthly / Activation): click each — table re-sorts; URL `sort_by` updates.
- [ ] Filters button: opens dropdown with Relation select; selecting filters list.
- [ ] Export button: visible. Clicking it is a no-op in v1 — wiring is explicitly out of scope (see spec.md `### Out of scope`).

### Create flow
- [ ] Click `Add Record` → form dialog opens, title "Add Medical Record".
- [ ] Submit empty form → required-field errors render inline (translated).
- [ ] Pick employee in `EmployeeSelect`, set status=done, relation=self, annual_cost=12000, activation_date=today.
- [ ] `monthly_cost` auto-fills to 1000 (12000 / 12).
- [ ] Override `monthly_cost` to 1100 → subsequent `annual_cost` change does not overwrite.
- [ ] Submit → toast "Medical record created" → dialog closes → table refreshes with new row.

### Multiple records per employee
- [ ] For the same employee, click `Add Record` again, choose relation=spouse → submit → second row added (no duplicate-employee error).
- [ ] Repeat with relation=child, parent → 4 rows for the same employee, each with distinct relation.

### Edit flow
- [ ] Click overflow menu (`⋯`) on a row → "Edit" → form opens prefilled with that record's values; title "Edit Medical Record".
- [ ] Employee select is disabled.
- [ ] Change status to pending → submit → toast → row updates in place.

### Cross-field date validation
- [ ] In edit dialog, set `deactivation_date` < `activation_date` → submit blocked, inline error on `deactivation_date` field reads "Deactivation date must be on or after the activation date" (translated).
- [ ] Fix dates → submit succeeds.

### Delete flow
- [ ] Overflow menu → "Delete" → confirm dialog: title "Delete Medical Record", message includes employee name and relation.
- [ ] Confirm → toast "Medical record deleted" → row removed → stats tiles update.

### Pagination
- [ ] Seed > 15 records, reload. Page footer shows "Showing 1–15 of N" caption + page navigation. Click next page → table scrolls top, URL `page=2`.

---

## 2. Mobile (375 px viewport in DevTools)

- [ ] Stat tiles stack 1- or 2-up (per `grid-cols-2` breakpoint).
- [ ] Chip-row scrolls horizontally without wrapping; selected chip remains visible after layout flip.
- [ ] Toolbar collapses: search full-width on top, sort + filter + export wrap underneath.
- [ ] Desktop table is hidden; card grid (`MedicalRecordMobileCard`) renders one card per record showing employee avatar + name, status badge, relation, costs, activation date, overflow menu.
- [ ] Tap a card → opens edit dialog (full-screen sheet at this viewport).
- [ ] Form labels stack vertically; all inputs reach ≥ 44 px tap target.

---

## 3. Arabic (`/ar/`)

- [ ] Navigate to `/ar/medical-insurance`. Page title in Arabic ("التأمين الطبي" or whatever the translation lands as).
- [ ] `<html dir="rtl">` confirmed via DevTools.
- [ ] Page header end-aligned; primary action button on the start side; subtitle reads RTL with Arabic numerals.
- [ ] Stat tiles flow right-to-left; tile icons positioned at the start (right) of each card.
- [ ] Status badge labels translate ("منتهي", "قيد الانتظار", "غير مطبق" — verify exact wording at translation time).
- [ ] Relation labels translate.
- [ ] Currency renders correctly (Eastern Arabic numerals if locale is `ar-EG`; symbol position per `Intl.NumberFormat`).
- [ ] Submit form with invalid input → error messages render in Arabic.
- [ ] Cross-field date error renders in Arabic.
- [ ] Delete confirm dialog renders Arabic, with Arabic employee names interpolating cleanly into the message template.

---

## 4. RTL UI checklist

- [ ] No `ml-*` / `mr-*` / `pl-*` / `pr-*` / `text-left` / `text-right` / `left-*` / `right-*` in M25 components — grep before merge.
- [ ] Chevron icons in segmented sort + overflow menu mirror via `rtl:rotate-180`.
- [ ] Toolbar order: search at start, tools group at end (flips correctly).
- [ ] Mobile card overflow menu opens to the start side in RTL.

---

## 5. i18n key parity

```bash
pnpm --filter web test:i18n-parity   # or the project's parity script
```

`messages/en.json` and `messages/ar.json` must have identical key sets under `medicalInsurance.*`. CI fails on diff.

---

## 6. Tests

```bash
pnpm --filter web test
```

Expected suites:

- `apps/web/lib/helpers/__tests__/computeMedicalRecordStats.test.ts` — 0 records, mixed statuses, all-done, all-pending, totalAnnualCost rounding.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordForm.test.tsx` — required-field validation, edit-mode prefill, cross-field date rule, monthly auto-calc + override.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordTable.test.tsx` — column rendering, status-badge color mapping, mobile card swap at < 768 px.
- `apps/web/components/dashboard/medical-insurance/__tests__/MedicalRecordFilterChips.test.tsx` — chip selection writes URL, "All" clears filter.

---

## 7. Pre-merge checklist

- [ ] CLAUDE.md unchanged (`git diff origin/main -- CLAUDE.md` empty) — Constitution Principle I.
- [ ] All translations present in both locales — Constitution Principle VI.
- [ ] No physical CSS properties — Constitution Principle VI.
- [ ] M24's `EmployeeSelect` import path updated to `@/components/shared/EmployeeSelect` (Cross-Module Edits §1).
- [ ] `nav-links.ts` includes `medical-insurance` entry (Cross-Module Edits §2) — both locales render the link.
- [ ] PR description lists the two cross-module edits explicitly per Constitution Principle III.
