# Implementation Plan: M030 — Portal Requests & Balance

**Branch**: `030-portal-requests-balance` | **Date**: 2026-05-12 | **Spec**: `specs/030-portal-requests-balance/spec.md`

---

## Summary

Employee portal request management and leave balance pages. Employees can view, filter, and cancel their requests; submit new vacation or attendance requests through a 4-step wizard with live regulation checks and balance preview; and view their leave balances per type. All data is served by M07 employee API endpoints.

**Status at plan time:** Most of the feature is already built. The remaining work is: `RequestDetail` component, `requests/[id]` page, 3 i18n bug fixes, and adding ~8 missing translation keys.

---

## Technical Context

**Language/Version**: TypeScript 5 strict, Next.js 15 App Router  
**Primary Dependencies**: TanStack Query v5, React Hook Form + Zod, next-intl, shadcn/ui  
**Storage**: N/A — frontend only  
**Testing**: N/A (frontend module)  
**Target Platform**: Employee portal (mobile-first)  
**Project Type**: Web application (portal subset)  
**Performance Goals**: Balance/type data pre-fetched on wizard load; no spinners during step transitions  
**Constraints**: All strings via `next-intl`; logical CSS only; RTL support  
**Scale/Scope**: Single employee — per-user request list (typically < 100 items)

---

## Constitution Check

| Principle | Status |
|-----------|--------|
| I — No new abstractions | ✅ Reuses existing hooks, API client, shadcn primitives |
| II — No feature flags | ✅ None |
| III — No multi-tenancy | ✅ None |
| IV — No localStorage auth | ✅ httpOnly cookies only |
| VI — Bilingual (AR + EN) | ⚠️ 3 bugs to fix: `noLimit`, `pending`, hardcoded `" days"` in `portalWizard` |

---

## Project Structure

```
specs/030-portal-requests-balance/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
└── contracts/
    └── api-contract.md  # Phase 1 output
```

Source code:
```
apps/web/
├── app/[locale]/portal/(portal)/requests/
│   ├── page.tsx                    ✅ exists
│   ├── new/page.tsx                ✅ exists
│   └── [id]/page.tsx               ← TO BUILD
├── app/[locale]/portal/(portal)/balance/
│   └── page.tsx                    ✅ exists
├── components/portal/requests/
│   ├── MyRequestsList.tsx          ✅ exists
│   ├── RequestWizard.tsx           ✅ exists
│   ├── RegulationCard.tsx          ✅ exists (3 i18n bugs to fix)
│   ├── BalancePage.tsx             ✅ exists
│   └── RequestDetail.tsx           ← TO BUILD
├── lib/api/portal/leaves.ts        ✅ exists (add RequestDetailItem type)
├── lib/hooks/portal/usePortalLeaves.ts  ✅ exists
└── messages/
    ├── en.json                     ← fix 3 bugs + add detail keys
    └── ar.json                     ← fix 3 bugs + add detail keys
```

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `apiFetch` | `lib/api/client.ts` | Base HTTP + auth | `leaves.ts` |
| `usePortalMyRequest` | `lib/hooks/portal/usePortalLeaves.ts` | Fetches single request | `RequestDetail` |
| `usePortalCancelRequest` | `lib/hooks/portal/usePortalLeaves.ts` | Cancel mutation + optimistic | `RequestDetail` |
| `RequestListItem` | `lib/api/portal/leaves.ts` | Base request shape | `RequestDetail` extends it |
| `Badge` | `components/ui/badge.tsx` | Status badges | `RequestDetail` |
| `Button` | `components/ui/button.tsx` | Actions | `RequestDetail` |
| `ConfirmDialog` (or Dialog) | `components/ui/dialog.tsx` | Cancel confirm | `RequestDetail` |
| `formatDate`, `formatDateTime` | `lib/date.ts` | Date formatting | `RequestDetail` |
| `STATUS_VARIANT` | `MyRequestsList.tsx` | Badge variant map | Extract to shared or duplicate |
| `useUIStore.pushToast` | `stores/ui.ts` | Toast notifications | `RequestDetail` |

---

## File Inventory

### Files to Create
- `apps/web/app/[locale]/portal/(portal)/requests/[id]/page.tsx` — Request detail page (RSC wrapper)
- `apps/web/components/portal/requests/RequestDetail.tsx` — Full request detail component

### Files to Modify
- `apps/web/lib/api/portal/leaves.ts` — Add `RequestDetailItem` type
- `apps/web/components/portal/requests/RegulationCard.tsx` — Fix 3 i18n bugs
- `apps/web/messages/en.json` — Add `portalWizard.noLimit`, `portalWizard.pending`, `portalWizard.daysUnit`, `portalRequests.detail.*`
- `apps/web/messages/ar.json` — Same keys in Arabic

### Files to Delete
_(none)_
