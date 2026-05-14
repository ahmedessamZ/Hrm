# Phase 0 — Research: M24 Asset & Document Pages

This document captures the research undertaken during `/speckit-plan` to resolve unknowns surfaced by the spec's `Technical Context` and to reconcile the ratified clarifications against the actually-shipped M10 / M11 backends.

The format is one decision per finding: **Decision → Rationale → Alternatives considered**.

---

## 1. M11 `GET /admin/folders` does not return the full folder tree

**Decision**: Extend M11's `FolderQuerySchema` with a new `include_descendants?: boolean` flag (default `false`). When `true`, `FolderService.list()` skips the `parentId: query.parent_id ?? null` filter and returns every active folder. The frontend's `useFolderTree()` calls `GET /admin/folders?include_descendants=true` and assembles the nested `FolderNode[]` client-side via the pure helper `buildFolderTree(folders)`. **Until the extension ships in the M024 PR**, the fallback path issues a recursive on-mount fetch — one root call followed by one call per discovered folder — caching each result under `['folders', parentId]`.

**Rationale**: Q4 ratified eager full-tree fetch in a single call as the canonical UX (instant expand/collapse, no per-node flicker, no breadcrumbs computed from N requests). Inspection of the shipped service revealed the API does not yet support that shape — the `where` clause is `{ deletedAt: null, parentId: query.parent_id ?? null }`, so omitting `parent_id` returns only root-level folders. The minimal additive change is a single optional flag that preserves all existing behavior. Recording this as a spec follow-up Q/A (per Constitution Principle II) preserves traceability for reviewers.

**Alternatives considered**:

- **Lazy load on expand** (revisit Q4): Rejected. Q4 specifically chose eager because admin folder hierarchies are small and the latency saving is dwarfed by the UX cost. Retreating to lazy would require re-opening the clarification.
- **Recursive client-side fetch only**: Rejected as a permanent solution. The N-call pattern works but is wasteful and degrades on deep trees. Acceptable as a short-lived fallback but not as the contract.
- **Add a brand-new `/admin/folders/tree` endpoint**: Rejected as over-engineered. A query flag on the existing endpoint preserves a single canonical list endpoint and matches the project's flat-API style.

---

## 2. M11 `DocumentQuerySchema.include_deleted` returns active + deleted, not deleted-only

**Decision**: Extend M11's `DocumentQuerySchema` with a new `deleted_only?: boolean` flag (default `false`). When `true`, `DocumentService.buildAdminWhere()` replaces the default `deletedAt: null` filter with `deletedAt: { not: null }`. A `.refine(...)` on the schema rejects the combination `deleted_only=true` AND `include_deleted=true` with a 422 (mutual exclusion). The Trash pseudo-folder fires `GET /admin/documents?deleted_only=true&page=…&per_page=…`. **Until the extension ships in the M024 PR**, the fallback uses `?include_deleted=true` followed by client-side `Array.filter(d => d.deleted_at !== null)`; pagination in the fallback is approximate and the Trash AC carries an explicit "until M11 extension lands" footnote.

**Rationale**: Q3 ratified Trash as the only place soft-deleted documents are visible — deleted docs must NEVER bleed into regular folder views. The shipped `include_deleted=true` flag returns BOTH active and deleted, which would (a) mix both groups in one paginated list, (b) make server-side pagination of "trash only" impossible. The minimal additive change is a separate `deleted_only` flag with a mutual-exclusion guard so existing callers of `include_deleted=true` see no behavior change.

**Alternatives considered**:

- **Repurpose `include_deleted` as a tri-state (`'none' | 'mixed' | 'only'`)**: Rejected. Breaks the boolean contract and would be a behavior change for existing callers (today `include_deleted=true` means "active + deleted"). A separate flag is clearer and safer.
- **Separate `/admin/documents/trash` endpoint**: Rejected. The list endpoint already supports filters (folder, assignee, file type) that the Trash view legitimately needs (e.g. "find a deleted PDF in HR Policies"). A flag on the same endpoint preserves filter parity for free.
- **Client-side filter only (no backend change)**: Rejected for v1 polish. Pagination is wrong (the page count includes active docs the user can't see). Acceptable only as a short-lived fallback.

---

## 3. Asset assignee field name (`assignee` vs `assigned_to`)

**Decision**: Use the published `@hrm/types` shape: `AdminAssetResource.assigned_to: AssigneeSummary | null`. Spec.md's response example used `assignee` for brevity; that example is illustrative, not normative.

**Rationale**: `@hrm/types` is the source of truth for API shapes (Constitution Principle IV). The shipped M10 serializer emits `assigned_to` and existing apps/web consumers (none yet, but pattern from M20 / M21) follow the published type. Aligning the spec's example would require a spec edit; flagging it here in research is sufficient since the contracts and components reference `@hrm/types` directly.

**Alternatives considered**:

- Update the spec example to `assigned_to`: Defer. The example is non-normative and the contracts will make the correct shape unambiguous for implementers.
- Re-export the field as `assignee` in the frontend: Rejected. Would break `@hrm/types` symmetry between API and web.

---

## 4. Multi-file upload with progress

**Decision**: Add a small `uploadWithProgress(url, formData, onProgress)` helper colocated in `apps/web/lib/api/dashboard/documents.ts`. It uses `XMLHttpRequest` (sets `xhr.upload.onprogress` to fire `transferred / total`) and returns a `Promise<DocumentResource>` resolved/rejected from `xhr.onload` / `xhr.onerror`. Same-origin httpOnly cookies are sent automatically (browser default for same-origin XHR with `withCredentials=false`). On transport failure, the helper rejects with an `ApiError` shaped identically to `apiFetch`, so `UploadDialog`'s error UI can use a single code path.

**Rationale**: `fetch()` in browsers does not support upload progress events (the `ReadableStream` request body API exists but is not a portable across Safari yet, and Chromium's behavior is gated on flags). XHR is the universally-supported way to surface byte-level progress. The 20 MB file ceiling and multi-file UX per the spec demand visible per-file progress; without it the user can't tell whether a large upload is hung.

**Alternatives considered**:

- **`fetch` with a streamed `Request` body** (using `ReadableStream`): Rejected for cross-browser reasons (Safari support uneven; needs HTTP/2 in some configurations).
- **No progress UI**: Rejected. The spec mandates per-file progress for the multi-file flow (`"Multi-file upload creates individual documents with progress indicators"`).
- **A 3rd-party library (e.g. `axios`, `tus-js-client`)**: Rejected. The XHR helper is ~30 lines; pulling in a new dep is over-engineered for the use case.

---

## 5. Folder tree drawer at < 768 px

**Decision**: Use shadcn `Sheet` (`side="start"` to flip with locale direction) wrapping the same `FolderTree` component used on desktop. The trigger is a button in the document list toolbar showing the currently-selected folder name (or the literal "Trash" when in trash mode) plus a chevron icon. Clicking a folder in the drawer closes the sheet automatically (`onSelect` calls `setOpen(false)`).

**Rationale**: Reuses the existing shadcn `Sheet` primitive (no new shadcn primitives required, per the structure decision) and the same `FolderTree` renderer (no logic duplication). `side="start"` uses logical CSS so the drawer slides from the left in `ltr` and from the right in `rtl` — matching Constitution Principle VI and the explicit "RTL: folder tree on right side in Arabic" AC.

**Alternatives considered**:

- **Dropdown menu of folder names**: Rejected. Loses the hierarchy; the original Q3 decision relies on a real tree for both desktop and mobile.
- **Bottom sheet (`side="bottom"`)**: Rejected. Tree depth + folder-name length make a bottom sheet awkwardly tall; a side sheet preserves the vertical scroll model.
- **Persistent tree in a collapsible panel**: Rejected. Eats too much horizontal space at 375 px; the document list itself becomes unusable.

---

## 6. Anchor-based document download

**Decision**: `getDownloadUrl(id)` returns a string `${API_BASE}/admin/documents/${id}/download`. `DocumentList`'s Download row action renders an `<a href={url} download rel="noopener">` element wrapped around the `Button` (or as a `<Button asChild>`). On click, the browser sends the auth cookie automatically (same-origin), the M11 endpoint streams `Content-Disposition: attachment; filename="<original_name>"`, and the file never enters JS memory.

**Rationale**: Q5 ratified this as the canonical download flow specifically to avoid Blob-in-memory for files up to 20 MB. The M11 endpoint already serves the correct `Content-Disposition` header (verified in `document.service.ts` and its unit tests). Using `<Button asChild><a ...></a></Button>` preserves the shadcn button styling without nesting an `<a>` inside a `<button>` (which would be invalid HTML).

**Alternatives considered**:

- See Q5 in `spec.md` Clarifications. All four alternatives (Blob fetch, `window.location.assign`, signed-URL POST) were considered there.

---

## 7. Permission keys

**Decision**: Mirror the API-side permission constants as a typed `PERMISSIONS` const in `specs/024-assets-docs-pages/contracts/permissions.ts` (and a runtime copy at `apps/web/lib/permissions.ts` for the components to import). The frontend never imports from `apps/api/src/`; the mirror is hand-written.

**Rationale**: M14 / M16 (RBAC, settings) seed the permission strings on the backend; the frontend uses them only as gating keys via `usePermission().can(...)`. Mirroring as a const keeps `usePermission` calls type-safe (`can(PERMISSIONS.ASSETS_VIEW)`) and prevents typos.

**Alternatives considered**:

- **Import from `@hrm/types`**: Considered. If a third module surfaces the same need, extract to `@hrm/types/permissions.ts`. Until then, hand-write to keep the package surface small.
- **String literals everywhere**: Rejected. Loses type-checking and surfaces typos at runtime instead of compile-time.

---

## 8. Visual conventions — V2 design system stays reference-only

**Decision**: M024 visual treatment matches the existing apps/web shadcn/ui modules (Employees, Attendance, Requests). No V2 patterns (`hero-band`, `toolbar-v2`, `chip-row`, `stat-tile-v2`) are adopted. Tailwind utilities resolve through the existing `globals.css` token set. The handoff bundle stays under `\\wsl.localhost\Ubuntu\home\andrewsameh\Hazem Team Projects\hrm` outside the repo (in user's Downloads folder); we do NOT copy it into `specs/024-assets-docs-pages/design/` since Q1 explicitly defers V2 application.

**Rationale**: Spec Q1 ratified Option B: match existing conventions. Bringing the bundle into the repo would create the appearance of an authoritative reference, contradicting the ratified decision.

**Alternatives considered**:

- **Copy the bundle into `specs/024-assets-docs-pages/design/`**: Rejected per Q1.
- **Adopt the V2 tokens via `globals.css`**: Rejected. Token migration is a platform-wide effort, not an M024 task.

---

## 9. Mobile responsive — full parity

**Decision**: Full mobile parity at 375 px per ratified Q2. Implementation follows the shipped patterns from M20 (`EmployeeCard.tsx` for the table → cards swap) and adds two new mobile-only patterns:
- **Sticky bottom action bar**: A Tailwind-styled `<div class="fixed bottom-0 inset-x-0 ...">` rendered conditionally at `< md` for asset detail / edit / form pages. Houses the primary CTA (Save / Assign / Return / Delete).
- **Folder tree drawer** (decision #5).

**Rationale**: Q2 mandates parity. Reusing the M20 mobile-card pattern keeps visual consistency across the dashboard and does not require new shadcn primitives.

**Alternatives considered**:

- **Reusable `MobileActionBar` shared component**: Considered. Defer until the third caller appears (rule of three from M21's planning).
- **Modal-only forms**: Rejected. Spec defines route pages for create/edit; mobile parity does not change the routing model.

---

## 10. Test budget — frontend-adapted Constitution V

**Decision**: Vitest + React Testing Library suite covering the seven cases listed in `plan.md` File Inventory → Tests. The two pure helpers (`buildFolderTree`, `getMimeIcon`) get full-branch coverage; UI components get focused branch tests on the high-value paths (mode switching, file-type validation, 422 error mapping). Cross-module M11 service tests follow Constitution V to the letter.

**Rationale**: Constitution V binds frontend to the same "unit-test every branching path" budget when the principle applies by analogy. Pure helpers are the highest-leverage place to apply the rule on the frontend; UI tests target the spots where spec ambiguity has historically been highest (mode-switching visibility, error display).

**Alternatives considered**:

- **Snapshot tests**: Rejected. Snapshot drift makes them low-signal.
- **Cypress / Playwright e2e**: Deferred to M32 per Constitution V.

---

## Summary of resolved unknowns

| # | Topic | Resolution |
|---|---|---|
| 1 | Folder tree fetch shape on M11 | Add `include_descendants` flag (cross-module M11 edit) + recursive fallback during transition |
| 2 | Trash filter on M11 | Add `deleted_only` flag with mutual-exclusion (cross-module M11 edit) + client-filter fallback |
| 3 | Asset assignee field name | Use `assigned_to` per `@hrm/types` |
| 4 | Upload progress mechanism | XHR-based `uploadWithProgress` helper |
| 5 | Mobile folder tree | shadcn `Sheet side="start"` |
| 6 | Document download | Anchor with `href` + `download` attribute (per ratified Q5) |
| 7 | Permission keys | Hand-mirrored `PERMISSIONS` const, frontend-only |
| 8 | V2 design system | Reference-only; not adopted (per ratified Q1) |
| 9 | Mobile responsive | Full parity at 375 px (per ratified Q2) |
| 10 | Test budget | Vitest + RTL for branching paths in helpers and UI components |

No NEEDS CLARIFICATION items remain. Phase 1 design proceeds.
