# Phase 0 Research — M21 Attendance & Work Plan Pages

This document records the research conducted before drafting `plan.md`. Each entry follows the Decision / Rationale / Alternatives format.

---

## R1 — API endpoint paths (singular vs plural)

**Decision:** Use **`/api/v1/admin/attendance`** (singular) for all attendance endpoints. Use `/api/v1/admin/work-plans` (plural with hyphen) for work plans — already correct in the spec.

**Rationale:** M06's `AttendanceController` declares `@Controller('admin/attendance')` (singular). The original spec used the plural `/admin/attendances` based on the table name `attendances` but the route is exposed as the singular collection. Calling `/admin/attendances` from the frontend would return a 404. Verified against `apps/api/src/attendance/attendance.controller.ts`.

**Alternatives considered:**
- Petitioning M06 to add a plural alias — rejected. M06 is complete; adding a duplicate path violates Module Scope Discipline (Principle III).

**Recorded as:** Spec follow-up Q/A in Session 2026-04-30 (plan-time follow-ups).

---

## R2 — Permission keys

**Decision:** Use the granular permission keys defined in `apps/api/src/rbac/constants/permissions.ts`:
`attendance.view`, `attendance.view-reports`, `attendance.create`, `attendance.update`, `attendance.delete`, `work-plans.view`, `work-plans.create`, `work-plans.update`, `work-plans.delete`, `work-plans.assign`.

**Rationale:** Q3 of the original clarifications referred to `ATTENDANCE_MANAGE` and `WORK_PLAN_MANAGE` as shorthand. M03's actual permission constants are CRUD-granular and use plural `WORK_PLANS_*`. Using the real keys keeps the frontend RBAC checks identical to the API guards — no mapping layer, no drift.

**Alternatives considered:**
- Define a frontend-only `manage` macro that ORs the CRUD perms — rejected. It would mask the underlying granularity, making "this admin can edit but not delete" impossible to express cleanly.
- Map per-component to a coarse "can edit attendance?" — rejected for the same reason; the dialog already needs to gate the create path differently from the update path.

**Recorded as:** Spec follow-up Q/A in Session 2026-04-30.

---

## R3 — Work plan assignment cardinality reconciliation

**Decision:** Q4's "1:1 active per employee at any date" is implemented by sending `effective_from = <today>` and `effective_to = null` to M06's `POST /work-plans/:id/assign`. M06 closes any prior overlapping assignment automatically (sets its `effective_to = newFrom - 1 day`) and creates a new row.

**Rationale:** M06's `EmployeeWorkPlan` model is **time-ranged**, not a single-row-per-employee table. The 1:1 invariant is enforced as "exactly one active row at any given date" — the historical rows remain as audit trail. The frontend's UX (current-plan secondary text, re-assignment confirmation) is unchanged; only the request payload contract changes.

The `assignEmployees` service returns `{ assigned_count, ended_count }` — the success toast surfaces both ("Assigned 3 · Ended 2 previous assignments").

**Alternatives considered:**
- Storing `current_work_plan_id` directly on the employee row and doing UPDATEs — rejected. Loses history (audit, "what plan was Sara on last quarter?"), and would require a backend change.
- Asking the user to pick `effective_from` themselves — rejected. M21 spec defines the UX as "today, with re-assignment confirmation". A custom-date assignment flow is a future enhancement.

**Recorded as:** Spec follow-up Q/A in Session 2026-04-30 and reflected in `WorkPlanForm`'s assignment cardinality section.

---

## R4 — Free-text search vs employee picker

**Decision:** Replace the spec's "search by employee name or ID" with a **typeahead `EmployeeFilterCombobox`** that resolves to `employee_id`.

**Rationale:** `AttendanceQuerySchema` (`packages/dto/src/attendance/attendance-query.schema.ts`) accepts `employee_id`, `department_id`, `date_from`, `date_to`, `is_late`, sort, and pagination — there is no `search` parameter. Adding one would be a backend change in M06 (out of scope per Principle III). The combobox covers the same use case (find a specific employee's records) without an API change.

The candidate list is fetched once via `GET /admin/employees?per_page=200` and filtered client-side (cmdk's built-in filter). For deployments with > 200 employees, R2 in `plan.md` documents a follow-up server-driven typeahead.

**Alternatives considered:**
- Client-side text filter over the current page of attendance rows only — rejected. Pagination would mean searches frequently miss the target.
- Two filters (search + combobox) — rejected. Confusing UX; spec's intent is "narrow to one person".

**Recorded as:** Spec follow-up Q/A in Session 2026-04-30 and acceptance criteria updated.

---

## R5 — Stats endpoint scope

**Decision (provisional):** Treat `GET /admin/attendance/stats` as **today-only** for the first cut and gate the stats bar visibility behind `attendance.view-reports`.

**Rationale:** `attendance.controller.ts` exposes `stats()` calling `service.todayStats()` — the controller signature does NOT accept query params today. The spec's "stats update when date range changes" criterion is downscoped: stats reflect today's snapshot regardless of the date filter.

**Open follow-up (R1 in plan.md):** `/speckit-tasks` will re-verify the service signature; if `todayStats()` accepts a date range internally, the controller can accept range params via a follow-up M06 patch. For now, the frontend uses `useAttendanceStats()` without date arguments.

**Alternatives considered:**
- Compute stats client-side from the list response — rejected. List is paginated; client-side aggregates would be wrong unless we fetched all pages.
- Defer stats entirely until M06 is extended — rejected. Stats are core to the page UX per spec.

---

## R6 — Time picker

**Decision:** Native `<input type="time">` styled with shadcn `Input`'s class.

**Rationale:** All major evergreen browsers ship a localized time picker. shadcn's Input component preserves the native control's behavior while applying the design tokens. No new dependency. Spec confirmed this approach in the Implementation Notes of `spec.md`.

**Alternatives considered:**
- `react-time-picker` or similar — rejected. Bundle size; the native control is good enough.
- Custom hour/minute combobox — rejected. RTL handling and a11y are already solved by the native input.

---

## R7 — Permission helper pattern

**Decision:** Add `apps/web/lib/hooks/usePermission.ts` exporting `usePermission()` that returns `{ can: (key: string) => boolean, has: (...keys: string[]) => boolean }` reading from `useAuthStore.permissions`.

**Rationale:** Multiple components in M21 need to check distinct permission keys. Centralizing the check avoids inlining `useAuthStore((s) => s.user?.permissions?.includes('attendance.create') ?? false)` everywhere. `has(...keys)` covers the "user has at least one of" pattern without repetition.

**Alternatives considered:**
- A `<Permitted permission="..."/>` wrapper component — rejected. Wrappers add JSX clutter; the hook is more flexible (can be used in `disabled={!can(...)}`).
- A static helper that takes the user object — rejected. Doesn't subscribe to Zustand updates; would re-render incorrectly if the user's permissions change mid-session (rare but possible after reload).

---

## R8 — Design system mapping

**Decision:** M21 uses semantic Tailwind utilities (`bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-status-success/15`, `bg-status-warning/15`, `bg-status-error/15`, `bg-status-info/15`) — never raw color hexes or named Tailwind colors.

**Rationale:** The design handoff bundle's `colors_and_type.css` defines tokens the existing `apps/web/app/globals.css` already mirrors via shadcn's CSS variables. Using semantic Tailwind utilities means the entire module re-skins automatically when a deployment customizes the primary color via the Settings module (M14).

**Alternatives considered:**
- Inline `style={{ background: 'var(--bg-surface-2)' }}` — rejected. Anti-pattern per `apps/web/.claude/rules/styling.md`.
- Tailwind named colors (`bg-amber-50 dark:bg-amber-950/20`) — partially used in the original spec; this plan refines it to use the existing `--status-warning` / `--status-warning-fg` tokens via `bg-status-warning/15` so light/dark modes inherit centrally.

---

## R9 — Server vs client component split

**Decision:** Each route is a server component that performs the *initial* data fetch (via `apiFetch(path, {}, locale)`), passes data into a client wrapper, and the client wrapper owns interactive state via TanStack Query hooks.

**Rationale:** Per `apps/web/.claude/rules/architecture.md`, RSC is the default. Initial data on the server avoids a FOUC and a client-side fetch waterfall on first paint. Subsequent interactions (filter changes, mutations) are client-side via TanStack Query, which seamlessly takes over the React Query cache from `dehydrate`/`hydrate` if we later add `<HydrationBoundary>`. For M21 first cut, the client owns its own fetches after mount and the server pre-render is a "fast first paint" optimization only.

**Alternatives considered:**
- Pure client components — rejected. First paint is slower; spec's "page loads with stats and table" implies server-rendered initial state.
- Pure server components with no client state — rejected. Filters, dialogs, and forms are inherently interactive.

---

## R10 — Test scope

**Decision:** Vitest + React Testing Library. Tests cover four logic-bearing surfaces:
1. `usePermission().can()` — covers various permission set states.
2. `AttendanceFilters` — URL clamp + calendar disable for the 366-day cap.
3. `AttendanceFormDialog` — create vs edit mode (employee/date disabling), 409 handler triggers re-mount in edit mode.
4. `WorkPlanForm` — re-assignment diff, confirm dialog gating.

**Rationale:** Constitution V applies "by analogy" to the frontend — the goal is to catch behavioral regressions in branching logic. Pure presentational components (StatusBadge already tested in M18) and trivial wrappers don't need their own tests. Component-render tests using RTL cover "row color coding by status".

**Alternatives considered:**
- Full Storybook coverage — rejected. M21 doesn't introduce a Storybook setup; that's M32's territory.
- E2E with Playwright — rejected. Constitution V defers e2e to M32.

---

## Summary of decisions

| # | Topic | Decision |
|---|---|---|
| R1 | Endpoint path | Singular `/admin/attendance` |
| R2 | Permission keys | Granular per-CRUD strings |
| R3 | Work plan assignment | Time-ranged, frontend sends `effective_from = today`, `effective_to = null` |
| R4 | Search | `EmployeeFilterCombobox` (typeahead) replaces free-text search |
| R5 | Stats endpoint | Today-only for now (gated by `attendance.view-reports`) |
| R6 | Time picker | Native `<input type="time">` |
| R7 | Permission helper | `usePermission()` hook returning `can` / `has` |
| R8 | Design tokens | Semantic Tailwind utilities (no hex literals) |
| R9 | RSC split | Server initial fetch + client wrapper for interactivity |
| R10 | Tests | Vitest + RTL on the four logic-bearing surfaces |

All NEEDS CLARIFICATION items resolved.
