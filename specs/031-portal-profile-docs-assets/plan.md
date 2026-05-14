# Implementation Plan: M031 — Portal Profile, Documents & Assets

**Branch**: `031-portal-profile-docs-assets` | **Date**: 2026-05-12 | **Spec**: `specs/031-portal-profile-docs-assets/spec.md`

---

## Summary

Employee portal profile, documents, assets, and Jira tasks pages. The bulk of this module (profile page, documents list, assets list, all API clients and hooks) was pre-built during M029/M030 sessions. Remaining work is: (1) client-side validation in `AvatarUpload`, (2) translated condition badges in `PortalAssetList`, (3) i18n gaps (avatar error keys, asset condition sub-keys), (4) the entire Jira page (page + 4 components + API client + hooks), and (5) adding `jira_enabled` to `PublicSettingsResource` so the nav can conditionally show the Jira link.

---

## Technical Context

**Language/Version**: TypeScript 5 strict, Next.js 15 App Router
**Primary Dependencies**: TanStack Query v5, React Hook Form + Zod, next-intl, shadcn/ui
**Storage**: N/A — frontend-only (consumes M04/M10/M11/M17 APIs)
**Testing**: N/A (frontend module)
**Target Platform**: Employee portal (desktop + mobile, RTL-first)
**Project Type**: Web application (portal subset)
**Performance Goals**: Profile loads from existing auth cache; docs/assets stale for 5 min
**Constraints**: All strings via `next-intl`; logical CSS only; RTL support; no feature flags
**Scale/Scope**: Single employee — personal data only

---

## Constitution Check

| Principle | Status |
|-----------|--------|
| I — No CLAUDE.md modification | ✅ Not touched |
| II — Spec-driven development | ✅ Spec first, then plan, then tasks |
| III — Module scope discipline | ✅ Frontend-only; backend change is additive (`jira_enabled` field only) |
| IV — Architectural conventions | ✅ All patterns match existing portal modules |
| V — Service-layer test coverage | N/A (frontend module) |
| VI — Bilingual (AR + EN) | ⚠️ 3 i18n gaps to fix: `portalProfile.avatar.invalidType/tooLarge`, `portalAssets.condition.*`, entire `portalJira.*` namespace |

---

## Project Structure

```
specs/031-portal-profile-docs-assets/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
└── contracts/
    └── api-contract.md  # Phase 1 output
```

Source code — pre-existing (complete, no changes needed):
```
apps/web/
├── lib/api/portal/profile.ts               ✅ complete
├── lib/api/portal/documents.ts             ✅ complete
├── lib/api/portal/assets.ts                ✅ complete
├── lib/hooks/portal/usePortalProfile.ts    ✅ complete
├── lib/hooks/portal/usePortalDocuments.ts  ✅ complete
├── lib/hooks/portal/usePortalAssets.ts     ✅ complete
├── app/[locale]/portal/(portal)/profile/page.tsx   ✅ complete
├── app/[locale]/portal/(portal)/documents/page.tsx ✅ complete
└── app/[locale]/portal/(portal)/assets/page.tsx    ✅ complete
```

Source code — existing with gaps (fixes needed):
```
apps/web/
├── components/portal/profile/AvatarUpload.tsx        ← add type/size validation
├── components/portal/assets/PortalAssetList.tsx      ← translate condition badges
└── components/portal/layout/portalNavItems.ts        ← add Jira nav item (conditional)
```

Source code — to create:
```
apps/web/
├── lib/api/portal/jira.ts                            ← Jira API client
├── lib/hooks/portal/usePortalJira.ts                 ← Jira TanStack Query hooks
├── app/[locale]/portal/(portal)/jira/page.tsx        ← Jira tasks page
└── components/portal/jira/
    ├── JiraTaskTable.tsx                             ← DataTable of assigned issues
    ├── JiraTaskDrawer.tsx                            ← Side drawer: detail + transitions
    ├── JiraStatusBadge.tsx                           ← Color-mapped status badge
    └── JiraPriorityBadge.tsx                         ← Color-mapped priority badge
```

Package change:
```
packages/types/src/setting.ts    ← add jira_enabled: boolean to PublicSettingsResource
apps/api/src/setting/setting.service.ts  ← include jira_enabled in getPublic()
apps/api/src/setting/setting.controller.ts  ← (verify PublicSettingsResource serializer)
```

i18n additions:
```
apps/web/messages/en.json  ← avatar.invalidType, avatar.tooLarge, assets.condition.*, portalJira.*
apps/web/messages/ar.json  ← same keys in Arabic
```

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|----------|------|----------|---------|
| `apiFetch` | `lib/api/client.ts` | Base HTTP + auth | `jira.ts` |
| `usePortalProfile` | `lib/hooks/portal/usePortalProfile.ts` | Profile query | `PortalProfileForm` (already wired) |
| `usePortalUploadAvatar` | `lib/hooks/portal/usePortalProfile.ts` | Avatar mutation | `AvatarUpload` (already wired) |
| `usePortalMyAssets` | `lib/hooks/portal/usePortalAssets.ts` | Asset list query | `PortalAssetList` (already wired) |
| `Badge` | `components/ui/badge.tsx` | Status/condition badges | `JiraStatusBadge`, `JiraPriorityBadge`, `PortalAssetList` |
| `Sheet`, `SheetContent` | `components/ui/sheet.tsx` | Side drawer | `JiraTaskDrawer` |
| `DataTable` / `TanStack Table` | pattern from dashboard | Table with column defs | `JiraTaskTable` |
| `formatDate`, `formatDateTime` | `lib/date.ts` | Locale-aware dates | `JiraTaskTable`, `JiraTaskDrawer` |
| `useUIStore.pushToast` | `stores/ui.ts` | Toast notifications | `JiraTaskDrawer` (transition errors) |
| `EmployeeAvatar` | `components/portal/layout/EmployeeAvatar.tsx` | Avatar with initials fallback | `AvatarUpload` (already wired) |
| `PORTAL_NAV_ITEMS` | `components/portal/layout/portalNavItems.ts` | Nav item definitions | `PortalSidebar` — extend with Jira |
| `usePublicSettings` | `lib/hooks/dashboard/useSettings.ts` | Public settings query | Portal layout for `jira_enabled` |
| `JiraTaskListItem`, `JiraTaskDetail`, `JiraTransition` | `@hrm/types` | Jira type shapes | All Jira components |

---

## File Inventory

### Files to Create
- `apps/web/lib/api/portal/jira.ts` — Jira API client (list, detail, transition)
- `apps/web/lib/hooks/portal/usePortalJira.ts` — usePortalJiraIssues, usePortalJiraIssue, usePortalJiraTransition
- `apps/web/app/[locale]/portal/(portal)/jira/page.tsx` — RSC page wrapper for Jira tasks
- `apps/web/components/portal/jira/JiraTaskTable.tsx` — TanStack Table with 4 columns
- `apps/web/components/portal/jira/JiraTaskDrawer.tsx` — Sheet with description, transitions, comments
- `apps/web/components/portal/jira/JiraStatusBadge.tsx` — category-mapped badge
- `apps/web/components/portal/jira/JiraPriorityBadge.tsx` — priority-mapped badge
- `specs/031-portal-profile-docs-assets/research.md` ✅ done
- `specs/031-portal-profile-docs-assets/data-model.md` ✅ done
- `specs/031-portal-profile-docs-assets/quickstart.md` ✅ done
- `specs/031-portal-profile-docs-assets/contracts/api-contract.md` ✅ done

### Files to Modify
- `apps/web/components/portal/profile/AvatarUpload.tsx` — add type/size validation + inline error; fix accept attr
- `apps/web/components/portal/assets/PortalAssetList.tsx` — translate condition badge label via `t('condition.X')`
- `apps/web/components/portal/layout/portalNavItems.ts` — add Jira nav item type + exported constant
- `apps/web/components/portal/layout/PortalSidebar.tsx` — conditionally render Jira nav item based on `jiraEnabled` prop
- `apps/web/app/[locale]/portal/(portal)/layout.tsx` — fetch public settings, pass `jiraEnabled` to `PortalShellClient`
- `apps/web/components/portal/layout/PortalShellClient.tsx` — accept + forward `jiraEnabled` prop to sidebar
- `apps/web/messages/en.json` — add `portalProfile.avatar.invalidType/tooLarge`, `portalAssets.condition.*`, `portalJira.*`
- `apps/web/messages/ar.json` — same keys in Arabic
- `packages/types/src/setting.ts` — add `jira_enabled: boolean` to `PublicSettingsResource`
- `apps/api/src/setting/setting.service.ts` — include `jira_enabled` in `getPublic()` return

### Files to Delete
_(none)_
