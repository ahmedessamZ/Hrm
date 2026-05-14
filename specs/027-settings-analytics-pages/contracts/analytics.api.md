# Contract: Analytics API (consumed from M15)

M027 does **not** create or modify any of these endpoints. This document is a frozen reference of the wire format the frontend depends on.

---

## GET `/admin/analytics/overview`

Returns the single-snapshot dashboard summary.

**Permission**: any authenticated admin (no specific RBAC permission per the M15 + M19 implementation).

**Request**: no body, no query params.

**200 Response**:

```json
{
  "status": true,
  "message": "Analytics overview retrieved",
  "data": {
    "headcount": 87,
    "is_working_day": true,
    "active_today": 72,
    "absent_today": 15,
    "pending_requests": 8,
    "open_positions": 4,
    "attendance_rate_this_month": 94.2,
    "upcoming_birthdays": [
      {
        "id": "01HF...",
        "name": "Sara Ahmed",
        "employee_id": "EMP012",
        "date_of_birth": "1995-04-11",
        "days_until": 3
      }
    ]
  }
}
```

**Type contract**: `@hrm/types` exports `AdminOverviewData` and `UpcomingBirthdayItem` matching this shape exactly. M027 uses those types verbatim.

**Errors**:

| Status | Cause | Frontend behavior |
|---|---|---|
| 401 | Missing/expired cookie | `apiFetch` auto-refresh; on failure redirect to login |
| 403 | Not an admin user | Should not occur from the admin dashboard |
| 5xx | Backend failure | Generic toast; existing StatGrid/Birthday components render their empty states |

**Caching strategy in M027**:
- Server-side SSR fetch on initial dashboard page load (M19 behavior, unchanged).
- Client-side `useAnalyticsOverview()` query with `refetchInterval: 5 * 60 * 1000` (5 minutes) and `refetchIntervalInBackground: false` (TanStack default — pauses when tab hidden).

---

## Endpoints needed but NOT available (deferred)

The original M027 spec named two charts that require endpoints M15 does not expose. Per the ratified clarification of 2026-05-11, M027 does NOT build these charts. The follow-up module that does will need:

| Method | Path | Returns |
|---|---|---|
| GET | `/admin/analytics/attendance-trend?days=30` | Array of `{ date: ISODate, rate: number /* 0–100 */ }` over the requested window. |
| GET | `/admin/analytics/request-breakdown` | Object grouped by `type` and `status`, e.g. `{ vacation: { pending: 3, approved: 12, rejected: 1 }, attendance: { ... } }`. |

This contract block is informational only — the implementer of M027 must NOT add these endpoints.

---

## Out of scope for M027 (NOT consumed)

- `GET /employee/dashboard` — the employee portal endpoint, owned by the portal module.
