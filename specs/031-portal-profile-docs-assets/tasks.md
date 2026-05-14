# Tasks: M031 — Portal Profile, Documents & Assets

**Input**: Design documents from `/specs/031-portal-profile-docs-assets/`
**Branch**: `031-portal-profile-docs-assets`
**Status**: Majority of frontend pre-built (M029 session). Remaining work: avatar validation, asset condition i18n, entire Jira page, and `jira_enabled` conditional nav.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to
- `[X]` = already complete; `[ ]` = still needs implementation

---

## Phase 1: Setup (Type + Backend Change)

**Purpose**: Add `jira_enabled` to the public settings type and API response so the portal nav can conditionally show the Jira tab. Must complete before Phase 6 (Jira nav wiring).

- [X] T001 [P] Add `jira_enabled: boolean` to `PublicSettingsResource` in `packages/types/src/setting.ts` — append after `primary_color`: `jira_enabled: boolean;`
- [X] T002 [P] Update `getPublic()` in `apps/api/src/setting/setting.service.ts` — add `'jira_api_token'` to the `key: { in: [...] }` query array; return `jira_enabled: !!(map.get('jira_api_token'))` in the returned object

---

## Phase 2: Foundational (i18n Keys)

**Purpose**: Add all missing translation keys before components that use them are built or fixed. All tasks in this phase are parallel (different sections of the same JSON files).

- [X] T003 [P] Add `portalProfile.avatar.invalidType` ("Only JPG or PNG files are allowed") and `portalProfile.avatar.tooLarge` ("File exceeds 2MB limit") to `apps/web/messages/en.json` under the existing `portalProfile` object as a new `"avatar": { ... }` sub-object
- [X] T004 [P] Add same two keys in Arabic to `apps/web/messages/ar.json`: `avatar.invalidType` = "يُسمح فقط بملفات JPG وPNG"، `avatar.tooLarge` = "حجم الملف يتجاوز 2 ميغابايت"
- [X] T005 [P] Add `portalAssets.condition` sub-object to `apps/web/messages/en.json`: `{ "new_condition": "New", "good": "Good", "fair": "Fair", "poor": "Poor" }`; also add `"portal": { "nav": { "jira": "Tasks" } }` entry (merge with existing `portal.nav` object)
- [X] T006 [P] Add same keys in Arabic to `apps/web/messages/ar.json`: `condition.new_condition` = "جديد", `condition.good` = "جيد", `condition.fair` = "مقبول", `condition.poor` = "رديء"; `portal.nav.jira` = "المهام"
- [X] T007 [P] Add full `portalJira` namespace to `apps/web/messages/en.json`: `{ "title": "My Tasks", "noIssues": "No tasks assigned to you", "loading": "Loading tasks...", "columns": { "title": "Title", "status": "Status", "priority": "Priority", "dueDate": "Due Date" }, "priority": { "Highest": "Highest", "High": "High", "Medium": "Medium", "Low": "Low", "Lowest": "Lowest" }, "status": { "to_do": "To Do", "in_progress": "In Progress", "done": "Done" }, "drawer": { "description": "Description", "transitions": "Move to", "comments": "Comments", "noDescription": "No description", "noComments": "No comments yet", "noTransitions": "No available transitions", "close": "Close" }, "overdue": "Overdue" }`
- [X] T008 [P] Add same `portalJira` keys in Arabic to `apps/web/messages/ar.json`: `title` = "مهامي", `noIssues` = "لا توجد مهام مسندة إليك", `loading` = "جار تحميل المهام...", `columns.title` = "العنوان", `columns.status` = "الحالة", `columns.priority` = "الأولوية", `columns.dueDate` = "تاريخ الاستحقاق", `priority.Highest` = "أعلى", `priority.High` = "عالٍ", `priority.Medium` = "متوسط", `priority.Low` = "منخفض", `priority.Lowest` = "أدنى", `status.to_do` = "قيد الانتظار", `status.in_progress` = "قيد التنفيذ", `status.done` = "مكتمل", `drawer.description` = "الوصف", `drawer.transitions` = "نقل إلى", `drawer.comments` = "التعليقات", `drawer.noDescription` = "لا يوجد وصف", `drawer.noComments` = "لا توجد تعليقات بعد", `drawer.noTransitions` = "لا تتوفر تحولات", `drawer.close` = "إغلاق", `overdue` = "متأخر"

---

## Phase 3: User Story 1 — Profile Fixes (Priority: P1)

**Goal**: Employee avatar upload validates type/size client-side with inline error; change-password fields have show/hide toggle.

**Independent Test**: On `/portal/profile`, attempt to upload a non-image file → inline error (no upload). Attempt a 3MB PNG → inline error (no upload). Upload valid 1MB JPG → avatar updates. Click eye icon on "New Password" field → characters become visible.

- [X] T009 [US1] Fix `AvatarUpload.tsx` — in `handleFile`: before calling `upload.mutate`, add type check `!['image/jpeg','image/png'].includes(file.type)` → set `errorMsg` state to `t('avatar.invalidType')`; add size check `file.size > 2_097_152` → set `errorMsg` to `t('avatar.tooLarge')`; clear `errorMsg` on valid file; render `{errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}` below the upload button; also change `accept` attribute from `"image/jpeg,image/png,image/webp"` to `"image/jpeg,image/png"`; file: `apps/web/components/portal/profile/AvatarUpload.tsx`
- [X] T010 [US1] Add show/hide toggle to each password field in change-password section of `apps/web/components/portal/profile/PortalProfileForm.tsx` — add `const [showCurrent, setShowCurrent] = useState(false)` (and same for `showNew`, `showConfirm`); wrap each password `<Input>` in `<div className="relative">`, add `<button type="button" className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setShowX(p => !p)}><Eye/EyeOff h-4 w-4></button>`; change `type="password"` to `type={showX ? 'text' : 'password'}`; import `Eye, EyeOff` from `lucide-react`

---

## Phase 4: User Story 2 — Documents (Priority: P2)

**Goal**: Employee can view and download assigned documents.

**Status**: ✅ Complete — `PortalDocumentList.tsx` already built with table layout, download links, empty state, and loading state. All hooks and API client are in place. No tasks needed.

**Checkpoint**: Navigate to `/portal/documents` — documents load in a table with download buttons; clicking download initiates file download.

---

## Phase 5: User Story 3 — Assets (Priority: P3)

**Goal**: Employee sees assigned assets with translated condition badges.

**Independent Test**: On `/portal/assets`, condition badge for a `good` asset shows "Good" (not raw "good"); `new_condition` shows "New"; `poor` shows "Poor" (in English and Arabic).

- [X] T011 [US3] Translate condition badge label in `apps/web/components/portal/assets/PortalAssetList.tsx` — replace `{asset.condition}` with `{t(\`condition.${asset.condition}\`)}` using the `portalAssets` namespace (already used in the component)

---

## Phase 6: User Story 4 — Jira Tasks Page (Priority: P4)

**Goal**: When Jira is configured, employee sees assigned tasks in a table; tapping a row opens a detail drawer with transitions.

**Independent Test**: With `jira_api_token` set in admin settings, navigate to `/portal/jira` — task table loads; click a row → drawer opens with description and transition buttons; click a transition → status badge updates in the table. When `jira_api_token` unset, `/portal/jira` nav item is absent from sidebar.

### Infrastructure (run in parallel)

- [X] T012 [P] [US4] Create `apps/web/lib/api/portal/jira.ts` — export three functions: `portalListJiraIssues(params?: { limit?: number; page_token?: string })` calling `apiFetch<{ status: boolean; data: JiraTaskListItem[]; meta: JiraTaskListMeta }>('/employee/jira/tasks?' + qs)`; `portalGetJiraIssue(issueKey: string)` calling `apiFetch<ApiResponse<JiraTaskDetail>>('/employee/jira/tasks/' + issueKey)`; `portalJiraTransition(issueKey: string, transitionId: string)` calling `apiFetch<ApiResponse<{ issue_key: string; transition_id: string }>>('/employee/jira/tasks/' + issueKey + '/status', { method: 'PATCH', body: JSON.stringify({ transition_id: transitionId }) })`; import types from `@hrm/types`
- [X] T013 [P] [US4] Create `apps/web/lib/hooks/portal/usePortalJira.ts` — three exports: `usePortalJiraIssues(params?)` as `useQuery({ queryKey: ['portal', 'jira', 'tasks', params], queryFn: () => portalListJiraIssues(params) })`; `usePortalJiraIssue(issueKey: string)` as `useQuery({ queryKey: ['portal', 'jira', 'tasks', issueKey], queryFn: () => portalGetJiraIssue(issueKey), enabled: !!issueKey })`; `usePortalJiraTransition()` as `useMutation({ mutationFn: ..., onSuccess: () => queryClient.invalidateQueries({ queryKey: ['portal', 'jira', 'tasks'] }) })`; mark `'use client'` at top

### Badge Components (run in parallel)

- [X] T014 [P] [US4] Create `apps/web/components/portal/jira/JiraStatusBadge.tsx` — accept `status: { name: string; category: string }` prop; map category to variant: `to_do → 'secondary'`, `in_progress → 'default'`, `done → 'outline'`; render `<Badge variant={...}>{status.name}</Badge>`; use `useTranslations('portalJira')` and display `t(\`status.${status.category}\`) || status.name` as fallback
- [X] T015 [P] [US4] Create `apps/web/components/portal/jira/JiraPriorityBadge.tsx` — accept `priority: { name: string } | null` prop; if null render dash; map name to variant: `'Highest'|'High' → 'destructive'`, `'Medium' → 'outline'`, `'Low'|'Lowest' → 'secondary'`, unknown → `'secondary'`; render `<Badge variant={...}>{t(\`priority.${priority.name}\`) || priority.name}</Badge>` using `useTranslations('portalJira')`

### Table + Drawer

- [X] T016 [US4] Build `apps/web/components/portal/jira/JiraTaskTable.tsx` — `'use client'`; local state `selectedKey: string | null`; call `usePortalJiraIssues({ limit: 20 })`; render loading spinner (role="status") while loading; render empty state `{t('noIssues')}` when `data.data.length === 0`; render `<table>` (or TanStack Table pattern) with 4 columns: summary (truncated at `max-w-xs truncate`), `<JiraStatusBadge>`, `<JiraPriorityBadge>`, due date (`formatDate(due_date, locale)` — render in `text-destructive` if due date is past); each `<tr>` has `onClick={() => setSelectedKey(issue.issue_key)} className="cursor-pointer hover:bg-muted/40"`; show "Load more" button when `meta.next_page_token` is non-null; render `<JiraTaskDrawer issueKey={selectedKey} onClose={() => setSelectedKey(null)} />` below table
- [X] T017 [US4] Build `apps/web/components/portal/jira/JiraTaskDrawer.tsx` — `'use client'`; props: `{ issueKey: string | null; onClose: () => void }`; call `usePortalJiraIssue(issueKey ?? '')` (enabled only when `!!issueKey`); call `usePortalJiraTransition()`; render shadcn `<Sheet open={!!issueKey} onOpenChange={(open) => !open && onClose()}`; `<SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">`; show loading spinner while fetching detail; display: issue summary as `<h2>`, status badge, description (or `t('drawer.noDescription')`), section heading `t('drawer.transitions')` with one `<Button variant="outline" size="sm">` per available transition (calls `transition.mutate({ issueKey, transitionId: tr.id })` then `onClose()`), section heading `t('drawer.comments')` with `t('drawer.noComments')` if empty; `<SheetClose>` button with `t('drawer.close')` label

### Page + Nav Wiring

- [X] T018 [US4] Create `apps/web/app/[locale]/portal/(portal)/jira/page.tsx` — RSC; `generateMetadata` calls `getTranslations('portalJira')` and returns `{ title: t('title') }`; default export renders `<JiraTaskTable />`
- [X] T019 [US4] Add Jira nav item to `apps/web/components/portal/layout/portalNavItems.ts` — import `ClipboardList` from `lucide-react`; extend `PortalNavItem` href union with `'/portal/jira'`; extend labelKey union with `'jira'`; export new `PORTAL_JIRA_NAV_ITEM = { href: '/portal/jira', labelKey: 'jira', icon: ClipboardList }` constant (do NOT add it to the `PORTAL_NAV_ITEMS` array — the sidebar will conditionally insert it)
- [X] T020 [US4] Update `apps/web/app/[locale]/portal/(portal)/layout.tsx` — add a second server-side fetch using `serverApiFetch<ApiResponse<PublicSettingsResource>>('/settings/public', {}, locale)` wrapped in try/catch (default to `jiraEnabled: false` on error); pass `jiraEnabled={publicSettings?.jira_enabled ?? false}` to `<PortalShellClient>`
- [X] T021 [US4] Update `apps/web/components/portal/layout/PortalShellClient.tsx` — add `jiraEnabled: boolean` to `PortalShellClientProps`; pass it as a prop to `<PortalSidebar jiraEnabled={jiraEnabled} />`
- [X] T022 [US4] Update `apps/web/components/portal/layout/PortalSidebar.tsx` — add `jiraEnabled?: boolean` to `PortalSidebarProps`; build the nav item array dynamically: `const navItems = jiraEnabled ? [...PORTAL_NAV_ITEMS, PORTAL_JIRA_NAV_ITEM] : PORTAL_NAV_ITEMS`; import `PORTAL_JIRA_NAV_ITEM` from `./portalNavItems`; map over `navItems` (same render loop as before)

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T023 [P] Verify all touch targets ≥ 44px in `AvatarUpload.tsx` (96px circle ✓), `PortalProfileForm.tsx` (password show/hide buttons: ensure `min-h-11` or `h-11`), and `JiraTaskDrawer.tsx` (transition buttons: `size="sm"` is 36px — use `size="default"` for 40px or add `min-h-11`)
- [X] T024 [P] Verify RTL in new components: `AvatarUpload.tsx` error message `text-center`; `PortalProfileForm.tsx` toggle buttons use `end-3` (not `right-3`) and `me-2` (not `mr-2`); `JiraTaskTable.tsx` columns use `text-start`; `JiraTaskDrawer.tsx` `side="end"` (RTL-aware) vs `side="right"` — check `SheetContent` supports `side="end"` in this shadcn version; `JiraPriorityBadge.tsx` and `JiraStatusBadge.tsx` have no physical CSS
- [X] T025 Update `docs/STATUS.md` — change M031 from `not-started` to `complete`, set completed date to 2026-05-12, update Employee Portal summary row counts

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (T001–T002): Backend type + API — independent, run first
Phase 2 (T003–T008): i18n keys — independent; T009/T010 i18n from Phase 2 covers portal.nav.jira
Phase 3 (T009–T010): Profile fixes — requires T003–T004 (i18n keys)
Phase 4: Already complete
Phase 5 (T011): Asset fix — requires T005–T006 (condition i18n keys)
Phase 6 (T012–T022): Jira — requires T001 (type), T007–T008 (portalJira i18n), T005–T006 (portal.nav.jira)
Phase 7 (T023–T025): Polish — after all above
```

### Parallel Opportunities

```
# Phase 1 — run together:
T001  packages/types/src/setting.ts
T002  apps/api/src/setting/setting.service.ts

# Phase 2 — run all together (different JSON sections, non-overlapping):
T003  en.json (portalProfile.avatar.*)
T004  ar.json (portalProfile.avatar.*)
T005  en.json (portalAssets.condition.* + portal.nav.jira)
T006  ar.json (portalAssets.condition.* + portal.nav.jira)
T007  en.json (portalJira.*)
T008  ar.json (portalJira.*)

# Phase 3 — run together:
T009  AvatarUpload.tsx
T010  PortalProfileForm.tsx

# Phase 6 setup — run together:
T012  lib/api/portal/jira.ts
T013  lib/hooks/portal/usePortalJira.ts
T014  components/portal/jira/JiraStatusBadge.tsx
T015  components/portal/jira/JiraPriorityBadge.tsx

# Phase 6 nav — sequential (each depends on previous):
T016 → T017 (table uses drawer)
T018 (page, independent)
T019 → T020 → T021 → T022 (nav wiring chain)
```

---

## Implementation Strategy

### MVP (must-have)

Profile gaps (T009, T010) + Asset condition translation (T011) + all i18n keys (T003–T008).

These fix spec violations in already-built components. Build these first.

### Full Feature

Jira page (T012–T022) — adds an entirely new page. Safe to develop in isolation since the nav item is conditionally hidden when `jira_api_token` is not configured.

### Validation

Run after all tasks:
- `pnpm tsc --noEmit` (from `apps/web/`) — zero errors
- Upload non-PNG to avatar → inline error, no network request
- Upload 3MB PNG → inline error, no network request
- Upload valid 1MB JPG → avatar updates
- Asset page → condition badges show translated text ("New", "Good", not "new_condition", "good")
- Configure Jira in admin settings → refresh portal → Tasks nav item appears
- Navigate to `/portal/jira` → table loads, row click opens drawer
- Remove Jira config → Tasks nav item disappears
- Switch to Arabic → all new strings render in Arabic, RTL correct
