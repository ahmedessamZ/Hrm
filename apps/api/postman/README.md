# HRM API — Postman Collection

Two files:

- `HRM-API.postman_collection.json` — the collection (35 folders, 163 requests, 268 saved response examples).
- `HRM-API.postman_environment.json` — the variables (base URL, credentials, captured tokens, captured IDs).

This is the source of truth. Re-import after every refactor.

---

## Import

1. Open Postman → top-left **Import** → drag both `.json` files in.
2. Top-right environment dropdown → select **HRM API – Local**.
3. Done. The collection-level Bearer auth pulls `{{access_token}}` from the env automatically — every request inherits.

When the collection is regenerated, re-import only the **collection** file. Postman asks "Replace existing collection?" → yes. The environment file you re-import only when its variables change (the script doesn't touch values you've already set).

---

## Login flow

The HRM API uses httpOnly cookies for auth (`hrm_access_token`, `hrm_refresh_token`) AND accepts `Authorization: Bearer <token>` for mobile/Postman. The collection runs the Bearer path. The login test scripts grab the token out of the cookie jar and stash it as `{{access_token}}`, so:

1. Open **Auth → Login (admin)** → click **Send**.
2. Test script captures `access_token`, `refresh_token` into the env. `auth_type` is set to `admin`.
3. All other requests now succeed.

To switch to an employee context: open **Auth → Login (employee)** (after seeding an employee) → Send. Same test script overwrites the env vars and flips `auth_type` to `employee`.

`Auth → Refresh token` rotates a new pair from the refresh cookie (Postman's cookie jar sends it automatically). `Auth → Logout` clears the env vars too.

---

## Variables

| Variable | Default | Set by | Purpose |
|---|---|---|---|
| `base_url` | `http://localhost:3001/api/v1` | manual | API root. Includes `/api/v1` global prefix. |
| `admin_email` / `admin_password` | seed defaults from `apps/api/.env` | manual | Used by `Login (admin)`. |
| `employee_email` / `employee_password` | empty | manual | Set after you create an employee. |
| `access_token` / `refresh_token` | empty | login test script (auto) | Bearer auth + cookie-based refresh. |
| `auth_type` | `admin` | login test script | `admin` or `employee`. |
| `employee_id`, `department_id`, `position_id`, `work_plan_id`, `vacation_type_id`, `attendance_type_id`, `request_id`, `holiday_id`, `asset_id`, `folder_id`, `document_id`, `medical_record_id`, `notification_id`, `qr_code_id`, `qr_code_value`, `job_category_id`, `job_stage_id`, `job_opening_id`, `job_opening_slug`, `job_application_id`, `custom_question_id`, `jira_issue_key` | empty | the matching `create` request's test script (auto) | Reused by dependent requests (`PUT /:id`, `DELETE /:id`, etc.). |
| `password_reset_token` | empty | manual (copy from email) | Used by `Auth → Reset password (employee)`. |

**You only ever need to set `admin_email`/`admin_password` and (later) `employee_email`/`employee_password` by hand.** Everything else either auto-fills from the seed or gets captured by a `create` request you've already run.

---

## Smoke test order

If you want to walk through the whole API end-to-end, run requests in this order. Each step depends on env vars set by the previous step.

```
1.  Health → GET /health
2.  Auth   → Login (admin)                    sets access_token, refresh_token
3.  Auth   → Me                                returns admin profile
4.  M05 Departments → Create                   sets department_id
5.  M05 Positions   → Create                   sets position_id  (depends on department_id)
6.  M04 Employee    → Create                   sets employee_id  (depends on dept + position)
7.  M06 Work Plans  → Create                   sets work_plan_id
8.  M07 Leave admin → Create vacation type     sets vacation_type_id
9.  M07 Leave admin → Create attendance type   sets attendance_type_id
10. M08 Holidays    → Create                   sets holiday_id
11. M09 Recruitment → Create category          sets job_category_id
12. M09 Recruitment → Create job opening       sets job_opening_id, job_opening_slug
13. M10 Asset       → Create                   sets asset_id
14. M11 Folders     → Create                   sets folder_id
15. M11 Documents   → Upload                   sets document_id (multipart — pick a real PDF)
16. M12 Medical     → Create                   sets medical_record_id
17. M16 QR Codes    → Generate                 sets qr_code_id, qr_code_value
18. (manually set employee_email/password via the seeded admin's credentials, or create a real employee)
19. Auth → Login (employee)                    auth_type=employee
20. M07 Leave employee → Submit request         sets request_id
21. M07 Leave admin   → Login back as admin → Approve
22. M06 Attendance employee → Check in / Check out
23. … run anything else on the path
```

Or just run individual requests as needed — the env-var capture works in any order.

---

## Folder structure

17 top-level module folders (M01–M17), one per Speckit module. Within each module, sub-folders group related endpoints (admin / employee / manager / per-entity).

```
M01 — Project Setup
  └─ Health probe
M02 — Authentication                          (7 requests, flat — login admin/employee, refresh, logout, me, forgot/reset pw)
M03 — RBAC & Permissions                      (no HTTP endpoints — service-only module)
M04 — Employee API
  ├─ Admin
  └─ Profile (self-service)
M05 — Departments & Positions
  ├─ Departments
  └─ Positions
M06 — Attendance & Work Plans
  ├─ Attendance — admin
  ├─ Attendance — employee
  └─ Work Plans (admin)
M07 — Leave Requests
  ├─ Admin (HR)
  ├─ Employee
  └─ Manager
M08 — Holidays
  ├─ Admin
  └─ Employee
M09 — Recruitment
  ├─ Categories (admin)
  ├─ Stages (admin)
  ├─ Custom Questions (admin)
  ├─ Job Openings (admin)
  ├─ Applications (admin)
  └─ Public Careers
M10 — Asset API
  ├─ Admin
  └─ Employee
M11 — Document API
  ├─ Folders (admin)
  ├─ Documents (admin)
  └─ Documents (employee)
M12 — Medical Insurance                       (6 requests, flat — admin-only)
M13 — Notification API
  ├─ Broadcast (admin)
  ├─ Inbox (employee)
  └─ Device Tokens (employee)
M14 — Settings & Branding                     (5 requests, flat — admin GET/PATCH/logo + public)
M15 — Analytics                               (2 requests, flat — admin overview + employee dashboard)
M16 — QR Attendance
  ├─ QR Codes (admin)
  └─ Check-in (employee)
M17 — Jira Integration
  ├─ Admin
  └─ Employee
```

---

## Response envelopes

Every response (success or error) wraps payloads in a global envelope set by `ResponseInterceptor` / `HttpExceptionFilter`:

**Success:**
```json
{ "status": true, "message": "...", "data": { ... } }
```

**Paginated:**
```json
{ "status": true, "message": "...", "data": [...], "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } }
```

**Error:**
```json
{ "status": false, "message": "...", "errors": { "field": ["msg"] } }
```

Each request stores 2–6 saved examples covering `200/201`, `401`, `403`, `404`, `409`, `422`, `429` as applicable. Click any saved example in the right pane to see its full body + headers.

---

## Newman (CLI run)

```bash
# from repo root
npx newman run apps/api/postman/HRM-API.postman_collection.json \
  -e apps/api/postman/HRM-API.postman_environment.json \
  --folder "Health"
```

Replace `--folder` with any folder name above to scope the run. Drop `--folder` to run the entire collection. Combine with `--bail` to stop on first failure.

---

## Direct push to Postman cloud (optional)

If you'd rather sync into a Postman workspace, generate an API key (Postman → Settings → API keys) and:

```bash
# Create a new collection in your workspace:
curl -X POST https://api.getpostman.com/collections \
  -H "X-Api-Key: $POSTMAN_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary "@apps/api/postman/HRM-API.postman_collection.json"

# Or update an existing one (replace UID):
curl -X PUT https://api.getpostman.com/collections/<COLLECTION_UID> \
  -H "X-Api-Key: $POSTMAN_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary "@apps/api/postman/HRM-API.postman_collection.json"
```

The JSON file remains the source of truth; the cloud copy is just a mirror for sharing.

---

## When you change the API

Update the collection file — it's just JSON. The simplest workflow:

1. Edit a request's body / response example / description directly in the JSON, or run the matching `/tmp/m##.py` builder script if you need to add many new requests at once.
2. Re-import into Postman (it'll prompt to replace).
3. Smoke-test the changed folder.

The `/tmp/m##_*.py` builder scripts and `/tmp/postman_builder.py` helpers are not committed — they're scratchpad. The committed source of truth is `HRM-API.postman_collection.json`.
