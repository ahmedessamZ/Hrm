# M07 API Contracts

Each file in this directory documents a logical endpoint group with:
- Method + path
- Auth guards applied
- Request shape (headers, query, body)
- Response shape (success, error)
- Status codes and their triggers
- Example payloads

Files:

| File | Scope |
|---|---|
| [admin-requests.md](./admin-requests.md) | HR Admin request management (list, detail, approve, reject, escalate, cancel) |
| [admin-vacation-types.md](./admin-vacation-types.md) | HR Admin vacation type CRUD |
| [admin-attendance-types.md](./admin-attendance-types.md) | HR Admin attendance type CRUD |
| [employee-requests.md](./employee-requests.md) | Employee self-service (list own, submit, view, cancel, balance) |
| [employee-manager.md](./employee-manager.md) | Employee-as-manager (to-review, team-requests, detail-as-manager, approve, reject) |

**Shared conventions:**
- All endpoints under `/api/v1/`.
- Success envelope: `{ status: true, message: string, data: <payload>, meta?: {pagination} }`.
- Error envelope: `{ status: false, message: string, errors?: { field: string[] } }`.
- Timezone: deployment-configured `TZ` env var (per M06 clarification).
- Dates in `YYYY-MM-DD` format. Times in `HH:mm` (24h). Timestamps in ISO-8601 UTC.
- Pagination: `?page=1&per_page=15` (defaults); `per_page` max 100.
