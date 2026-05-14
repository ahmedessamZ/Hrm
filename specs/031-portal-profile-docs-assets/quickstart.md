# Quickstart: M031 — Portal Profile, Documents & Assets

Integration scenarios for manual testing after implementation.

---

## Scenario 1 — View and Edit Profile

1. Log in as an employee.
2. Navigate to `/portal/profile`.
3. **Verify**: Avatar circle (96px) is displayed; camera overlay appears on hover.
4. **Verify**: Work info card shows name, email, department, position, join date.
5. **Verify**: Personal info form is pre-filled with current phone, personal_email, address, emergency contact.
6. Edit phone number. Click "Save Changes".
7. **Verify**: Toast shows "Profile updated". Refresh — new phone persists.
8. Clear phone field. Save. **Verify**: Toast shows saved. Phone shows "Not set" in read-only view.

---

## Scenario 2 — Avatar Upload

1. On profile page, click the avatar circle.
2. **Verify**: Native file picker opens, filtered to JPEG/PNG only.
3. Select a JPEG file larger than 2MB.
4. **Verify**: Inline error appears below the avatar ("File exceeds 2MB limit"). No API call made.
5. Select a `.gif` file.
6. **Verify**: Inline error appears ("Only JPG or PNG files are allowed"). No API call made.
7. Select a valid PNG under 2MB.
8. **Verify**: Upload spinner shows. On success, avatar updates immediately without page reload.

---

## Scenario 3 — Change Password

1. On profile page, scroll to "Change Password" section.
2. **Verify**: Section is visible (not collapsible in current implementation — the form is always shown).
3. Enter wrong current password. Click "Change Password".
4. **Verify**: Inline error on "Current Password" field. No toast.
5. Enter correct current password + new password + matching confirmation.
6. **Verify**: Toast "Password changed". All three fields cleared.
7. Enter correct current + new password + mismatched confirmation.
8. **Verify**: Zod validation error on confirmation field before any API call.

---

## Scenario 4 — View Documents

1. Navigate to `/portal/documents`.
2. **Verify**: Document list loads with file icon, name, folder, size, download button.
3. Click download button on any document.
4. **Verify**: File download begins (browser download or new tab).
5. No documents assigned: **Verify** empty state card is shown.

---

## Scenario 5 — View Assets

1. Navigate to `/portal/assets`.
2. **Verify**: Asset cards load with name, asset_id, category, and condition badge.
3. **Verify**: `new_condition` → green badge labelled "New"; `good` → neutral "Good"; `fair` → "Fair"; `poor` → red "Poor" (translated, not raw enum value).
4. **Verify**: `formatDate(assigned_at, locale)` used (not raw ISO string).
5. No assets: **Verify** empty state is shown.

---

## Scenario 6 — Jira Tasks Page (when jira_enabled = true)

1. Configure Jira credentials in admin settings (sets `jira_api_token`).
2. Navigate to `/portal/profile` (or any portal page).
3. **Verify**: "Tasks" (or "Jira") nav item appears in the sidebar.
4. Click the nav item → `/portal/jira`.
5. **Verify**: Table loads with columns: Title (truncated), Status badge, Priority badge, Due Date.
6. Overdue task: **Verify**: due date shown in red.
7. Click a table row.
8. **Verify**: Right-side drawer opens with description, available transitions, comments.
9. Click a transition button (e.g., "Start Progress").
10. **Verify**: Status updates optimistically in the list; API call fires in background.

---

## Scenario 7 — Jira Tab Hidden (when jira_enabled = false)

1. Ensure no `jira_api_token` is configured in admin settings.
2. Navigate to any portal page.
3. **Verify**: No Jira/Tasks nav item in the sidebar — it is completely absent, not disabled.

---

## Scenario 8 — Arabic RTL

1. Switch to Arabic locale (`/ar/portal/profile`).
2. **Verify**: All labels translate to Arabic.
3. **Verify**: Form layout is RTL — labels align right, inputs fill correctly.
4. **Verify**: No `ml-`/`mr-` CSS violations; logical properties only.
5. **Verify**: Avatar camera icon centered correctly.
6. **Verify**: Jira table columns align RTL; status/priority badges display Arabic text.
