# API Contract: M031 — Portal Profile, Documents & Assets

All endpoints are consumed from the backend. Auth via httpOnly cookie `hrm_access_token`.

---

## Profile Endpoints

### GET /employee/profile
Returns full employee profile. Used by `portalGetMe()`.

**Response:**
```json
{
  "status": true,
  "message": "Profile retrieved",
  "data": {
    "id": "uuid",
    "name": "Ahmed Essam",
    "email": "ahmed@company.com",
    "personal_email": "ahmed.personal@gmail.com",
    "phone": "+966501234567",
    "address": "123 King Fahd Road",
    "emergency_contact_name": "Sara Essam",
    "emergency_contact_phone": "+966509876543",
    "department": { "id": "uuid", "name": "Engineering" },
    "position": { "id": "uuid", "name": "Senior Developer" },
    "level": "senior",
    "company_date_of_joining": "2023-01-15",
    "avatar": { "url": "https://..." }
  }
}
```

### PUT /employee/profile
Updates editable personal fields. Body: `UpdateProfileDto` from `@hrm/dto`.

**Response:** Same shape as GET /employee/profile.

### PATCH /employee/profile/password
Changes employee password.

**Request:**
```json
{ "current_password": "...", "new_password": "...", "new_password_confirmation": "..." }
```

**Success:** `200 { status: true, data: null }`

**Error (wrong current password):** `400` with field-level error on `current_password`:
```json
{ "status": false, "message": "Current password is incorrect", "errors": { "current_password": ["..."] } }
```

### POST /employee/profile/avatar
Uploads a new profile avatar.

**Request:** `FormData` with field `file` (File object).

**Response:**
```json
{ "status": true, "data": { "id": "uuid", "url": "https://..." } }
```

---

## Document Endpoints

### GET /employee/documents
Lists documents assigned to or shared with the employee.

**Query params:** `page`, `per_page`

**Response:**
```json
{
  "status": true,
  "data": [
    {
      "id": "uuid",
      "name": "Employment Contract",
      "mime_type": "application/pdf",
      "size": 245000,
      "folder": { "id": "uuid", "name": "Contracts" },
      "created_at": "2024-01-15T10:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 }
}
```

### GET /employee/documents/:id/download
Returns a redirect to the file's storage URL (or streams the file). The frontend navigates directly to this URL using an `<a href>` — no fetch needed.

**URL construction (frontend):**
```ts
`${NEXT_PUBLIC_API_URL}/employee/documents/${id}/download`
```

---

## Asset Endpoints

### GET /employee/assets
Lists assets assigned to the employee.

**Response:**
```json
{
  "status": true,
  "data": [
    {
      "id": "uuid",
      "name": "MacBook Pro 16\"",
      "asset_id": "ASSET-001",
      "category": "Laptop",
      "condition": "good",
      "serial_number": "C02ZX1234567",
      "assigned_at": "2024-07-01T10:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 2, "totalPages": 1 }
}
```

---

## Jira Endpoints

> **Note:** Backend controller is at `employee/jira/tasks` (not `employee/jira/issues` as the spec draft shows). Use these exact paths.

### GET /employee/jira/tasks
Lists Jira issues assigned to the employee.

**Query params:** `limit` (default 20), `page_token` (cursor for next page)

**Response:**
```json
{
  "status": true,
  "data": [
    {
      "issue_key": "ENG-123",
      "summary": "Fix login page redirect",
      "status": { "name": "In Progress", "category": "in_progress" },
      "priority": { "name": "High", "icon_url": null },
      "type": { "name": "Bug", "icon_url": null },
      "assignee": { "display_name": "Ahmed Essam", "email": "ahmed@company.com" },
      "due_date": "2025-06-01",
      "updated_at": "2025-05-10T08:00:00Z"
    }
  ],
  "meta": { "limit": 20, "next_page_token": "token_abc" }
}
```

### GET /employee/jira/tasks/:issueKey
Returns detail for a single Jira issue.

**Response:**
```json
{
  "status": true,
  "data": {
    "...": "all JiraTaskListItem fields plus:",
    "description": "Plain text description",
    "available_transitions": [
      { "id": "21", "name": "Start Progress" },
      { "id": "31", "name": "Resolve Issue" }
    ],
    "labels": ["backend", "urgent"],
    "created_at": "2025-04-01T10:00:00Z"
  }
}
```

### PATCH /employee/jira/tasks/:issueKey/status
Applies a status transition to a Jira issue.

**Request:** `{ "transition_id": "21" }`

**Response:** `200 { status: true, data: { issue_key, transition_id } }`

---

## Public Settings Endpoint

### GET /settings/public (unauthenticated)
Returns branding + feature flags for the deployment.

**Updated response (after jira_enabled addition):**
```json
{
  "status": true,
  "data": {
    "company_name": "Acme Corp",
    "logo_light_url": null,
    "logo_dark_url": null,
    "primary_color": "#6366f1",
    "jira_enabled": true
  }
}
```
