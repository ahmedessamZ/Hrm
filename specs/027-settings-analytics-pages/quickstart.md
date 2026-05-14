# Quickstart — Verifying M027 locally

A developer-side smoke test. Assumes M14, M15, and M19 are running and seeded.

## Prerequisites

```bash
# Postgres container
docker start hrm_postgres

# Both apps
pnpm dev
```

API on `http://localhost:3001`, web on `http://localhost:3000`.

## Seed assumptions

- One admin user with `SETTINGS_VIEW` and `SETTINGS_UPDATE` permissions (e.g. the seed `SUPER_ADMIN`).
- The Postgres `settings` table is empty OR has the M14 seed defaults.

## Walk-throughs

### 1. Analytics dashboard (`/`) — EN

1. Visit `http://localhost:3000/en/login` → log in as admin.
2. Land on `/en/`. Expect:
   - HeroBand greeting the admin by name.
   - StatGrid with four cards: headcount, active today, pending requests, open positions. Values format with Latin digits.
   - UpcomingBirthdaysCard listing employees with birthdays in the next 7 days (or empty state).
3. Open DevTools → Network. Watch the page for ~5 minutes. The `/admin/analytics/overview` request fires once on mount, then again ~5 minutes later (auto-refresh).
4. Open a second tab. Hide the analytics tab. After 5 minutes, the auto-refresh in the hidden tab does NOT fire (TanStack Query default).

### 2. Analytics dashboard (`/`) — AR

1. Click the locale switcher → `/ar/`.
2. Expect `<html dir="rtl" lang="ar">`.
3. StatGrid numbers render as Arabic-Indic numerals (`٠–٩`) via the existing `formatNumber` helper.
4. Upcoming birthday date labels render Arabic month names.

### 3. Settings page — happy path

1. Click "Settings" in the sidebar (under the System group).
2. SettingsForm loads with current values populated.
3. Change `company_name` → "Acme Corp Renamed".
4. Click a different `primary_color` preset swatch (e.g. emerald) → the preview swatch updates immediately.
5. Type a custom hex `#FF6600` into the input → the preview reflects it.
6. Pick a new timezone from the searchable Command list (e.g. `Europe/London`).
7. Toggle `first_day_of_week` to `monday`.
8. Toggle `date_format` to `YYYY-MM-DD`.
9. Click **Save**.
10. Expect:
    - Success toast ("Settings saved").
    - The sidebar's brand mark + the page's primary color update **immediately** (CSS variable `--primary` flips; no page refresh).
    - DevTools → Application → DOM: `<html style="--primary: #FF6600">`.
    - DevTools → Network: a single `GET /settings/public` refetch fires (mutation invalidated `['public-settings']`).

### 4. Logo upload — happy path

1. In **Branding** section, click "Upload Logo" under "Light Logo".
2. Pick a PNG ≤ 2 MB → preview appears inside the light-bg container; mutation fires; success toast.
3. Refresh the page → uploaded logo persists.

### 5. Logo upload — rejected

1. Pick a 5 MB PNG.
2. Expect inline error "File is too large. Maximum size is 2MB." (translated per locale).
3. DevTools → Network: **no** POST request was made.
4. Pick a `.gif` file.
5. Expect inline error "Invalid file type. Use JPG, PNG, or SVG."
6. Again, no upload request fires.

### 6. Logo delete

1. Click the delete icon next to the light logo.
2. Confirm in dialog.
3. Logo disappears from the preview AND the sidebar (via branding propagation).
4. The light logo block falls back to the empty-state upload zone.

### 7. Dirty-state warning

1. Edit `company_name` but do NOT save.
2. Try to close the tab / refresh → browser warns about unsaved changes.
3. Click an in-app `<Link>` (e.g. Employees) → navigation proceeds without warning (known limitation — covered in Open Risks).
4. Click the locale switcher (EN ↔ AR) → navigation proceeds without warning (same App Router limitation; documented in plan.md "Open Risks").

### 7a. Permission gating — restricted admin (NEW)

1. Log in as an admin role that does NOT have `SETTINGS_VIEW`.
2. The Settings entry is hidden from the sidebar.
3. Direct navigation to `/en/settings` shows the access-denied panel.
4. **The sidebar still shows the active logo + primary color** — proves that branding propagation reads from `GET /settings/public` (no permission needed), not `GET /admin/settings`.

### 8. Permission gates (write)

1. As an admin **without** `SETTINGS_UPDATE`: save / upload / delete controls are disabled and show a tooltip explaining the missing permission.

### 9. i18n parity

```bash
pnpm --filter web check-i18n  # or whatever the existing parity script is
```

Expect zero missing keys between `messages/en.json` and `messages/ar.json`.

### 10. Unit test

```bash
pnpm --filter web vitest run lib/validators/logo-file
```

All cases pass: too-large file, wrong MIME, exactly-at-limit file, valid PNG/JPEG/SVG.

---

## Definition of done

- All 10 walk-throughs above pass.
- `/speckit-analyze` returns zero CRITICAL findings.
- `pnpm --filter web typecheck` passes.
- `pnpm --filter web lint` passes (specifically: zero physical CSS properties matching `ml-|mr-|pl-|pr-`).
