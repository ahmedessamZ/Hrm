# Quickstart: M018 — Next.js Web App

**Date**: 2026-04-29 | **Plan**: [plan.md](./plan.md)

---

## Prerequisites

1. **PostgreSQL running** on port 5432 (M01 backend must be operational for auth refresh testing)
2. **`apps/api` running** (`pnpm --filter @hrm/api dev`) on port 3001
3. **Node.js 20 LTS** + **pnpm 9+**

---

## First-Time Setup

```bash
# 1. Install all new dependencies (from apps/web/)
pnpm --filter @hrm/web add next-intl @tanstack/react-query @tanstack/react-table \
  react-hook-form zod @hookform/resolvers recharts lucide-react clsx tailwind-merge

pnpm --filter @hrm/web add -D @tanstack/react-query-devtools

# Install Tailwind v4 + PostCSS
pnpm --filter @hrm/web add tailwindcss @tailwindcss/postcss postcss

# 2. Initialize shadcn/ui (run from apps/web/)
cd apps/web
npx shadcn@latest init --defaults

# 3. Add shadcn/ui primitives
npx shadcn@latest add button input select table badge card dialog alert-dialog \
  dropdown-menu sheet separator skeleton tabs tooltip avatar label textarea \
  checkbox radio-group switch popover calendar command scroll-area

cd ../..
```

---

## Environment Setup

Create `apps/web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_APP_NAME=HRM Platform
```

---

## Development

```bash
# Start the web dev server (port 3000)
pnpm --filter @hrm/web dev

# Or start everything together
pnpm dev
```

---

## Verification Checklist

After implementation, verify each item:

```bash
# 1. TypeScript — must be zero errors
pnpm --filter @hrm/web exec tsc --noEmit

# 2. No physical CSS classes (must return empty)
grep -r '\bml-\|mr-\|pl-\|pr-' apps/web/components/ apps/web/app/

# 3. No hardcoded English strings in components (spot check)
grep -r '"[A-Z]' apps/web/components/shared/
# Should show no strings — all text comes from useTranslations()

# 4. message key parity (en vs ar must have same keys)
node -e "
const en = require('./apps/web/messages/en.json');
const ar = require('./apps/web/messages/ar.json');
const enKeys = JSON.stringify(Object.keys(en).sort());
const arKeys = JSON.stringify(Object.keys(ar).sort());
console.log(enKeys === arKeys ? 'OK: key sets match' : 'FAIL: key sets differ');
"
```

---

## Manual Browser Tests

| Test | Steps | Expected |
|------|-------|----------|
| EN locale | Visit `http://localhost:3000` | Redirects to `/en` → then to `/en/login` (no cookie) |
| AR locale | Visit `http://localhost:3000/ar` | Redirects to `/ar/login`; `<html dir="rtl">` |
| Portal auth | Visit `/en/portal` (no cookie) | Redirects to `/en/portal/login` |
| Dashboard auth | Visit `/en` (no cookie) | Redirects to `/en/login` |
| Accept-Language | Open network tab, observe any API call | Request has `Accept-Language: en` or `ar` |

---

## Project Structure at a Glance

```
apps/web/
├── app/
│   ├── globals.css          ← Tailwind v4 + shadcn theme
│   ├── layout.tsx           ← Passthrough root layout
│   └── [locale]/
│       ├── layout.tsx       ← Fonts + IntlProvider + QueryProvider
│       └── page.tsx         ← Placeholder
├── components/
│   ├── providers/
│   │   └── query-provider.tsx
│   ├── shared/              ← DataTable, Pagination, SearchInput, etc.
│   └── ui/                  ← shadcn/ui auto-generated
├── i18n/
│   ├── routing.ts
│   └── request.ts
├── lib/
│   ├── api/client.ts        ← apiFetch + ApiError
│   └── utils/               ← cn, date, format
├── messages/
│   ├── en.json
│   └── ar.json
└── middleware.ts             ← Auth + locale routing
```
