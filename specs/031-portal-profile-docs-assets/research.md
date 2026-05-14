# Research: M031 — Portal Profile, Documents & Assets

## Codebase Audit — What Already Exists

### Decision: Most M031 frontend is pre-built
**Rationale:** During M029/M030 sessions, the following files were created and are complete:
- `apps/web/lib/api/portal/profile.ts` — all 4 functions: `portalGetMe`, `portalUpdateMe`, `portalChangePassword`, `portalUploadAvatar`
- `apps/web/lib/api/portal/documents.ts` — `portalListMyDocuments`, `portalGetDocument`, `portalGetDocumentDownloadUrl`
- `apps/web/lib/api/portal/assets.ts` — `portalListMyAssets`
- `apps/web/lib/hooks/portal/usePortalProfile.ts` — `usePortalProfile`, `usePortalUpdateProfile`, `usePortalChangePassword`, `usePortalUploadAvatar`
- `apps/web/lib/hooks/portal/usePortalDocuments.ts` — `usePortalMyDocuments`, `usePortalDocument`
- `apps/web/lib/hooks/portal/usePortalAssets.ts` — `usePortalMyAssets`
- `apps/web/app/[locale]/portal/(portal)/profile/page.tsx` — complete RSC wrapper
- `apps/web/app/[locale]/portal/(portal)/documents/page.tsx` — complete RSC wrapper
- `apps/web/app/[locale]/portal/(portal)/assets/page.tsx` — complete RSC wrapper
- `apps/web/components/portal/profile/PortalProfileForm.tsx` — full profile page with avatar, edit form, read-only section, change-password form
- `apps/web/components/portal/profile/AvatarUpload.tsx` — avatar with camera overlay and file picker
- `apps/web/components/portal/documents/PortalDocumentList.tsx` — document table with download
- `apps/web/components/portal/assets/PortalAssetList.tsx` — asset cards with condition badges

**i18n keys** for `portalProfile`, `portalDocuments`, `portalAssets` all present in both `en.json` and `ar.json`.

**Backend: `PATCH /employee/profile/password`** — fully implemented in `apps/api/src/profile/profile.controller.ts` + `profile.service.ts`. `ChangePasswordDto` and `ChangePasswordSchema` exist in `@hrm/dto`.

### Gaps Found (work remaining)

#### 1. AvatarUpload — missing client-side validation
**Decision:** Add type/size check in `handleFile` before calling `upload.mutate()`. Show inline error text below the avatar rather than a toast (spec says "do NOT call the server", inline error).
**Fields to add:** `invalidType` and `tooLarge` keys to `portalProfile.avatar.*` in both JSON files.

#### 2. PortalAssetList — condition badge shows raw string
**Decision:** Map `asset.condition` through `t('condition.X')` using the `portalAssets.condition.*` sub-namespace. Add `condition.new`, `condition.good`, `condition.fair`, `condition.poor` (note: backend enum is `new_condition`, `good`, `fair`, `poor` — key names must match).

#### 3. Jira page — entirely unbuilt
**Decision:** Build from scratch. Four components needed: `JiraTaskTable`, `JiraTaskDrawer`, `JiraStatusBadge`, `JiraPriorityBadge`.

#### 4. Jira API path correction
**Spec says**: `/employee/jira/issues`, `POST /:id/transition`
**Reality (from `jira-employee.controller.ts`):**
- `GET /employee/jira/tasks`
- `GET /employee/jira/tasks/:issueKey`
- `PATCH /employee/jira/tasks/:issueKey/status` (body: `{ transition_id }`)
**Decision:** Build `lib/api/portal/jira.ts` using the actual backend routes, not the spec routes.

#### 5. Jira pagination — cursor-based, not page-number
**Decision:** Backend returns `{ data: JiraTaskListItem[], meta: { limit, next_page_token } }`. The frontend list will load the first page (limit 20) and show a "Load more" button when `next_page_token` is non-null.

#### 6. `jira_enabled` flag
**Problem:** `PublicSettingsResource` in `packages/types/src/setting.ts` does not include `jira_enabled`. The portal nav has no mechanism to conditionally show/hide the Jira link.
**Decision:** Add `jira_enabled: boolean` to `PublicSettingsResource` type AND update backend `getPublic()` to include it (checking whether `jira_api_token` setting row exists and is non-null). Fetch public settings server-side in the portal layout and pass to `PortalShellClient` → `portalNavItems` conditional rendering.
**Alternatives considered:**
- Separate `GET /employee/settings/public` endpoint — overkill, the existing `/settings/public` endpoint is already unauthenticated and available from the portal.
- Feature flag in env var — violates CLAUDE.md "no feature flags".
- Always show Jira tab and show empty state when unconfigured — bad UX; spec says "completely hidden".

#### 7. Portal nav — Jira item missing
**Decision:** Add `/portal/jira` entry to `PORTAL_NAV_ITEMS` with `Kanban` icon (from lucide-react). The nav must render conditionally: only include the Jira item when `jira_enabled === true` from public settings.

#### 8. i18n — missing keys
- `portalProfile.avatar.invalidType` and `portalProfile.avatar.tooLarge` — add to both JSON files
- `portalAssets.condition.new_condition`, `condition.good`, `condition.fair`, `condition.poor` — add to both JSON files
- `portalJira.*` — entire namespace missing, add all keys (see spec)

## Technology Decisions

### Jira task drawer — Sheet vs Dialog
**Decision:** Use shadcn `Sheet` (side panel) for the task drawer. It matches the "right-side drawer" spec requirement and is already available in the project's shadcn installation.
**Alternatives considered:** `Dialog` — modal, blocks background, not a drawer pattern.

### Jira description rendering
**Decision:** Plain text only. The `JiraTaskDetail.description` field is a plain string (the backend flattens ADF to text). No markdown rendering needed in this release per spec.

### Show/hide password toggle
**Decision:** The `PortalProfileForm.tsx` change-password section already uses `type="password"` inputs but does NOT have a show/hide toggle. The spec requires one. Implement using local `useState` per field to toggle between `type="password"` and `type="text"`, with an `Eye`/`EyeOff` lucide icon button inside the input.

### Avatar accept attribute
**Current code:** `accept="image/jpeg,image/png,image/webp"` — includes webp which spec does not allow.
**Decision:** Change to `accept="image/jpeg,image/png"` to match spec.
