# Quickstart — M24 Asset & Document Pages

Manual smoke-test script for verifying M024 in a local dev environment. Run after `pnpm dev` (root) with both `apps/api` (port 3001) and `apps/web` (port 3000) up. Sign in as a seeded admin who carries the full `assets.*` and `documents.*` permission set.

> **Bilingual sweep is mandatory** — every section below MUST be repeated under `/en/` and `/ar/` per Constitution Principle VI. Mark both checkboxes.

---

## 0. Pre-flight

- [ ] `pnpm dev` — both apps running, no console errors
- [ ] Database has at least 5 employees (so `EmployeeSelect` typeaheads aren't trivially empty)
- [ ] `apps/web/messages/en.json` and `apps/web/messages/ar.json` both contain the full `assets.*` and `documents.*` namespaces (key parity)
- [ ] Sign in at `/en/login` → land on `/en/`
- [ ] Repeat for `/ar/login` → `/ar/`

## 1. Asset list

`/en/assets` (then `/ar/assets`):

- [ ] Page loads with the asset list, pagination footer, search input, and three filter dropdowns (Category, Status, Condition)
- [ ] Header shows "Add Asset" button (only if `assets.create`)
- [ ] Search "MacBook" — list filters to matches on `name` OR `serial_number` (debounced)
- [ ] Set Status filter to "Assigned" — list narrows; URL search params reflect `?status=assigned`
- [ ] Click a column header (Name) — sort cycles `asc → desc → none`; URL `?sort_by=name&sort_order=asc`
- [ ] Page 2 — `?page=2`; refresh page; filters and pagination persist
- [ ] **Mobile**: open at 375 px (DevTools) — table swaps to a vertical card list; filters stack; "Add Asset" becomes a sticky bottom button
- [ ] **Arabic**: column order mirrors RTL; status badges still readable; search input has `dir="auto"`

## 2. Asset create

`/en/assets/new`:

- [ ] Form renders with required-field markers (Name, Serial Number, Category)
- [ ] Submit empty — Zod validation surfaces field-level errors via `setError`
- [ ] Fill: Name "Logitech MX Master 3", Serial "MX-2024-001", Category "Mouse", Condition "good"; submit
- [ ] Toast (Arabic in `/ar/`) confirms creation; redirect to `/en/assets/<new-id>`
- [ ] **Mobile**: form fields stack 1-column; submit button is sticky at bottom

## 3. Asset detail / edit / delete / assign / return

On `/en/assets/<id>`:

- [ ] Header shows name, asset_id (`AST000001`), status badge, condition badge
- [ ] Details grid populated; assignment section shows current assignee or "Unassigned"
- [ ] **Assign**: click "Assign" → dialog opens → type employee name → select → confirm → asset status flips to `assigned`; assignee summary appears
- [ ] **Return**: with assigned asset, click "Return" → confirmation shows assignee's name → confirm → status flips back to `available`
- [ ] **Edit**: click "Edit" → `/en/assets/<id>/edit` → form prefilled → change purchase_cost → submit → returns to detail with updated value
- [ ] **Delete**: click "Delete" → ConfirmDialog → confirm → list refreshes; `assets.delete` permission gates the action; only enabled for `available` or `retired`
- [ ] **Mobile**: detail page primary action lives in a sticky bottom action bar; Edit / Delete in a kebab menu
- [ ] **Arabic**: all toasts, dialog copy, validation errors render in Arabic

## 4. Documents — folder tree

`/en/documents` (then `/ar/documents`):

- [ ] Folder tree visible in the sidebar; root-level folders render in alphabetical order
- [ ] Trash pseudo-folder pinned at the bottom with a separator above it and a `Trash2` icon
- [ ] Expand a folder — children render instantly (eager fetch, no spinner per click)
- [ ] Click a folder — document list filters to that folder; URL `?folder_id=<uuid>`
- [ ] **New Folder** — click → dialog → enter name "Test Folder" → submit (with optional Parent Folder select) → tree refreshes; new folder appears
- [ ] **Rename** (context menu) — change name → tree updates with no flicker
- [ ] **Delete** — only succeeds when folder is empty; non-empty triggers 409 with the localized "Folder is not empty" message
- [ ] **Mobile**: tree replaced by a button "Documents › <selected folder>"; click opens a `Sheet` drawer (slides from start side); selecting a folder closes the drawer
- [ ] **Arabic**: drawer slides from the **right** side; tree indent direction mirrors

## 5. Documents — upload

In the documents page (any folder selected):

- [ ] Click "Upload Document" → dialog opens
- [ ] Drag a 2 MB PDF into the dropzone — file appears in the queue with size + filename
- [ ] Click "Choose Files" → pick three more files (one PDF, one DOCX, one too-large 25 MB) → 25 MB file shows inline error "Maximum file size: 20MB"
- [ ] Pick an unsupported `.exe` → inline error "Allowed types: PDF, DOC, …"
- [ ] Set common metadata: Folder = "Test Folder"; Assigned To = (optional)
- [ ] Click "Upload" — per-file progress bars increment; on success rows turn green and disappear after a short delay
- [ ] Toast confirms; document list refreshes; folder document count increments in the tree
- [ ] **Mobile**: dropzone label says "Tap to choose files"; drag events do not register on touch — file picker opens directly
- [ ] **Arabic**: upload dialog labels, progress bar percentage, error messages all in Arabic

## 6. Documents — list, view toggle, actions

- [ ] **Grid view** — default at ≥ 768 px; cards show file-type icon (`getMimeIcon`), title, size, created date, assignee, action menu
- [ ] Toggle to **List view** — `DataTable` renders; preference persists across reloads (localStorage `documents.viewMode`)
- [ ] **Download** — click the Download action on any document → browser-native download dialog opens; cookie sent automatically; no JS Blob allocated; check Network tab for direct streaming response
- [ ] **Edit** — open metadata edit dialog; change description; save; row updates
- [ ] **Assign** — open AssignDocumentDialog → pick an employee → assignee column updates
- [ ] **Soft-delete** — row disappears from active view; tree document count decrements; toast confirms

## 7. Documents — Trash

- [ ] Click the Trash pseudo-folder at the bottom of the tree
- [ ] List switches to trash mode: rows are visually muted; "Deleted on" timestamp visible; only the **Restore** action is available
- [ ] "New Folder" button is disabled
- [ ] Folder context menus on regular folders are disabled (or hidden) while Trash is selected
- [ ] Click **Restore** on a previously-soft-deleted document → row disappears from Trash → reappears in its original folder; tree count increments
- [ ] **Mobile**: drawer also pins Trash at the bottom; tap-to-select closes drawer; trash mode preserved

## 8. RTL & a11y sweep (Arabic locale only)

- [ ] No `ml-*` / `mr-*` / `pl-*` / `pr-*` in the rendered DOM (DevTools search) — only logical (`ms-*` / `me-*` / `ps-*` / `pe-*`)
- [ ] Sticky bottom action bar align-end in `rtl` (CTA on the start side per OS convention)
- [ ] Folder tree drawer slides from the **right**
- [ ] Status badges, table columns, dialog buttons all mirror correctly
- [ ] Tab order matches visual order (no out-of-order focus jumps)
- [ ] Each interactive element has a visible `:focus-visible` ring (`ring-2 ring-ring`)
- [ ] No text overflow / clipped controls at 375 px

## 9. i18n key parity

```bash
pnpm --filter web lint:i18n   # or whatever the project's parity script is named
# Should exit 0; if not, surface the missing keys and stop.
```

## 10. Network-tab spot checks

- [ ] `GET /admin/folders?include_descendants=true` is fired once on documents page mount (post-M11 extension); the returned payload is a flat list and the tree is built client-side (no follow-up fetches per expand)
- [ ] `GET /admin/documents?deleted_only=true&...` fires when Trash is selected; returned `data[*].deleted_at` is non-null (post-M11 extension)
- [ ] **Pre-extension fallback path** — if running before the M11 extension lands, expect a recursive folder-fetch pattern and `?include_deleted=true` for Trash; both must still produce a usable UI per the documented fallbacks

---

**Sign-off**: All checkboxes above must be ticked in BOTH `/en/` and `/ar/` before marking M024 complete in `docs/STATUS.md`.
