# M31 — Portal Profile, Documents & Assets

**Status:** `complete`
**Layer:** frontend
**Depends on:** M28, M04, M10, M11
**Required by:** _(none)_

---

## Spec

The employee portal profile, documents, and assets pages. The profile page allows employees to view their full profile information and edit limited personal fields (phone, email, address, emergency contact) with avatar upload. The documents page shows documents assigned to the employee (or shared with all) with download capability. The assets page shows a read-only list of assets currently assigned to the employee. All data comes from the V1 employee API endpoints built in M04 (Employee), M10 (Assets), and M11 (Documents). This is a PaaS module -- no plan gating, no feature flags.

---

## Scope

### In scope
- Profile page with editable and read-only sections
- AvatarUpload: circular 96px avatar with tap-to-replace functionality
- Editable fields: phone, personal_email, address, emergency_contact_name, emergency_contact_phone
- Read-only fields: employee_id, name, email, department, position, level, contract_type, joining date, status
- Documents page: list of assigned or shared documents with download
- Assets page: read-only list of assigned assets with condition badges
- API client functions for employee profile, documents, and assets endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all portal profile, documents, and assets UI text

### Out of scope
- Backend API endpoints (built in M04, M10, M11)
- HR admin profile management (dashboard module)
- Document upload by employees
- Asset return by employees (admin only)
- Profile photo cropping/editing (server center-crops to square automatically)
- Password reset via forgot-password flow (separate; Change Password section below handles in-app update)

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes employee API from M04, M10, and M11._

---

## API Endpoints (Consumed)

### Profile (from M04)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/profile` | View own full profile |
| PUT | `/api/v1/employee/profile` | Update limited personal fields |
| POST | `/api/v1/employee/profile/avatar` | Upload/replace profile avatar |
| PATCH | `/api/v1/employee/profile/password` | Change own password (new endpoint — see backend task F1 below) |

### Documents (from M11)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/documents` | List my assigned/shared documents |
| GET | `/api/v1/employee/documents/:id` | View document detail |
| GET | `/api/v1/employee/documents/:id/download` | Download document file |

### Assets (from M10)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/assets` | List my assigned assets |

---

## Resource Shapes (Expected from API)

### Employee Profile

```json
{
  "id": "uuid",
  "employee_id": "EMP005",
  "name": "Ahmed Essam",
  "email": "ahmed@company.com",
  "personal_email": "ahmed.personal@gmail.com",
  "phone": "+966501234567",
  "business_phone": "+966512345678",
  "date_of_birth": "1995-03-15",
  "gender": "male",
  "marital_status": "married",
  "national_id": "1234567890",
  "address": "123 King Fahd Road, Riyadh",
  "emergency_contact_name": "Sara Essam",
  "emergency_contact_phone": "+966509876543",
  "department": { "id": "uuid", "name": "Engineering" },
  "position": { "id": "uuid", "name": "Senior Developer" },
  "level": "senior",
  "contract_type": "full_time",
  "company_date_of_joining": "2023-01-15",
  "status": "active",
  "avatar_url": "https://...",
  "social_insurance_status": "enrolled",
  "social_insurance_number": "SI12345"
}
```

### Employee Document

```json
{
  "id": "uuid",
  "title": "Employment Contract",
  "description": "Your signed employment contract",
  "file": {
    "id": "uuid",
    "original_name": "contract.pdf",
    "mime_type": "application/pdf",
    "size": 245000
  },
  "created_at": "2024-01-15T10:00:00Z"
}
```

### Employee Asset

```json
{
  "id": "uuid",
  "name": "MacBook Pro 16\"",
  "serial_number": "C02ZX1234567",
  "category": "Laptop",
  "condition": "good",
  "assigned_at": "2024-07-01T10:00:00Z"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Profile | `app/[locale]/portal/(portal)/profile/page.tsx` | `AvatarUpload`, `ProfileEditForm`, `ProfileReadOnly` |
| Documents | `app/[locale]/portal/(portal)/documents/page.tsx` | `PortalDocumentList` |
| Assets | `app/[locale]/portal/(portal)/assets/page.tsx` | `PortalAssetList` |

---

## Component Specifications

### AvatarUpload.tsx (`components/portal/profile/AvatarUpload.tsx`)
- Circular avatar display, **96px diameter**, rendered with `object-cover` so the image fills the circle without letterboxing.
- Shows current avatar or default placeholder (initials or user icon).
- Camera/edit icon overlay on hover/focus.
- Clicking the avatar (the entire 96px circle) opens a **native file picker** via a hidden `<input type="file" accept="image/jpeg,image/png">`. There is no drag-drop zone.
- **Client-side validation** before upload:
  - MIME type must be `image/jpeg` or `image/png` (checked against `file.type`, not file extension). If invalid: show inline error `"Only JPG or PNG files are allowed"` — do NOT call the server.
  - File size must be <= 2MB (2 097 152 bytes). If too large: show inline error `"File exceeds 2MB limit"` — do NOT call the server.
- Upload calls `POST /api/v1/employee/profile/avatar` with `FormData`.
- The server **center-crops** the image to a square before storing. The client does NOT need to crop.
- Loading state: semi-transparent overlay with spinner during upload.
- On success: updates avatar display immediately (invalidates profile query).
- Touch target: entire 96px circle is tappable (exceeds 44px minimum).

### ProfileEditForm.tsx (`components/portal/profile/ProfileEditForm.tsx`)
- React Hook Form with Zod schema validation
- Section title: "Personal Information"
- Editable fields:
  - phone: phone input with country code hint
  - personal_email: email input
  - address: textarea
  - emergency_contact_name: text input
  - emergency_contact_phone: phone input
- Each field: label, input, optional helper text
- "Save Changes" button at bottom, disabled when form is clean
- On success: toast notification "Profile updated successfully"
- All inputs minimum 44px touch target height

### ProfileReadOnly.tsx (`components/portal/profile/ProfileReadOnly.tsx`)
- Two sections displayed as info cards:
  - **Employment Info**: employee_id, department, position, level, contract_type, company_date_of_joining, status badge
  - **Personal Info**: name, email, date_of_birth, gender, marital_status, national_id
- Each field: muted label above, value below
- Values that are null show dash "-"
- Status badge: Active (green), Inactive (gray), Suspended (red)
- Non-interactive display (no edit buttons on these fields)

### PortalDocumentList.tsx (`components/portal/documents/PortalDocumentList.tsx`)
- Card-based list of documents (not a table, mobile-first)
- Each card: file type icon (by mime type), title, description (truncated), file size, date
- Download button per document (44px touch target, prominent)
- Tapping the card triggers download
- Empty state: "No documents assigned to you"
- Search by title (debounced)
- Loading state: skeleton cards
- File size formatted: KB, MB

### PortalAssetList.tsx (`components/portal/assets/PortalAssetList.tsx`)
- Card-based list of assigned assets (not a table, mobile-first)
- Each card: asset name, serial number, category, condition badge, assigned date
- Condition badges: New (green), Good (blue), Fair (yellow), Poor (red)
- Read-only (no actions available for employees)
- Empty state: "No assets assigned to you"
- Loading state: skeleton cards

---

## API Client (`lib/api/portal/profile.ts`)

```ts
import { apiFetch } from '../client'

export const portalProfileApi = {
  me: () =>
    apiFetch<DataResponse<EmployeeProfile>>('/employee/profile'),

  update: (data: UpdateProfilePayload) =>
    apiFetch<DataResponse<EmployeeProfile>>('/employee/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  uploadAvatar: (file: File) => {
    const formData = new FormData()
    formData.append('avatar', file)
    return apiFetch<DataResponse<EmployeeProfile>>('/employee/profile/avatar', {
      method: 'POST',
      body: formData,
      headers: {},
    })
  },
}
```

### `lib/api/portal/documents.ts`

```ts
export const portalDocumentsApi = {
  list: (params?: { search?: string; page?: number }) =>
    apiFetch<PaginatedResponse<EmployeeDocument>>(`/employee/documents?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<EmployeeDocument>>(`/employee/documents/${id}`),

  download: (id: string) =>
    apiFetch<Blob>(`/employee/documents/${id}/download`, { responseType: 'blob' }),
}
```

### `lib/api/portal/assets.ts`

```ts
export const portalAssetsApi = {
  list: (params?: { page?: number }) =>
    apiFetch<PaginatedResponse<EmployeeAsset>>(`/employee/assets?${qs(params)}`),
}
```

---

## Hooks (`lib/hooks/portal/usePortalProfile.ts`)

```ts
export function usePortalProfile() {
  return useQuery({
    queryKey: ['portal', 'profile'],
    queryFn: portalProfileApi.me,
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalProfileApi.update,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['portal', 'profile'] }),
  })
}

export function useUploadAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalProfileApi.uploadAvatar,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['portal', 'profile'] }),
  })
}
```

### `lib/hooks/portal/usePortalDocuments.ts`

```ts
export function usePortalDocuments(params?: { search?: string }) {
  return useQuery({
    queryKey: ['portal', 'documents', params],
    queryFn: () => portalDocumentsApi.list(params),
  })
}

export function useDownloadDocument() {
  return useMutation({
    mutationFn: portalDocumentsApi.download,
  })
}
```

### `lib/hooks/portal/usePortalAssets.ts`

```ts
export function usePortalAssets() {
  return useQuery({
    queryKey: ['portal', 'assets'],
    queryFn: () => portalAssetsApi.list(),
  })
}
```

---

## Translation Keys

```json
{
  "portalProfile": {
    "title": "My Profile",
    "avatar": {
      "change": "Change Photo",
      "uploading": "Uploading...",
      "maxSize": "Max 2MB (JPG, PNG)"
    },
    "editable": {
      "title": "Personal Information",
      "phone": "Phone",
      "personalEmail": "Personal Email",
      "address": "Address",
      "addressPlaceholder": "Enter your address...",
      "emergencyContactName": "Emergency Contact Name",
      "emergencyContactPhone": "Emergency Contact Phone",
      "save": "Save Changes",
      "saving": "Saving...",
      "saved": "Profile updated successfully"
    },
    "employment": {
      "title": "Employment Information",
      "employeeId": "Employee ID",
      "department": "Department",
      "position": "Position",
      "level": "Level",
      "contractType": "Contract Type",
      "joiningDate": "Joining Date",
      "status": "Status"
    },
    "personal": {
      "title": "Personal Details",
      "name": "Full Name",
      "email": "Work Email",
      "dateOfBirth": "Date of Birth",
      "gender": "Gender",
      "maritalStatus": "Marital Status",
      "nationalId": "National ID"
    },
    "status": {
      "active": "Active",
      "inactive": "Inactive",
      "suspended": "Suspended",
      "terminated": "Terminated"
    },
    "level": {
      "junior": "Junior",
      "mid": "Mid-Level",
      "senior": "Senior",
      "lead": "Lead"
    },
    "contractType": {
      "full_time": "Full Time",
      "part_time": "Part Time",
      "contract": "Contract",
      "internship": "Internship"
    },
    "gender": {
      "male": "Male",
      "female": "Female"
    },
    "maritalStatus": {
      "single": "Single",
      "married": "Married",
      "divorced": "Divorced",
      "widowed": "Widowed"
    }
  },
  "portalDocuments": {
    "title": "My Documents",
    "search": "Search documents...",
    "noDocuments": "No documents assigned to you",
    "download": "Download",
    "fileSize": "{size}"
  },
  "portalAssets": {
    "title": "My Assets",
    "noAssets": "No assets assigned to you",
    "serialNumber": "S/N: {serial}",
    "assignedOn": "Assigned on {date}",
    "condition": {
      "new_condition": "New",
      "good": "Good",
      "fair": "Fair",
      "poor": "Poor"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/portal/(portal)/
├── profile/
│   └── page.tsx                                # Profile page
├── documents/
│   └── page.tsx                                # Documents list page
└── assets/
    └── page.tsx                                # Assets list page

components/portal/profile/
├── AvatarUpload.tsx                            # Circular avatar with upload
├── ProfileEditForm.tsx                         # Editable personal fields form
└── ProfileReadOnly.tsx                         # Read-only employment/personal info

components/portal/documents/
└── PortalDocumentList.tsx                      # Document cards with download

components/portal/assets/
└── PortalAssetList.tsx                         # Asset cards (read-only)

lib/api/portal/profile.ts                       # Profile API client (extends from M28)
lib/api/portal/documents.ts                     # Portal documents API client
lib/api/portal/assets.ts                        # Portal assets API client
lib/hooks/portal/usePortalProfile.ts            # Profile query/mutation hooks (extends from M28)
lib/hooks/portal/usePortalDocuments.ts          # Document query hooks
lib/hooks/portal/usePortalAssets.ts             # Asset query hooks
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/ui/Card.tsx` | Profile info cards, document/asset cards |
| `components/ui/Button.tsx` | Save, download, upload buttons |
| `components/ui/Input.tsx` | Editable profile fields |
| `components/ui/Textarea.tsx` | Address field |
| `components/shared/StatusBadge.tsx` | Status and condition badges |
| `components/shared/LoadingSpinner.tsx` | Loading states |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `EmployeeProfile`, `EmployeeDocument`, `EmployeeAsset` types |

---

## Implementation Steps

1. Extend `lib/api/portal/profile.ts` with update and avatar upload functions
2. Create `lib/api/portal/documents.ts` and `lib/api/portal/assets.ts`
3. Extend `lib/hooks/portal/usePortalProfile.ts` with update and avatar hooks
4. Create `lib/hooks/portal/usePortalDocuments.ts` and `lib/hooks/portal/usePortalAssets.ts`
5. Build `AvatarUpload.tsx` with circular display, overlay icon, and file picker
6. Build `ProfileEditForm.tsx` with 5 editable fields and Zod validation
7. Build `ProfileReadOnly.tsx` with employment and personal info cards
8. Build `PortalDocumentList.tsx` with file type icons and download
9. Build `PortalAssetList.tsx` with condition badges
10. Create profile page composing avatar, editable form, and read-only sections
11. Create documents page with document list
12. Create assets page with asset list
13. Add all translation keys to `messages/en.json` and `messages/ar.json`
14. Verify avatar upload works with preview and loading state
15. Verify touch targets are minimum 44px on all interactive elements
16. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Profile page loads and displays employee information
- [ ] Avatar shows current photo or default placeholder
- [ ] Tapping avatar opens file picker for photo upload
- [ ] Avatar upload shows loading overlay and updates on success
- [ ] Avatar upload validates file type (JPG, PNG) and size (max 2MB)
- [ ] Editable fields (phone, personal_email, address, emergency contact) are pre-filled
- [ ] "Save Changes" button is disabled when no changes are made
- [ ] Form validates phone format and email format with Zod
- [ ] Successful save shows toast notification
- [ ] Read-only employment section shows all fields with proper labels
- [ ] Read-only personal section shows all fields, null values as dash
- [ ] Status badge displays correct color per status
- [ ] Documents page lists all assigned and shared documents
- [ ] Document cards show file type icon, title, size, and download button
- [ ] Download button triggers file download
- [ ] Document search filters by title with debounce
- [ ] Empty state shows when no documents assigned
- [ ] Assets page lists all assigned assets as cards
- [ ] Asset cards show name, serial number, category, condition badge
- [ ] Condition badges display correct colors
- [ ] Assets page is read-only (no action buttons)
- [ ] Empty state shows when no assets assigned
- [ ] All touch targets are minimum 44px
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works correctly for all three pages
- [ ] Mobile responsive at 375px width

---

## Change Password Section

A collapsible section titled **"Change Password"** lives on the profile page, below the `ProfileEditForm`. It is collapsed by default; tapping the heading expands it.

### Fields

| Field | Type | Notes |
|---|---|---|
| `current_password` | password input | Required |
| `new_password` | password input | Required; min 8 characters |
| `new_password_confirmation` | password input | Required; must equal `new_password` |

### Backend Task (F1)

New endpoint: `PATCH /api/v1/employee/profile/password`

Request body:
```json
{ "current_password": "...", "new_password": "...", "new_password_confirmation": "..." }
```

- Verifies `current_password` against the stored hash. On mismatch: 400 with `messageKey: 'portalProfile.password.currentPasswordWrong'` and errors targeting the `current_password` field.
- Validates `new_password` (min 8 chars) and confirmation match. On mismatch: 422 `'portalProfile.password.confirmationMismatch'`.
- On success: hashes and saves `new_password`; returns 200 with `messageKey: 'portalProfile.password.changed'`.

### Frontend Behavior

- Uses its own local `react-hook-form` instance (separate from `ProfileEditForm`).
- Zod schema: `current_password` required; `new_password` min 8; `new_password_confirmation` must equal `new_password` (superRefine).
- **On success**: show inline success message `"Password changed successfully"` directly below the form (green, using `portalProfile.password.successMessage`); clear all three fields; keep section expanded.
- **On error (wrong current password)**: the API returns a field-level error for `current_password`; the form displays this inline below the `current_password` input using React Hook Form's `setError`. No toast — error is inline only.
- **On other errors**: show toast via `useUIStore.pushToast()`.
- "Save" button is disabled while request is in flight (loading state).

### New API Client Entry

```ts
// lib/api/portal/profile.ts — add:
changePassword: (data: { current_password: string; new_password: string; new_password_confirmation: string }) =>
  apiFetch<DataResponse<void>>('/employee/profile/password', {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
```

### New Hook

```ts
// lib/hooks/portal/usePortalProfile.ts — add:
export function useChangePassword() {
  return useMutation({
    mutationFn: portalProfileApi.changePassword,
  })
}
```

### Component

**File**: `components/portal/profile/ChangePasswordSection.tsx`

- Collapsible wrapper (uses shadcn `Collapsible` or a simple `useState` toggle).
- Section heading: `portalProfile.password.sectionTitle` ("Change Password").
- Three password inputs; each reveals/hides characters via a toggle icon button.
- Submit button: `portalProfile.password.save` ("Save").

---

## Jira Tasks Page (4th Tab)

This page is visible **only when `jira_enabled === true`** in the public settings (fetched at app shell level by M28). When disabled, the tab/nav link is completely hidden — no empty state, no error, just absent.

### Route

`app/[locale]/portal/(portal)/jira/page.tsx`

### Task List

A full-page list (not a card grid — a proper `DataTable`) of Jira issues assigned to the employee via the Jira integration (M17).

| Column | Value | Notes |
|---|---|---|
| Title | Issue summary (linked — opens drawer) | Truncated at ~60 chars on mobile |
| Status | `StatusBadge` | Colors: To Do (gray), In Progress (blue), Done (green), any custom status (neutral) |
| Priority | `PriorityBadge` | Highest/High (red), Medium (amber), Low/Lowest (green) |
| Due Date | `formatDate(issue.due_date, locale)` from `lib/date.ts` | Dash if null; overdue dates in red |

Rows are tappable — opens a **right-side drawer** (or bottom sheet on mobile).

### Task Drawer

`components/portal/jira/JiraTaskDrawer.tsx`

- **Description**: rendered as plain text (no markdown rendering required unless M17 spec says otherwise).
- **Transitions**: a list of available next-status actions (e.g., "Start Progress", "Resolve Issue"). Each transition is a `<Button>` that calls the Jira transition API via M17's employee endpoint. On success: update the task status in the list optimistically.
- **Comments**: read-only list of comments on the issue (author, body, created at). No comment posting in this release.

### API Endpoints (Consumed — from M17 Jira integration)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/jira/issues` | My assigned Jira issues |
| GET | `/api/v1/employee/jira/issues/:id` | Issue detail (description + comments + transitions) |
| POST | `/api/v1/employee/jira/issues/:id/transition` | Apply a transition |

### New API Client

```ts
// lib/api/portal/jira.ts
export const portalJiraApi = {
  issues: (params?: { page?: number }) =>
    apiFetch<PaginatedResponse<JiraIssue>>(`/employee/jira/issues?${qs(params)}`),

  issue: (id: string) =>
    apiFetch<DataResponse<JiraIssueDetail>>(`/employee/jira/issues/${id}`),

  transition: (id: string, transitionId: string) =>
    apiFetch<DataResponse<void>>(`/employee/jira/issues/${id}/transition`, {
      method: 'POST',
      body: JSON.stringify({ transition_id: transitionId }),
    }),
}
```

### New Hooks

```ts
// lib/hooks/portal/usePortalJira.ts
export function useJiraIssues(params?: { page?: number }) {
  return useQuery({
    queryKey: ['portal', 'jira', 'issues', params],
    queryFn: () => portalJiraApi.issues(params),
  })
}

export function useJiraIssue(id: string) {
  return useQuery({
    queryKey: ['portal', 'jira', 'issues', id],
    queryFn: () => portalJiraApi.issue(id),
    enabled: !!id,
  })
}

export function useJiraTransition() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, transitionId }: { id: string; transitionId: string }) =>
      portalJiraApi.transition(id, transitionId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['portal', 'jira', 'issues'] }),
  })
}
```

### Translation Keys (Jira page)

```json
{
  "portalJira": {
    "title": "My Tasks",
    "noIssues": "No tasks assigned to you",
    "columns": {
      "title": "Title",
      "status": "Status",
      "priority": "Priority",
      "dueDate": "Due Date"
    },
    "priority": {
      "highest": "Highest",
      "high": "High",
      "medium": "Medium",
      "low": "Low",
      "lowest": "Lowest"
    },
    "drawer": {
      "description": "Description",
      "transitions": "Move to",
      "comments": "Comments",
      "noDescription": "No description",
      "noComments": "No comments",
      "noTransitions": "No available transitions"
    }
  }
}
```

### New Files (Jira)

```
app/[locale]/portal/(portal)/jira/
└── page.tsx                             # Jira tasks list page

components/portal/jira/
├── JiraTaskTable.tsx                    # DataTable of assigned issues
├── JiraTaskDrawer.tsx                   # Drawer: description, transitions, comments
├── JiraStatusBadge.tsx                  # Color-mapped status badge
└── JiraPriorityBadge.tsx               # Color-mapped priority badge

lib/api/portal/jira.ts                   # Jira API client
lib/hooks/portal/usePortalJira.ts        # TanStack Query hooks
```

---

## Date Formatting

All dates displayed in this module (profile fields, document dates, asset assigned-at dates, Jira due dates) MUST use `formatDate(iso, locale)` from `lib/date.ts`. This utility reads the M014 company timezone setting.

- **Do not** call `new Date().toLocaleDateString()` or raw `dayjs()` without the timezone plugin.
- Date-only values (e.g., `date_of_birth`, `company_date_of_joining`): use `formatDate`.
- Full datetime values (e.g., `assigned_at`, `created_at`): use `formatDateTime`.
- All formatted strings automatically honor the active locale (`en` → left-to-right date format; `ar` → Arabic numerals and month names via `next-intl`).

---

## Updated Translation Keys (additions only)

```json
{
  "portalProfile": {
    "password": {
      "sectionTitle": "Change Password",
      "currentPassword": "Current Password",
      "newPassword": "New Password",
      "confirmPassword": "Confirm New Password",
      "save": "Save",
      "saving": "Saving...",
      "successMessage": "Password changed successfully",
      "currentPasswordWrong": "Current password is incorrect",
      "confirmationMismatch": "Passwords do not match"
    },
    "avatar": {
      "invalidType": "Only JPG or PNG files are allowed",
      "tooLarge": "File exceeds 2MB limit"
    }
  }
}
```

---

## Updated Files to Create (additions)

```
app/[locale]/portal/(portal)/jira/
└── page.tsx                             # Jira tasks page (hidden when jira_enabled=false)

components/portal/profile/
└── ChangePasswordSection.tsx            # Collapsible change-password form

components/portal/jira/
├── JiraTaskTable.tsx
├── JiraTaskDrawer.tsx
├── JiraStatusBadge.tsx
└── JiraPriorityBadge.tsx

lib/api/portal/jira.ts
lib/hooks/portal/usePortalJira.ts
```

---

## Updated Implementation Steps (additions)

17. Build `ChangePasswordSection.tsx` with three password fields and inline error/success handling
18. Add `changePassword` to `lib/api/portal/profile.ts`; add `useChangePassword` hook
19. Conditionally render Jira tab in portal nav based on `jira_enabled` public setting
20. Build `JiraTaskTable.tsx`, `JiraStatusBadge.tsx`, `JiraPriorityBadge.tsx`
21. Build `JiraTaskDrawer.tsx` with description, transitions, and comments
22. Create `lib/api/portal/jira.ts` and `lib/hooks/portal/usePortalJira.ts`
23. Create Jira tasks page
24. Audit all date/datetime displays; replace any raw `new Date()` calls with `lib/date.ts` formatters
25. Add Jira and password i18n keys to `messages/en.json` and `messages/ar.json`

---

## Additional Acceptance Criteria

- [ ] Clicking the avatar opens a native file picker (JPEG/PNG only)
- [ ] Client rejects non-JPEG/PNG files before upload with inline error (no server call)
- [ ] Client rejects files > 2MB before upload with inline error (no server call)
- [ ] Server center-crops uploaded avatar to square; displayed as 96px circle with `object-cover`
- [ ] "Change Password" section is collapsed by default; expands on heading click
- [ ] Change Password form has current_password, new_password, new_password_confirmation fields
- [ ] Each password field has a show/hide toggle
- [ ] Wrong current password returns inline error on the current_password field (not a toast)
- [ ] Successful password change shows inline success message and clears all three fields
- [ ] Jira tab is completely hidden when `jira_enabled` is false in public settings
- [ ] Jira tasks page shows a DataTable with title, status badge, priority badge, due date columns
- [ ] Overdue Jira tasks highlight due date in red
- [ ] Tapping a task row opens the task drawer
- [ ] Drawer shows description, transitions, and comments
- [ ] Tapping a transition button calls the API and updates the task status optimistically
- [ ] All dates (profile fields, document dates, asset dates, Jira dates) use `lib/date.ts` helpers
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] Profile page strings (labels, buttons, empty states) render in Arabic when locale is `ar`
- [ ] `PATCH /employee/profile/password` with `Accept-Language: ar` and wrong current password returns 400 with Arabic `message` field

---

## Clarifications

| # | Question | Decision | Date |
|---|---|---|---|
| 1 | Spec listed Jira API paths as `/employee/jira/issues` and `POST .../transition`. Which paths does the M17 backend actually expose? | Backend uses `/employee/jira/tasks`, detail at `/employee/jira/tasks/:issueKey`, and transition via `PATCH /employee/jira/tasks/:issueKey/status` with `{ transition_id }`. Tasks.md corrected these paths at generation time. | 2026-05-12 |
| 2 | `ChangePasswordSection.tsx` was listed as a separate file. It was inlined into `PortalProfileForm.tsx` without a separate collapsible wrapper. Is this acceptable? | Inlined implementation accepted. The section heading acts as a visual separator. A dedicated `ChangePasswordSection.tsx` can be extracted later if the form grows further. | 2026-05-12 |
| 3 | `ProfileReadOnly.tsx` was listed as a separate component. Is the inline `ReadOnlyField` helper inside `PortalProfileForm.tsx` sufficient? | Accepted. The read-only content is rendered inline via the `ReadOnlyField` helper. A separate file adds no value at the current complexity. | 2026-05-12 |
| 4 | Jira drawer spec requires a read-only comments section. `JiraTaskDetail` in `@hrm/types` has no `comments[]` field — M17 backend doesn't expose comments. How to handle? | Comments section is rendered in the drawer with the `noComments` empty state permanently until M17 is extended. When M17 adds `comments[]` to `JiraTaskDetail`, add the field to the type and the drawer will render it without UI changes. | 2026-05-12 |

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Implementation complete | All 25 tasks done; see `docs/STATUS.md` |
