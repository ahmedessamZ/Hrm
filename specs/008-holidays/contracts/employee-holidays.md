# Employee Holidays Contract

**Base path:** `/api/v1/employee/holidays`
**Guards:** `JwtAuthGuard` + `EmployeeGuard`
**Controller:** `apps/api/src/holiday/holiday-employee.controller.ts`

---

## GET `/api/v1/employee/holidays` — List holidays visible to the employee

No permission key required — `EmployeeGuard` alone is sufficient. The endpoint auto-filters to the authenticated employee's department (via `Employee.departmentId` from `@CurrentUser()`).

### Query

| Param | Type | Required | Default | Notes |
|---|---|---|---|---|
| `year` | integer (1900–2100) | no | current year (server TZ) | Resolves recurring holidays against this year; Feb 29 → Feb 28 rule applies. |
| `upcoming` | boolean | no | `false` | If true, further restricts to holidays whose resolved `date` OR resolved `end_date` is ≥ today. |

### Response — `200 OK` (non-paginated)

```json
{
  "status": true,
  "message": "Holidays retrieved successfully",
  "data": [
    {
      "id": "uuid",
      "name": "National Day",
      "date": "2025-09-23",
      "end_date": null,
      "description": "National Day celebration",
      "type": "national",
      "is_recurring": true,
      "color": "#3B82F6"
    },
    {
      "id": "uuid",
      "name": "Eid al-Fitr",
      "date": "2025-03-30",
      "end_date": "2025-04-01",
      "description": "Eid al-Fitr — 3 days",
      "type": "religious",
      "is_recurring": false,
      "color": "#3B82F6"
    }
  ]
}
```

Notes on the response shape:

- Slim serializer — admin-only fields (`is_paid`, `departments`, `is_active`, `created_at`, `updated_at`) are omitted.
- For recurring holidays, the `date` and `end_date` fields are the **materialized** dates against the requested year (with Feb 29 → Feb 28 substitution when applicable), not the stored month-day's original year.
- Sorted ascending by materialized `date`, then `id` (stable).
- Not paginated — dataset is bounded (≤50 active holidays per year).

### Errors

- `401` — missing/invalid token
- `403` — not an employee
- `422` — invalid query

### Service behavior

1. Resolve `department_id` from `@CurrentUser()` (look up `Employee` row by `user.id`, read `departmentId`).
2. Call the repository with filters: `department_id` (containment + null), `year`, `is_active = true`.
3. For each returned row, materialize the date (Feb 29 rule). If the row is multi-day, materialize both `date` and `end_date`.
4. If `upcoming=true`, filter to rows where `materializedDate >= today` OR `materializedEndDate >= today`. `today` = server-local date.
5. Sort ascending by materialized date, then id.
6. Return via `HolidayEmployeeSerializer`.

### Edge cases

- Employee has no `department_id` — endpoint still returns company-wide holidays (`departments` is null). Department-scoped holidays are never shown.
- Year without any holidays — returns empty `data: []`.
- `upcoming=true` and no future holidays — returns empty `data: []`.
- In-progress multi-day holiday (`date <= today <= end_date`) with `upcoming=true` — returned (qualifies via `end_date >= today`).
