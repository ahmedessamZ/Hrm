# HRM Platform — Module Status

> **🌐 Cross-cutting requirement (every module on this list):** the platform is bilingual from day one — English (`en`) AND Arabic (`ar`) are both first-class. Constitution Principle VI is NON-NEGOTIABLE. Every module that emits user-facing text MUST ship matching `apps/api/src/i18n/{en,ar}/<module>.json` files (or, for frontend modules, `apps/web/messages/{en,ar}.json` keys) with identical key sets. Don't mark a module `complete` if its Arabic translations are missing.

## Summary

| Category                   | Total  | Complete | In Progress | Not Started |
| -------------------------- | ------ | -------- | ----------- | ----------- |
| Infrastructure             | 3      | 3        | 0           | 0           |
| Backend API                | 14     | 14       | 0           | 0           |
| Frontend — HR Dashboard    | 11     | 11       | 0           | 0           |
| Frontend — Employee Portal | 4      | 2        | 0           | 2           |
| Integrations               | 1      | 0        | 0           | 1           |
| Platform                   | 1      | 1        | 0           | 0           |
| **Total**                  | **34** | **31**   | **0**       | **3**       |

> **Note:** Total is 34 (not 32) because M034 (Departments & Positions Pages) was identified as a missing spec and M033 (Azure AD Integration) was added later — see [Gap Analysis](#gap-analysis) below.

---

## Infrastructure

| #   | Module             | Status     | Depends On | Completed  | Notes                                          |
| --- | ------------------ | ---------- | ---------- | ---------- | ---------------------------------------------- |
| 001 | Project Setup      | `complete` | —          | 2026-04-09 | Turborepo, NestJS, Next.js, Prisma, PostgreSQL |
| 002 | Authentication     | `complete` | 001        | 2026-04-12 | JWT + refresh tokens, dual context             |
| 003 | RBAC & Permissions | `complete` | 002        | 2026-04-14 | Roles, permissions, guards, seeding            |

---

## Backend API

| #   | Module                  | Status     | Depends On    | Completed  | Notes                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ----------------------- | ---------- | ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 004 | Employee API            | `complete` | 003           | 2026-04-14 | CRUD, bulk import, avatar, soft delete                                                                                                                                                                                                                                                                                                                                                                        |
| 005 | Departments & Positions | `complete` | 003           | 2026-04-19 | Org structure, hierarchy, soft-delete, delete protection                                                                                                                                                                                                                                                                                                                                                      |
| 006 | Attendance & Work Plans | `complete` | 004           | 2026-04-20 | Check-in/out (overnight-aware), work plans, monthly stats, admin audit trail                                                                                                                                                                                                                                                                                                                                  |
| 007 | Leave & Request API     | `complete` | 004, 006      | 2026-04-20 | Vacation/attendance types, multi-stage approval, balance, escalation, attachments                                                                                                                                                                                                                                                                                                                             |
| 008 | Holiday API             | `complete` | 003           | 2026-04-22 | Company holidays (multi-dept via JSONB), recurring w/ Feb 29 → Feb 28 rule, multi-day expansion, is_active soft-deactivate                                                                                                                                                                                                                                                                                    |
| 009 | Recruitment API         | `complete` | 005           | 2026-04-22 | Jobs, applications, pipeline stages, public careers API                                                                                                                                                                                                                                                                                                                                                       |
| 010 | Asset API               | `complete` | 004           | 2026-04-23 | Asset lifecycle, assignment, auto-generated assetId (AST000001), admin + employee endpoints                                                                                                                                                                                                                                                                                                                   |
| 011 | Document API            | `complete` | 004           | 2026-04-26 | Hierarchical folders, document CRUD with multipart upload, soft-delete/restore, employee scope, attachment-disposition downloads. **2026-05-05:** additive query-param extensions landed via M024 PR — `FolderQuerySchema.include_descendants` (eager full-tree fetch) and `DocumentQuerySchema.deleted_only` with mutex-422 against `include_deleted` (Trash pseudo-folder pagination). Backward compatible. |
| 012 | Medical Insurance API   | `complete` | 004           | 2026-04-23 | Admin CRUD, multi-record per employee, filters, employee lookup                                                                                                                                                                                                                                                                                                                                               |
| 013 | Notification API        | `complete` | 004           | 2026-04-26 | In-app + FCM push                                                                                                                                                                                                                                                                                                                                                                                             |
| 014 | Settings & Branding     | `complete` | 003           | 2026-04-27 | Key-value settings, identity (company name/colors/timezone), logo upload, AES-256-GCM-encrypted Jira creds, public `/settings/public` endpoint, full RBAC via `SETTINGS_VIEW` / `SETTINGS_UPDATE`                                                                                                                                                                                                             |
| 015 | Analytics API           | `complete` | 004, 006, 007 | 2026-04-27 | Admin overview + employee dashboard, dynamic balance via BalanceService, working-day logic via default work plan + holidays                                                                                                                                                                                                                                                                                   |
| 016 | QR Attendance           | `complete` | 006           | 2026-04-27 | QR-based check-in                                                                                                                                                                                                                                                                                                                                                                                             |
| 017 | Jira Integration        | `complete` | 014           | 2026-04-28 | Live-fetch via JQL; AES-256-GCM token encryption + mask; admin test-connection; employee list/detail/transition                                                                                                                                                                                                                                                                                               |

---

## Frontend — HR Dashboard

| #    | Module                        | Status        | Depends On    | Completed  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | ----------------------------- | ------------- | ------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 018  | Next.js Setup                 | `complete`    | 001           | 2026-04-29 | shadcn/ui, TanStack Query v5, next-intl (en+ar), API client, shared components (DataTable, StatusBadge, etc.)                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 019  | Dashboard Shell               | `complete`    | 018           | 2026-05-02 | Sidebar (V2: groups, brand mark, active indicator), TopNav, BreadcrumbNav, LocaleSwitcher, UserMenu, MobileSidebar, DashboardShellClient, Zustand ui+auth stores, Login page, Dashboard overview page, V2 design system (Cairo font, slate-950 dark palette, HRM green primary)                                                                                                                                                                                                                                                   |
| 020  | Employee Pages                | `complete`    | 019, 004      | 2026-05-01 | List (filters, bulk import), detail view, create form, edit form. M020 critical fixes: FormData upload, timezone-safe dates, a11y keyboard nav, probation status migration, ICU Arabic plurals                                                                                                                                                                                                                                                                                                                                    |
| 034  | Departments & Positions Pages | `complete`    | 019, 005      | 2026-05-10 | Flat dept table + grouped positions list, modal CRUD (create/edit/activate/deactivate/delete), disabled-Delete pre-check with tooltip, BFS descendant exclusion in parent picker, 30+ i18n keys parity-locked en+ar, organization sidebar group (Building2/IdCard icons).                                                                                                                                                                                                                                                          |
| 021  | Attendance Pages              | `complete`    | 019, 006      | 2026-05-03 | Attendance list + 5-card today-stats + filters (date range / dept / employee combobox / 366-day cap) + manual create/edit dialog with 409 edit-pivot; work-plan list + delete; work-plan create/edit form with 1:1 re-assignment confirm. Permission-gated UI via `usePermission()` (permissive fallback until M02/M03 surface `permissions[]` on AdminProfile). Tests deferred to M32.                                                                                                                                           |
| 022  | Leave Request Pages           | `complete`    | 019, 007      | 2026-05-02 | Request list (tab filter, approve/reject/escalate dialogs), vacation types CRUD, attendance types CRUD. Note: no employee name in list (API returns employee_id only — backend gap). Escalate dialog uses admin UUID input (no admin list endpoint yet).                                                                                                                                                                                                                                                                          |
| 023  | Recruitment Pages             | `complete`    | 019, 009      | 2026-05-10 | Jobs list/form (4-section, DatePickerField, ComboboxField, EnumSelect), application Kanban with @dnd-kit drag-and-drop + optimistic updates + RTL flex-row-reverse, application detail (stage progress bar, answers, notes timeline, move/reject actions), stage/category/custom-question management dialogs. 229 i18n keys, en+ar parity-locked.                                                                                                                                                                                 |
| 024  | Assets & Docs Pages           | `complete`    | 019, 010, 011 | 2026-05-05 | Asset list/create/edit/detail with assign/return; document folder tree with pinned Trash pseudo-folder; multi-file upload with XHR progress; grid/list view toggle; full mobile parity at 375 px (folder-tree drawer, table → cards, sticky bottom action bar); browser-native anchor download (no Blob in JS memory); RTL-clean. M11 cross-module backend extensions (`include_descendants`, `deleted_only`) shipped in same PR with Jest service-layer tests. Frontend tests deferred to M32 (no Vitest infra in apps/web yet). |
| 025  | Medical Insurance Pages       | `complete`    | 019, 012, 014 | 2026-05-10 | V2 design-system layout (page header + 5-tile stat summary + chip-row status filter + toolbar v2 + table-v2 + mobile card grid <768 px). Single dialog form drives create + edit (no separate detail). Multi-records-per-employee. Cross-field date validation via M12 DTO `superRefine`. `monthly_cost` auto-calc + manual override. Currency via `formatCurrency(..., 'EGP')` (R3 — switches to M14 settings once wired). 76 i18n keys per locale, parity-locked. Cross-module edits same PR: `EmployeeSelect` extracted from `components/dashboard/assets/` to `components/shared/` (rule of three M21/M24/M25); `medical-insurance` entry added to M19's `nav-links.ts`. No new shadcn primitives. Frontend Vitest tests deferred to M32. |
| 026  | Holiday & Notification Pages  | `complete`    | 019, 008, 013 | 2026-05-12 | Holiday list (table + mobile cards, create/edit modal with multi-dept JSONB + recurring toggle, delete confirm). Notification center (card list with mark-read, broadcast form with department/employee/role target picker + recipient preview). API client + filter types for both. |
| 027  | Settings & Analytics Pages    | `complete`    | 019, 014, 015 | 2026-05-11 | Settings page: company info, branding (logo upload + 8-preset color picker + custom hex), regional settings (IANA timezone via `Intl.supportedValuesOf`, first-day-of-week, date format). Single-PATCH save flow. Client-side logo size + MIME validation (2MB, jpg/png/svg). Dashboard shell branding consumes `GET /settings/public` (no permission required) so admins lacking `SETTINGS_VIEW` still see active branding; mutations invalidate both `['settings']` and `['public-settings']`. Sidebar brand mark dynamically renders the light logo when present, initial-letter fallback otherwise. 5-min analytics auto-refresh via `router.refresh()` (paused when tab hidden). Cross-module touches same PR: `lib/permissions.ts` (added `SETTINGS_VIEW`/`SETTINGS_UPDATE`), `DashboardShellClient.tsx` (subscribes to public-settings, sets `--primary` CSS variable on `<html>`), `Sidebar.tsx` (dynamic logo + company name), `UserMenu.tsx` (fixed pre-existing M19 Base UI bug — `DropdownMenuLabel` now wrapped in `DropdownMenuGroup`). **Deferred:** AttendanceChart + RequestChart (out of scope — M15 lacks the required time-series + breakdown endpoints; follow-up module will ship endpoints and charts together). Frontend Vitest tests deferred to M32 (no Vitest install in `apps/web`). |

---

## Frontend — Employee Portal

| #   | Module                    | Status        | Depends On         | Completed | Notes                                              |
| --- | ------------------------- | ------------- | ------------------ | --------- | -------------------------------------------------- |
| 028 | Portal Shell              | `complete`    | 018                | 2026-05-11 | Mobile-first layout, bottom nav, portal login page |
| 029 | Portal Home & Check-in    | `complete`    | 028, 006, 015      | 2026-05-12 | Check-in/out card, polling resilience, QuickStats, RecentActivity, tab strip, full attendance history page |
| 030 | Portal Requests & Balance | `complete`    | 028, 007           | 2026-05-12 | Request list (status tabs, card links), 4-step wizard (vacation + attendance flows, RegulationCard, balance preview), leave balance page, cancel w/ optimistic update, request detail page |
| 031 | Portal Profile & Docs     | `complete`    | 028, 004, 010, 011 | 2026-05-12 | Profile edit + avatar upload (client-side validation), change-password (show/hide toggle), documents list, assets list (translated condition badges), Jira tasks page (conditional nav), `jira_enabled` in public settings |

---

## Integrations

| #   | Module                    | Status        | Depends On              | Completed | Notes                                                                                                                                                                                    |
| --- | ------------------------- | ------------- | ----------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 033 | Azure AD / Microsoft SSO  | `complete`    | 002, 003, 004, 014, 019 | 2026-05-12 | SSO login, Azure user provisioning, license assign/remove, off-boarding modal, grace period enforcement, audit log, employee Azure tab. Spec at `specs/033-azure-ad-integration/spec.md`. |

---

## Platform

| #   | Module             | Status        | Depends On | Completed | Notes                                          |
| --- | ------------------ | ------------- | ---------- | --------- | ---------------------------------------------- |
| 032 | Testing & Security | `complete`    | All        | 2026-05-12 | Helmet, named Throttler tiers, CORS callback, i18n parity, RBAC + auth E2E, 10 module specs |

---

## Gap Analysis

These were discovered during implementation and are **not covered by the original 33 specs**:

| Gap                                       | Severity | Description                                                                                                                                                                      | Resolution                                                                                                                                                 |
| ----------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login Page**                            | ✅ Fixed | No HR admin login page existed despite auth API being complete. Users could not sign in.                                                                                         | Created `app/[locale]/(auth)/login/` with `LoginForm` component. Added to M019 scope.                                                                      |
| **Dashboard Overview Page**               | ✅ Fixed | No `/` route existed for the dashboard after login — redirect loop back to login.                                                                                                | Created `app/[locale]/(dashboard)/page.tsx` with `HeroBand`, `StatGrid`, `UpcomingBirthdaysCard` components using M015 analytics API. Added to M019 scope. |
| **Departments & Positions Pages (M034)** | ✅ Fixed | M005 API was complete but there were no frontend pages to manage departments or positions. | Implemented as M034 (completed 2026-05-10). Spec at `specs/034-departments-positions-pages/`. |
| **Server-side Cookie Forwarding**         | ✅ Fixed | `apiFetch` used `credentials: 'include'` which only works in the browser. RSC layouts/pages received 401 on all API calls.                                                       | Created `lib/api/server-fetch.ts` (`serverApiFetch`) which forwards cookies via `next/headers`. All RSC callers updated.                                   |
| **Root Layout html/body (Next.js 15.5)**  | ✅ Fixed | Next.js 15.5 requires `<html>/<body>` in the topmost `app/layout.tsx`. The locale layout had them; the root did not.                                                             | Moved HTML shell to `app/layout.tsx` which reads locale from middleware `x-locale` header. Locale layout now wraps providers only.                         |
| **V2 Design System**                      | ✅ Done  | App used generic shadcn grey palette. Design handoff specified HRM green primary, slate-950 dark surfaces, Cairo font, nav groups.                                               | Updated `globals.css`, `layout.tsx`, `Sidebar`, `TopNav`, `nav-links`, `SidebarLink`. Added dashboard namespace to i18n.                                   |

---

## Implementation Waves (Remaining Work)

Waves 1–3 and the portal shell are complete. Only the portal feature pages and production readiness remain.

### Wave 4 — Employee Portal _(next up)_

_Dashboard is 100% complete. Portal shell (M028) done — implement feature pages._

| Module                             | Status         | Why Now                                  |
| ---------------------------------- | -------------- | ---------------------------------------- |
| **M028** Portal Shell              | ✅ Done        | Mobile layout, bottom nav, portal login. |
| **M029** Portal Home & Check-in    | ✅ Done        | Check-in/out, live timer, polling resilience, QuickStats, RecentActivity, tab strip, attendance history page. |
| **M030** Portal Requests & Balance | ✅ Done        | Request list + detail, wizard (vacation + attendance), balance page, cancel optimistic. |
| **M031** Portal Profile & Docs     | ✅ Done        | Profile edit + avatar upload (client-side type/size validation), change-password w/ show/hide toggles, documents list, assets list (translated condition badges), Jira tasks page w/ detail drawer and transitions, conditional nav via `jira_enabled` public setting. |

### Wave 5 — Production Readiness

| Module                      | Status         | Why Now                                      |
| --------------------------- | -------------- | -------------------------------------------- |
| **M032** Testing & Security | ✅ Complete    | Helmet/CORS/Throttler hardening + full E2E suite |

---

## Dependency Graph

```
M01 (Setup)
 └─► M02 (Auth)
      └─► M03 (RBAC)
           ├─► M04 (Employee) ──┬─► M06 (Attendance) ──┬─► M07 (Leave) ─► M15 (Analytics)
           │                    │                       └─► M16 (QR)
           │                    ├─► M10 (Asset)
           │                    ├─► M11 (Document)
           │                    ├─► M12 (Medical)
           │                    └─► M13 (Notification)
           ├─► M05 (Departments) ─► M09 (Recruitment)
           ├─► M08 (Holiday)
           └─► M14 (Settings) ─► M17 (Jira)

M01 (Setup)
 └─► M18 (Next.js Setup)
      └─► M19 (Dashboard Shell + Login + Overview) ─► M020 (Employee Pages)
                                                     ─► M034 (Dept & Position Pages)
                                                     ─► M021–M027 (Dashboard Feature Pages)
      └─► M28 (Portal Shell) ─► M29–M31 (Portal Pages)

All modules ─► M32 (Testing)
```

## 3-Engineer Parallel Tracks (after M01-M03 foundation)

| Engineer 1 (Core Backend) | Engineer 2 (Secondary Backend) | Engineer 3 (Frontend)     |
| ------------------------- | ------------------------------ | ------------------------- |
| M04 (Employee API)        | M05 (Departments)              | M18 (Next.js Setup)       |
| M06 (Attendance)          | M08 (Holiday)                  | M14 (Settings)            |
| M07 (Leave)               | M09 (Recruitment)              | M19 (Dashboard Shell)     |
| M10 (Asset)               | M12 (Medical)                  | M28 (Portal Shell)        |
| M11 (Document)            | M13 (Notification)             | M20-M27 (Dashboard Pages) |
| M15 (Analytics)           | M17 (Jira)                     | M29-M31 (Portal Pages)    |
| M16 (QR Attendance)       |                                |                           |

---

## Cross-cutting Work Log

| Date       | What                            | Notes                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-04-28 | API consistency refactor        | Phases 1–5. Folder layout normalized. M07 routing bug fix. IdGeneratorService + ID_STRATEGY. 48/54 suites green, 625/649 tests pass.                                                                                                                                                                                                                                       |
| 2026-04-28 | i18n migration                  | nestjs-i18n installed. 16 namespaces. 99 success messages + 97 exceptions migrated to messageKey pattern across 49 files.                                                                                                                                                                                                                                                  |
| 2026-05-01 | M020 critical fixes             | FormData Content-Type, timezone-safe date picker, a11y keyboard nav on DataTable, probation EmployeeStatus migration, ICU Arabic plurals.                                                                                                                                                                                                                                  |
| 2026-05-02 | V2 design system                | globals.css: HRM green primary oklch(0.62 0.17 142), slate-950/900/800 dark palette, radius 0.5rem. Cairo font (Latin+Arabic). Nav groups. V2 sidebar brand mark + active indicator.                                                                                                                                                                                       |
| 2026-05-02 | Login page + dashboard overview | Auth login page created (`(auth)/login/`). Dashboard overview page with StatGrid + HeroBand + UpcomingBirthdaysCard.                                                                                                                                                                                                                                                       |
| 2026-05-02 | Cookie forwarding for RSC       | `serverApiFetch` created in `lib/api/server-fetch.ts`. Root layout restructured for Next.js 15.5 html/body requirement. Middleware forwards `x-locale` header.                                                                                                                                                                                                             |
| 2026-05-02 | M022 Leave Request Pages        | Requests list with tab filter (All/Pending/Approved/Rejected + counts), approve/reject/escalate dialogs, vacation types CRUD, attendance types CRUD. Fixed `per_page=200` bug (schema max is 100) in department/position/employee select API calls. DatePickerField upgraded to `captionLayout="dropdown"`. Select fields given placeholders and `w-full` for consistency. |
