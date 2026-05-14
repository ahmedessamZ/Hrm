# Research — Departments & Positions Pages (M035)

**Branch**: `035-departments-positions-pages` | **Date**: 2026-05-10

This document captures the research and pattern decisions made before Phase 1 design.
All `NEEDS CLARIFICATION` items from the spec are resolved here.

---

## R1 — List layout for Departments: tree vs flat table

- **Decision**: Flat TanStack-Table list with a `Parent` column.
- **Rationale**: User clarification on 2026-05-10 chose flat over tree. Reasons confirmed in the
  session preview: (a) sortable columns are more useful than tree expansion when most companies
  have ≤2 hierarchy levels; (b) tree drag-and-drop reparenting is non-trivial and out of scope
  for an MVP; (c) the existing `DataTable` shared component covers 100% of the needed UX with
  zero new code.
- **Alternatives considered**:
  - *Tree with expand/collapse*: more visual clarity for deep hierarchies, but the M005 API
    already serves a flat list and would require either eager `?include_children=true` fetches
    (n+1 risk) or a recursive client-side hydration. Deferred to a future "Org chart" module.
  - *Toggle (tree + flat)*: dual maintenance for marginal benefit; rejected.
- **Implications**: The `Parent` column shows the parent department's name (or `—` for root).
  Filtering by parent is exposed via a Select with options `All / Root only / <each department>`.

## R2 — Position page layout

- **Decision**: Department-grouped collapsible list (`Accordion`-driven), single page at `/positions`.
- **Rationale**: User clarification on 2026-05-10 chose this over flat-only or
  nested-under-departments. Grouping by department matches the dominant mental model (HR thinks
  "engineering positions" not "all positions"); a single global page keeps the API call count to
  one (`GET /admin/positions?per_page=100`) instead of N (one per department).
- **Alternatives considered**:
  - *Flat table on /positions, no grouping*: equally viable but less scannable when most
    positions cluster in 3-5 departments.
  - *Nested under each department's detail page only*: rejected — the user clarification was
    explicit; also there is no department detail page in this module (modal-only CRUD).
- **Implications**: Pagination at the API level uses `per_page=100`; if a deployment has
  >100 positions, surface a "Load more" button (per_page max enforced by `PositionQuerySchema`).
  The Department filter narrows to a single group; Status filter applies per row.

## R3 — Create/Edit UX

- **Decision**: Modal `Dialog` for both create and edit. No `/new` or `/[id]/edit` routes.
- **Rationale**: User clarification 2026-05-10. Both entities are simple (name, optional
  description, parent/department FK, active flag) — under 4 fields each. A full-page form is
  visual overkill and adds two route transitions per CRUD operation. The M022 (vacation types,
  attendance types) module already established this exact pattern in the codebase
  (`VacationTypeForm.tsx`, `AttendanceTypeForm.tsx`) — proven and consistent.
- **Alternatives considered**:
  - *Dedicated routes* (`/departments/[id]/edit`): consistent with M020 employees but heavyweight
    for 4-field forms.
  - *Side sheet (Drawer)*: middle ground but adds layout complexity (full-height slide-over,
    backdrop interaction) for no real win at this form size.
- **Implications**: One file per entity owns both create and edit logic, switched by
  `mode: 'create' | 'edit'` prop. The `defaultValues` prop drives prefill on edit.

## R4 — Delete-blocker UX

- **Decision**: Pre-check the row's reference counts and **disable** the Delete row action when
  any blocker count > 0. Hovering the disabled action shows a `Tooltip` listing the blockers.
  Backend 409 still surfaces as a fallback toast for race conditions.
- **Rationale**: User clarification 2026-05-10. The M005 list endpoint already returns
  `employees_count` and `positions_count` per row. **`children_count` is NOT a serializer field**
  but is derivable from `children.length` when the request sets `?include_children=true`. The
  M035 frontend always sends that flag (see R15) so the pre-check has access to all three
  counts without a backend change. Disabling rather than hiding tells the user *why* they can't
  delete — the tooltip names the blocker counts via ICU plurals. This avoids the
  "click → confirm → server error" loop.
- **Alternatives considered**:
  - *Always allow attempt → modal on 409*: extra clicks for the common-case "this department has
    employees" without giving more information.
  - *Toast on 409 only*: minimal but discoverable only after the destructive intent is expressed.
- **Implications**:
  - Department blockers: `employees_count + positions_count + (children?.length ?? 0)` — the
    third term is the frontend-derived `childrenCount`. Computed once in the API client
    (`apps/web/lib/api/dashboard/departments.ts`) right after `apiFetch` returns; not a wire
    field. See R15.
  - Position blockers: `employees_count` (verified — see R5).
  - 409 from server is still possible if state changes between fetch and submit; handled by
    closing the confirm dialog and showing an error toast (`response.message`).

## R5 — Position serializer: does it return `employees_count`?

- **Decision**: Yes — already returned by `apps/api/src/position/serializers/position.serializer.ts`.
- **Rationale**: Verified by reading `position.serializer.ts` (the single serializer file owns
  both list and detail shapes, since position has no list-vs-detail distinction). The serializer
  destructures `_count: { employees }` from the Prisma result and emits it as `employees_count`.
- **Alternatives considered**: N/A — confirmed in source. No backend change needed.
- **Implications**: The disabled-Delete pre-check for positions is implementable today with no
  M005 backend work. Acceptance criterion is firm.

## R6 — Parent filter cardinality on the Department table

- **Decision**: Keep the Parent filter as a simple shadcn `Select`. The table's own pagination
  carries the volume burden. Combobox is reserved for the in-dialog Parent picker (where
  searchability and descendant-cycle filtering matter).
- **Rationale**: User clarification 2026-05-10. A `Select` listing every department becomes
  unwieldy at 200+ rows, but realistic deployments are <50 departments. If a future deployment
  exceeds, say, 100 departments, the upgrade path is straightforward — swap `Select` for the
  shared `ComboboxField` and reuse the same options list. Keeping it simple now avoids
  premature complexity.
- **Alternatives considered**:
  - *ComboboxField always*: fine for big orgs but heavier UI for a simple filter.
  - *Threshold switch (Combobox when >30 items)*: branching UI; rejected as needless complexity.
- **Implications**: The dialog's Parent picker DOES use `ComboboxField` because it needs
  searchable text-entry plus client-side descendant filtering for cycle prevention.

## R7 — Sidebar group placement

- **Decision**: Add a new `organization` nav group containing Departments + Positions. Leave
  the existing `employees` link in the `workspace` group to avoid scope creep.
- **Rationale**: User clarification 2026-05-10 said "Organization". The current
  `nav-links.ts` (`apps/web/components/dashboard/layout/nav-links.ts`) defines three groups
  (`workspace`, `operations`, `system`). Adding a fourth `organization` group is the minimal,
  scope-clean change. Moving `employees` from `workspace` to `organization` would be a UX
  Information-Architecture change that belongs in a separate IA cleanup PR — Principle III
  (Module Scope Discipline).
- **Alternatives considered**:
  - *Add to existing `workspace` group*: technically simpler, but the user asked specifically
    for "Organization".
  - *Rename `workspace` to `organization` and add new entries*: bigger blast radius
    (translation key rename, every snapshot test).
- **Implications**: Two new translation keys for the group label and an icon choice
  (`Building2` from lucide-react fits the org-structure metaphor; alternative: `Network`).

## R8 — Reuse audit (no new shadcn primitives)

- **Decision**: All shadcn/ui primitives needed are already installed:
  `dialog`, `dropdown-menu`, `select`, `switch`, `tooltip`, `table`, `input`, `textarea`,
  `label`, `button`, `popover`, `command`, `skeleton`, `badge`. Verified via
  `ls apps/web/components/ui/`. **No `npx shadcn add` calls required.**
- **Rationale**: Adding a primitive without need violates the "Decision Ladder" (frontend
  rule `design-system.md`).
- **Alternatives considered**: None — verified directly.
- **Implications**: Zero new dependencies in `package.json`. Zero new files in `components/ui/`.

## R9 — Accordion primitive for the position list

- **Decision**: Use shadcn `accordion` if it's installed; otherwise build the collapsible groups
  using `details`/`summary` semantics or `Collapsible` (a shadcn primitive that ships with
  `command`). Verify during `/speckit-tasks`.
- **Rationale**: I did not see `accordion.tsx` in the `apps/web/components/ui/` listing, so
  installation is needed. We have a fallback: `details`/`summary` is fully accessible, RTL-clean,
  needs no client component, and produces zero JS overhead. If the M032 / M027 work later wants
  fancier animations, swap to a real Accordion.
- **Alternatives considered**:
  - *Install shadcn accordion*: introduces a new file in `components/ui/` for what is honestly a
    cosmetic concern. Defer until a second feature needs it.
  - *Custom JSX with manual expand state*: fine, but `<details>` is simpler.
- **Implications**: `PositionList.tsx` uses `<details><summary>` with logical-CSS chevron
  (`rtl:rotate-180` on the marker). Document the pattern in code review for consistency.

## R10 — RSC vs client component split

- **Decision**: Each `page.tsx` is a thin RSC that prefetches the initial list via
  `serverApiFetch` and passes it as `initialData` to a `<DepartmentsClient>` /
  `<PositionsClient>` client component. The client component owns dialog state, filter state
  (URL-sync via `useSearchParams`), and TanStack Query hooks.
- **Rationale**: Matches the M020 / M022 patterns. RSC prefetch eliminates the loading-flash on
  first paint; the client component owns interactivity. TanStack Query's `initialData` option
  hydrates the cache from the RSC payload so the first user interaction (e.g. typing in search)
  doesn't refetch.
- **Alternatives considered**:
  - *Pure client page* (no RSC prefetch): adds a perceptible empty → loaded transition on first
    paint.
  - *Pure RSC*: impossible — dialogs and search inputs are interactive.
- **Implications**: Two file pairs per page: a server `page.tsx` and a client `*Client.tsx`.

## R11 — TanStack Query keys

- **Decision**:
  - Department list: `['departments', filters]` (where `filters` is a stable JSON-serializable
    object).
  - Department detail: `['departments', id]`.
  - Position list: `['positions', filters]`.
  - Position detail: `['positions', id]`.
- **Rationale**: Mirrors the M020 employee key shape. Mutations invalidate the parent key
  (`['departments']` / `['positions']`) plus the specific detail key on update.
- **Alternatives considered**: Hierarchical keys with constants (e.g. `departmentKeys.list(filters)`).
  Useful for very large modules; overkill here.
- **Implications**: 4 new query/mutation hook files, no shared key constant module.

## R12 — Toast strategy

- **Decision**: Success and error toasts are surfaced via `useUIStore.pushToast()` (Zustand
  bridge to sonner). The toast `title` for success comes from the response's already-translated
  `message` field (because the API's `ResponseInterceptor` resolves `messageKey` → user locale).
  For client-side errors (validation, optimistic-update rollback), use `useTranslations()` keys.
- **Rationale**: Frontend rule `state-management.md` is explicit: never import `toast` from
  sonner directly; always go through `useUIStore`. Server-translated messages avoid
  re-translating the same content twice.
- **Alternatives considered**: Direct sonner — banned by the rule.
- **Implications**: Mutation `onSuccess` reads `result.message`; `onError` reads
  `t('departments.delete_error_generic')` or similar.

## R13 — Server-side cookie forwarding for the RSC prefetch

- **Decision**: Use `serverApiFetch` (not `apiFetch`) inside the `page.tsx` server component.
- **Rationale**: `apiFetch` uses `credentials: 'include'`, which is browser-only.
  `serverApiFetch` (in `apps/web/lib/api/server-fetch.ts`) reads cookies via `next/headers` and
  forwards them in the outgoing fetch — required for any RSC that hits an authenticated endpoint.
  This was the M019 cookie-forwarding fix (already documented in `docs/STATUS.md`).
- **Alternatives considered**: Skip RSC prefetch — see R10.
- **Implications**: Two `serverApiFetch` calls per page: one for `getDepartments` and one for
  `getDepartmentsForFilter` (used to populate the parent filter dropdown).

## R14 — Constitution Principle I + the speckit-plan agent-context update step

- **Decision**: **Skip** the `update-agent-context.sh` step that the speckit-plan SKILL
  documents as Phase 1 step 3.
- **Rationale**: That script appends to `CLAUDE.md`, which Constitution Principle I (NON-NEGOTIABLE)
  forbids during feature work. The constitution's own Sync Impact Report (`.specify/memory/constitution.md`,
  lines 67–69 and 76–81) explicitly notes this conflict as a "Deferred TODO" with two acceptable
  remedies: (a) remove/guard the step, or (b) revert CLAUDE.md after the run.
  Option (a) is cleaner and matches the spirit of Principle I. We document the skip here so a
  reviewer can confirm.
- **Alternatives considered**:
  - *Run the script then `git checkout origin/main -- CLAUDE.md`*: works but leaves a brief,
    confusing intermediate state that a parallel session could see.
  - *Modify the speckit-plan skill*: out of scope for this feature; belongs in the dedicated
    governance PR called out in the Deferred TODOs.
- **Implications**: This `research.md` (and the plan's Constitution Check) are the audit trail
  showing the skip was deliberate and aligned with Principle I.

## Post-/speckit-analyze remediation (Session 2026-05-10b)

The following items were added after `/speckit-analyze` surfaced 1 CRITICAL + 2 HIGH + 3 MEDIUM + 3 LOW findings. Each maps back to a finding ID (I1, C1, U1, C2, A1, C3, U2, D1) in the analysis report.

## R15 — `children_count` source for the disabled-Delete pre-check (I1, CRITICAL)

- **Decision**: The frontend's API client always sends `?include_children=true` on the
  Department list and detail queries. `children_count` is derived in the API client as
  `children?.length ?? 0` and attached to each row before the response leaves the API client.
- **Rationale**: The M005 list serializer (`department-list.serializer.ts`) does not include
  a `children_count` field, but it does include the `children` array (each with their own
  `_count`) when `include_children=true`. Deriving the count in the client costs one nullable
  property access; sending the flag costs a small additional Prisma include per list page.
  Backend change rejected as Principle III scope creep. Dropping the AC rejected because the
  user's clarification on 2026-05-10 explicitly specified all three blockers.
- **Alternatives considered**:
  - *Send `include_children=true` only when the user is about to delete*: complex (would need
    a per-row refetch), saves negligible bandwidth at typical org sizes.
  - *Backend addition*: out of scope.
  - *Drop the AC*: rejected — child-only-blocker departments would silently fall through to
    the 409 fallback, which contradicts the spec's literal acceptance text.
- **Implications**: Update API client (T003), data-model.md, contracts/departments.md,
  spec.md AC #10, plan.md R4, and tasks T008/T012 to reflect this. Done.

## R16 — RBAC 403 fallback (C1, HIGH)

- **Decision**: Drop the bespoke "no-permission state" UI. The pages rely on the existing
  global `apiFetch` 403 → toast pathway. A dedicated permission-fallback component is out of
  scope and is recorded as future M032 / RBAC-UX work.
- **Rationale**: The original AC referenced "consistent with M021/M022", but neither module
  ships a permission-fallback component — they rely on the same `apiFetch` toast that all
  other modules use. Building a new pattern here would be ad-hoc and inconsistent. The 403
  toast is server-translated, so the user gets a localized "no permission" message either way.
- **Alternatives considered**:
  - *Build a `<NoPermissionState>` component*: net-new pattern, would set a precedent that
    every module retrofits.
  - *Read `auth.permissions[]` and skip rendering*: current `AdminProfile` does not surface
    the permissions array (per M020 notes); blocked on M02/M03 work.
- **Implications**: Update spec.md cross-cutting AC about RBAC gating. Done. No new task.

## R17 — Descendant-exclusion algorithm in the Parent combobox (U1, HIGH)

- **Decision**: Build a blocked-id set by BFS over the parent-link graph. Pseudocode:

  ```ts
  function descendantsOf(currentId: string, all: DepartmentListItem[]): Set<string> {
    const blocked = new Set<string>([currentId]);
    let added = true;
    while (added) {
      added = false;
      for (const dept of all) {
        if (!blocked.has(dept.id) && dept.parent && blocked.has(dept.parent.id)) {
          blocked.add(dept.id);
          added = true;
        }
      }
    }
    return blocked;
  }

  // In DepartmentFormDialog (edit mode):
  const blocked = descendantsOf(department.id, allDepartments);
  const parentOptions = allDepartments
    .filter(d => !blocked.has(d.id))
    .map(d => ({ id: d.id, label: d.name }));
  ```

- **Rationale**: Single readable pass; O(N · depth) worst case, which is fine at typical
  hierarchy depths (≤5). Avoids the alternative (walking ancestors of every candidate),
  which is also O(N · depth) but harder to reason about for empty / null parents.
- **Alternatives considered**:
  - *Recursive descent from the current dept's id*: equivalent in cost; more code; risks stack
    overflow for adversarial / cyclic data (M005 server enforces no cycles, but defensive
    iterative is simpler).
  - *Server-side filter*: would require a new endpoint; rejected (Principle III).
- **Implications**: T007 task description updated to specify this algorithm. Done.

## R18 — Loading skeleton for the Position list (C2, MEDIUM)

- **Decision**: When `isLoading && !data.length`, render 3 group-header skeletons and 3
  row skeletons per group using the existing shadcn `<Skeleton>` primitive. Match approximate
  heights (group header `h-10`, row `h-12`).
- **Rationale**: The cross-cutting AC requires skeleton loaders. `<details>/<summary>` has
  no native loading state. Using shadcn `<Skeleton>` keeps the visual language consistent
  with `DataTable`'s rows.
- **Alternatives considered**:
  - *Spinner overlay*: violates the explicit AC ("no spinner overlays").
  - *Empty-with-message during load*: looks like an empty state — confusing.
- **Implications**: T021 task description updated. Done.

## R19 — Sidebar icon assignments (A1, MEDIUM)

- **Decision**: `Building2` for Departments, `IdCard` for Positions (lucide-react).
- **Rationale**: `Building2` is a strong corporate-structure metaphor and not used elsewhere.
  `IdCard` evokes a job role / position without conflicting with the Recruitment link's
  `Briefcase` (which is the only currently used job-related icon). Both are present in
  `lucide-react`.
- **Alternatives considered**: `Network`, `Sitemap` (not in lucide), `BadgeCheck`,
  `UserSquare` — rejected for either ambiguity or absence from the icon set.
- **Implications**: T025 locked to these specific picks. Done.

## R20 — Position name uniqueness within department (U2, LOW)

- **Decision**: Verify during T014 by reading
  `apps/api/src/position/position.service.ts.create()`. If no uniqueness check exists,
  document it as a known limitation in the spec's Log; do not add a frontend-side check.
- **Rationale**: M005 owns the rule. Adding a frontend pre-check creates a divergent
  source of truth that drifts over time.
- **Alternatives considered**: Frontend pre-check via list filter — rejected as above.
- **Implications**: T014 description updated. Done.

## Open items resolved

All `NEEDS CLARIFICATION` markers from the spec and the plan template, plus all findings
from `/speckit-analyze`, are resolved above (R1–R20). No items remain open before
implementation.
