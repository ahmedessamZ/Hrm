# Contract — Position Endpoints (consumed by M035 frontend)

> All endpoints are **already implemented and shipped** in M005.
> Source of truth: `apps/api/src/position/position.controller.ts`,
> `apps/api/src/position/position.service.ts`,
> `apps/api/src/position/serializers/position.serializer.ts`.

**Base URL**: `${API_BASE}/admin/positions`.

**Auth**: same as Department endpoints (httpOnly JWT cookie).

**Required permission**: `POSITIONS_VIEW` for reads, `POSITIONS_CREATE`/`UPDATE`/`DELETE` for mutations.

---

## GET /admin/positions

List positions with filters and pagination.

### Query parameters

```
search          string
department_id   UUID
is_active       boolean | 'all'      default true (server: only-active)
sort_by         'name' | 'created_at' default 'created_at'
sort_order      'asc' | 'desc'        default 'desc'
page            int >= 1              default 1
per_page        int 1-100             default 15
```

### Response: 200

```json
{
  "status": true,
  "message": "<localized>",
  "data": [ PositionResource ],
  "meta": { "page": 1, "limit": 100, "total": 0, "totalPages": 1 }
}
```

### Frontend wiring

- API client function: `listPositions(filters)` in `apps/web/lib/api/dashboard/positions.ts`.
- Hook: `usePositions(filters)` — `queryKey: ['positions', filters]`.
- Used by: `PositionList.tsx` (the page calls with `per_page=100, is_active='all'` and groups
  results client-side by `department.id`).

---

## POST /admin/positions

Create a new position.

### Request body (validated by `CreatePositionSchema`)

```ts
{
  name: string;                   // required, 1..255
  department_id: string;          // required, UUID
  description?: string | null;    // 0..500
  is_active?: boolean;            // default true
}
```

### Response: 201

```json
{ "status": true, "message": "<localized>", "data": PositionResource }
```

### Errors

| Status | Cause | `errors` body | Frontend handling |
|--------|-------|---------------|-------------------|
| 422 | Zod schema failure | `{ <field>: ["…"] }` | `setError` on RHF |
| 409 | Duplicate name within department (if M005 enforces) — confirm during `/speckit-tasks` | `{ name: […] }` | `setError('name', …)` |
| 422/409 | `department_id` doesn't exist or deleted | `{ department_id: […] }` | `setError('department_id', …)` |
| 401 / 403 | Auth / permission | — | Standard handling |

### Frontend wiring

- API client function: `createPosition(data)`.
- Hook: `useCreatePosition()` — invalidates `['positions']`.
- Used by: `PositionFormDialog.tsx` in `mode='create'`.

---

## GET /admin/positions/:id

Fetch one position.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": PositionResource }
```

### Errors

| Status | Cause |
|--------|-------|
| 404 | Position not found or soft-deleted |

### Frontend wiring

- API client function: `getPosition(id)`.
- Hook: `usePosition(id)` — `enabled: !!id`.
- Used by: defensive prefill for `PositionFormDialog` in edit mode (rarely triggered — the list
  cache typically already has the row).

---

## PUT /admin/positions/:id

Update a position, including `is_active` toggling.

### Request body (validated by `UpdatePositionSchema`)

All fields optional; same rules as create.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": PositionResource }
```

### Errors

Same shape as POST. 404 if the position doesn't exist.

### Frontend wiring

- API client function: `updatePosition(id, data)`.
- Hook: `useUpdatePosition(id)` — invalidates `['positions']` and `['positions', id]`.
- Used by: `PositionFormDialog.tsx` (mode='edit') and the Activate/Deactivate row action.

---

## DELETE /admin/positions/:id

Soft-delete a position.

### Response: 200

```json
{ "status": true, "message": "<localized>", "data": null }
```

### Errors

| Status | Cause | `errors` body | Frontend handling |
|--------|-------|---------------|-------------------|
| 409 | Position has employees | `{ employees_count: N }` | Close confirm; toast `response.message`; refetch list |
| 404 | Position doesn't exist | — | Toast; close confirm; refetch |

### Frontend wiring

- API client function: `deletePosition(id)`.
- Hook: `useDeletePosition()` — invalidates `['positions']`.
- Used by: `PositionRowActions.tsx` Delete dropdown item, **only enabled** when
  `employees_count === 0`.

---

# Cross-cutting

## Server translation keys (M005, already shipped)

`position.created`, `position.updated`, `position.deleted`, `position.not_found`,
`position.name_exists` (if applicable). Resolved server-side from
`apps/api/src/i18n/{en,ar}/position.json`. The frontend renders `response.message` directly.
