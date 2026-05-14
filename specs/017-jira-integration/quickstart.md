# M17 Jira Integration — Quickstart

**Phase:** 1 (Design & Contracts)
**Date:** 2026-04-27
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)

This guide gets a developer from zero to a working Jira integration on a local
deployment in ~10 minutes. It is also the manual smoke test referenced by
the implementation tasks ([tasks.md](tasks.md), generated next via
`/speckit-tasks`).

---

## Prerequisites

- Local API running (`pnpm --filter api dev`) with PostgreSQL reachable.
- Admin and Employee accounts seeded in the local DB. The employee account
  used for testing MUST have an `email` matching a real user in your Jira
  Cloud instance.
- Access to a Jira Cloud project (sandbox is fine) with at least one issue
  assigned to that employee's email.
- A Jira API token from <https://id.atlassian.com/manage-profile/security/api-tokens>.

---

## Step 1 — Set the encryption key

Generate a 32-byte key and add it to `apps/api/.env`:

```bash
openssl rand -base64 32
# → e.g. zX8KlA9NkP3y...== (44 chars, 32 bytes when decoded)
```

```env
# apps/api/.env
ENCRYPTION_KEY=zX8KlA9NkP3y...==
```

Restart the API. If the key is missing or shorter than 32 bytes after
base64/hex decoding, the API will refuse to boot with:

```
ENCRYPTION_KEY must decode to 32 bytes (base64 or hex)
```

---

## Step 2 — Authenticate as admin

```bash
curl -i -c cookies.txt -X POST http://localhost:3000/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"password"}'
```

The `hrm_access_token` cookie is now stored in `cookies.txt`.

---

## Step 3 — Pre-validate Jira credentials (no save)

Before persisting credentials, hit the test endpoint with a full body:

```bash
curl -i -b cookies.txt -X POST http://localhost:3000/api/v1/admin/jira/test-connection \
  -H 'Content-Type: application/json' \
  -d '{
    "jira_api_url": "https://your-org.atlassian.net",
    "jira_email": "service-account@your-org.com",
    "jira_api_token": "ATATT3xFfGF0...your-token...",
    "jira_project_key": "HRM"
  }'
```

Expected on success:

```json
{
  "status": true,
  "message": "Jira connection successful",
  "data": { "project_name": "HRM Project", "project_key": "HRM", "server_info": "Jira Cloud" }
}
```

Common failures:
- `502` with `Jira authentication failed` → bad email or token.
- `502` with `Insufficient Jira permissions` → service account lacks "Browse Projects" on `HRM`.
- `504 Jira request timed out` → network issue; check `jira_api_url`.

If you get a 422, check that **all four** fields are present in the body —
partial bodies are rejected.

---

## Step 4 — Persist the credentials

Once the test passes, save the same values via M14:

```bash
curl -i -b cookies.txt -X PATCH http://localhost:3000/api/v1/admin/settings \
  -H 'Content-Type: application/json' \
  -d '{
    "jira_api_url": "https://your-org.atlassian.net",
    "jira_email": "service-account@your-org.com",
    "jira_api_token": "ATATT3xFfGF0...your-token...",
    "jira_project_key": "HRM"
  }'
```

Verify storage:

```bash
curl -s -b cookies.txt http://localhost:3000/api/v1/admin/settings | jq .data
```

The response will show `jira_api_token: "********"` — never the ciphertext or
plaintext. (Settings are stored encrypted at rest in the `settings` table.)

---

## Step 5 — Verify against stored credentials

The empty-body form of the test endpoint validates what's persisted:

```bash
curl -i -b cookies.txt -X POST http://localhost:3000/api/v1/admin/jira/test-connection
```

This is the form admins will use after the initial setup, e.g. when an API
token is rotated and re-saved.

---

## Step 6 — Confirm the public endpoint hides Jira keys

```bash
curl -s http://localhost:3000/api/v1/settings/public | jq .
```

The response MUST contain only branding keys (`company_name`, logos,
`primary_color`). It MUST NOT contain any `jira_*` field. This is asserted in
the M14 controller's allow-list and in `setting-public.controller.spec.ts`.

---

## Step 7 — List employee tasks

Log in as an employee whose `email` exists in Jira:

```bash
curl -i -c emp-cookies.txt -X POST http://localhost:3000/api/v1/auth/employee/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ahmed@example.com","password":"password"}'
```

```bash
curl -s -b emp-cookies.txt 'http://localhost:3000/api/v1/employee/jira/tasks?status=in_progress&limit=10' | jq .
```

Expected:
- `data` is an array of `JiraTaskListItem` objects.
- `meta.next_page_token` is a string when more pages exist, `null` on the
  last page.

To page forward:

```bash
curl -s -b emp-cookies.txt "http://localhost:3000/api/v1/employee/jira/tasks?next_page_token=$TOKEN" | jq .
```

If the employee's email has no matching Jira user (or the employee record
has no email), the response is HTTP 200 with an empty `data: []` and
`meta.next_page_token: null` — never an error.

---

## Step 8 — Fetch a task detail

```bash
curl -s -b emp-cookies.txt http://localhost:3000/api/v1/employee/jira/tasks/HRM-123 | jq .data
```

Verify:
- `description` is plain text (ADF flattened).
- `description_adf` is the raw Jira ADF JSON tree.
- `available_transitions` is a non-empty array of `{ id, name }`.

If the issue doesn't exist or the service account can't see it, the response
is HTTP 404 with `Jira issue not found`.

---

## Step 9 — Update a task status

Pick a `transition_id` from `available_transitions` in step 8, then:

```bash
curl -i -b emp-cookies.txt -X PATCH \
  http://localhost:3000/api/v1/employee/jira/tasks/HRM-123/status \
  -H 'Content-Type: application/json' \
  -d '{"transition_id":"31"}'
```

A 200 indicates the transition was executed in Jira. A subsequent
`GET .../HRM-123` should now show the new status (live fetch — no caching).

If `transition_id` isn't valid for the issue's current workflow state, the
response is 422 with `Invalid transition for this issue`.

---

## Step 10 — Behavior when credentials are missing

To verify the missing-credentials guard, clear the token via M14:

```bash
curl -s -b cookies.txt -X PATCH http://localhost:3000/api/v1/admin/settings \
  -H 'Content-Type: application/json' \
  -d '{"jira_api_token": null}'
```

Then any employee Jira endpoint should return:

```json
{ "status": false, "message": "Jira integration not configured" }
```

with HTTP 400. (Re-save the token in step 4 to restore.)

---

## Smoke test checklist (recap)

A passing run touches each of these acceptance criteria from `spec.md`:

- [ ] Boot fails fast without `ENCRYPTION_KEY` (step 1).
- [ ] `POST .../test-connection` with full body validates without persisting (step 3).
- [ ] `POST .../test-connection` with partial body returns 422.
- [ ] PATCH settings encrypts `jira_api_token` and the GET response shows `"********"` (step 4).
- [ ] Public settings endpoint excludes Jira keys (step 6).
- [ ] Employee task list resolves accountId via user-search and filters by it (step 7).
- [ ] Employee task list returns empty `[]` with 200 when no Jira user matches.
- [ ] Detail endpoint returns both flattened `description` and raw `description_adf` (step 8).
- [ ] Status update forwards a transition (step 9).
- [ ] Missing credentials produce 400 across all employee endpoints (step 10).

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `ENCRYPTION_KEY must decode to 32 bytes` at boot | Key too short or wrong format | Regenerate via `openssl rand -base64 32` |
| `Jira connection failed: Invalid API token` | Token revoked or expired | Rotate via id.atlassian.com → re-save via PATCH settings |
| Empty task list when issues exist | (1) Employee email doesn't match a Jira user; (2) service account lacks "Browse projects"; (3) Jira user has email visibility hidden (GDPR) | Check `/rest/api/3/user/search` directly with the employee's email |
| `Insufficient Jira permissions` (502) | Service account missing project access | Grant "Browse projects" + "Transition issues" on the project |
| `429 Jira rate limit exceeded` (with Retry-After header) | Jira tenant hit its rate ceiling | Wait the header's seconds; consider a single shared service account across all tenants |
