# Quickstart — M28 Portal Shell

How to bring the Employee Portal shell up on a laptop and walk every acceptance criterion in `spec.md`.

---

## 0. Prerequisites

- M02 (auth) and M04 (employee profile) backend endpoints reachable. If you only need to render the shell, you can seed a row in the `employees` table and a valid `hrm_access_token` cookie.
- Local PostgreSQL running and migrated (`pnpm --filter api prisma:migrate:deploy`).
- `apps/api/.env` includes `JWT_SECRET`, `DATABASE_URL`, `ENCRYPTION_KEY`, etc. (see root `CLAUDE.md`).

---

## 1. Start the stack

```bash
# Terminal 1 — API
pnpm --filter api dev

# Terminal 2 — web
pnpm --filter web dev
```

API on `http://localhost:3001/api/v1`, web on `http://localhost:3000`.

---

## 2. Seed an employee

If your local DB has no employees, run:

```bash
pnpm --filter api prisma:seed
```

(or manually create one via the dashboard at `/en/employees/new` once M19 is up).

The seed should produce at least one employee with a known email + password.

---

## 3. Verify acceptance criteria (in order)

### Auth flow — login

1. Open `http://localhost:3000/en/portal/login` (English) and `http://localhost:3000/ar/portal/login` (Arabic).
   - **AC:** Login page renders with email and password fields.
   - **AC:** Locale switcher in the top corner toggles AR/EN — URL flips between `/en/...` and `/ar/...`, `dir` flips between `ltr` and `rtl`.
   - **AC:** All visible text comes from `messages/{en,ar}.json`.
2. Submit with invalid credentials.
   - **AC:** Backend's translated error message renders (test in both locales).
3. Submit with a suspended account.
   - **AC:** Account-suspended specific message renders.
4. Submit with valid credentials.
   - **AC:** `hrm_access_token` cookie is set (DevTools → Application → Cookies); browser redirects to `/<locale>/portal`.

### Auth flow — forgot password

1. Navigate to `/en/portal/forgot-password`.
   - **AC:** Email field + "Send Reset Link" button render.
2. Submit a valid email.
   - **AC:** Confirmation message appears: "Check your email for reset instructions."
3. Submit 6+ times rapidly (or hit the throttle directly via API).
   - **AC:** Backend's translated "Too many attempts" message renders.
4. Confirm `/en/portal/forgot-password` is reachable while logged-out (this is the middleware change in M28).

### Auth flow — reset password

1. Trigger an email (check `mail.log` or your SMTP capture).
2. Open the reset link `/en/portal/reset-password?token=...`.
   - **AC:** Page renders the new-password + confirmation fields.
3. Submit mismatched passwords.
   - **AC:** "Passwords do not match" inline error.
4. Submit a password shorter than 8 chars.
   - **AC:** "Password must be at least 8 characters" inline error.
5. Submit valid matching passwords.
   - **AC:** Redirect to `/en/portal/login` with success toast.
6. Reopen the same link (now-used token).
   - **AC:** Inline "Invalid or expired" error with "Request New Link" button.

### Shell — mobile (`<lg`)

Open DevTools, set viewport to 390×844 (iPhone 14), reload `/en/portal`.

- **AC:** RSC layout fetches `/employee/profile` server-side — no client loading flash.
- **AC:** `PortalTopNav` renders brand on the start side; `LocaleSwitcher` + bell + avatar on the end side.
- **AC:** Avatar shows initials (or photo if `avatarUrl` is set) — verify with an employee whose profile has no avatar.
- **AC:** Bell badge hidden when unread count is 0.
- **AC:** Bell tap navigates to `/en/portal/notifications` (404 until M29 lands — fine for this module).
- **AC:** Avatar tap navigates to `/en/portal/profile`.
- **AC:** Bottom nav fixed at bottom, 5 tabs visible (Home / Attendance / Requests / Documents / Profile).
- **AC:** Active tab uses accent color + filled icon.
- **AC:** Each tap target ≥ 44 px tall (use DevTools "Highlight ad-frames" or measure with the device-mode ruler).
- **AC:** Switching to a simulated iPhone with home indicator, the bottom nav extends a few px below the labels to clear the indicator (`env(safe-area-inset-bottom)`).

### Shell — desktop (`lg+`)

Resize to 1280×800.

- **AC:** Bottom nav hidden.
- **AC:** Sidebar visible on the start side (left in LTR, right in RTL).
- **AC:** Same 5 nav links as bottom nav.
- **AC:** Employee block at the bottom of the sidebar shows name + avatar; logout button beneath it.

### Shell — RTL

Toggle to Arabic via the locale switcher in TopNav.

- **AC:** `<html dir="rtl">`, Arabic font applies.
- **AC:** Sidebar moves to the right side.
- **AC:** TopNav order flips — brand on the right, switcher/bell/avatar on the left.
- **AC:** All spacing comes from logical classes (`ms-*`, `me-*`); grep the diff to confirm no `ml-` / `mr-`:

  ```bash
  rg -n '\b(ml|mr|pl|pr|left|right)-' apps/web/components/portal apps/web/app/\[locale\]/portal
  ```

  Should return zero matches.

### Logout

1. Click avatar → land on `/portal/profile` (will show a placeholder until M31).
2. Render `<LogoutButton variant="default" />` somewhere on the profile page stub for testing.
3. Click logout → confirmation dialog.
4. Confirm → toasts, store clears, redirects to `/portal/login`.
5. Re-visit `/portal` → middleware redirects to `/portal/login`.

### i18n parity check

```bash
node -e "
  const en = require('./apps/web/messages/en.json');
  const ar = require('./apps/web/messages/ar.json');
  const keys = (obj, p = '') => Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, p + k + '.') : [p + k]);
  const ek = new Set(keys(en)), ak = new Set(keys(ar));
  const onlyEn = [...ek].filter(k => !ak.has(k));
  const onlyAr = [...ak].filter(k => !ek.has(k));
  console.log({ onlyEn, onlyAr });
"
```

**AC:** Both arrays empty.

---

## 4. Things this module does NOT verify

- The visual content of `/portal` (Home), `/portal/attendance`, `/portal/requests`, `/portal/documents`, `/portal/profile`, `/portal/notifications` — those pages are owned by M29 / M30 / M31. M28 only verifies that the shell wraps `{children}` and the routes navigate correctly.
- Backend `GET /employee/profile` returning the extended fields (`avatarUrl`, `department`, `position`). The shell is defensive — works either way.
