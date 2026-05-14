# M08 — Holiday API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M03
**Required by:** M26

---

## Spec

Simple CRUD module for managing company holidays. HR Admins can create, update, and delete holidays that apply company-wide or to specific departments. Holidays can be recurring (annual, repeats every year) or one-time. The holiday calendar is consumed by the leave request module (M07) to exclude holidays from leave day calculations and prevent employees from requesting leave on holiday dates. Year filtering returns recurring holidays for any year and one-time holidays for the exact year requested.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT with guards (JwtAuthGuard, AdminGuard, EmployeeGuard, RolesGuard).

---

## Clarifications

### Session 2026-04-21

- Q: Should a holiday be scoped to one department or to multiple departments? → A: Multiple departments per holiday (JSONB array of department UUIDs; null = company-wide)
- Q: How should multi-day holidays (with `end_date`) be represented to M07's leave-day calculator? → A: `getHolidayDatesForRange()` expands them into every date from `date` to `end_date` inclusive, returning a flat `Date[]`
- Q: How should a recurring holiday stored on Feb 29 resolve in non-leap years? → A: Resolve to Feb 28 (applies to year-filter queries, employee list, and `getHolidayDatesForRange()`)
- Q: What does `is_active = false` mean across the read paths? → A: Inactive holidays are excluded from employee list and `getHolidayDatesForRange()`; admin list excludes them by default but accepts `include_inactive=true` to return all
- Q: Does `GET /api/v1/employee/holidays` return the full year or only upcoming holidays? → A: Default is full year (per `year` param, default current year); accepts `upcoming=true` to filter to today-onward
- Q: Are e2e and controller-layer tests part of M08's deliverable? → A: No — deferred to M32 (Testing & Security) per Constitution Principle V. Service-level unit tests (`holiday.service.spec.ts`, `holiday.repository.spec.ts`, `prisma-holiday-lookup.service.spec.ts`) cover the same logic paths (404, 422 validation, department filtering, Feb 29, multi-day expansion, `is_active` exclusion, duplicate warning)

---

## Scope

### In scope
- Admin: list all holidays (with year and department filters)
- Admin: create holiday (recurring or one-time, company-wide or scoped to one-or-more departments)
- Admin: view holiday detail
- Admin: update holiday
- Admin: delete holiday
- Employee: list holidays for a given year (default current year) or only upcoming (today-onward) via `upcoming=true` — read-only, for portal display
- Recurring vs one-time distinction for year filtering
- Company-wide (`departments` is null) vs multi-department-scoped holidays (JSONB array of department UUIDs)
- Used by M07 to exclude holidays from leave day calculations

### Out of scope
- Holiday import from external calendars
- Regional/country holiday templates
- Holiday approval workflow
- Public API for holidays (no public endpoints)
- Paid vs unpaid distinction (all holidays are paid in this version)

---

## Database Tables

### `holidays` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL |
| `date` | DATE | NOT NULL |
| `end_date` | DATE | NULLABLE (for multi-day holidays) |
| `description` | TEXT | NULLABLE |
| `type` | ENUM(public, religious, national, company) | NOT NULL, default public |
| `is_recurring` | BOOLEAN | NOT NULL, default false |
| `is_paid` | BOOLEAN | NOT NULL, default true |
| `departments` | JSONB | NULLABLE (array of dept UUIDs; null = company-wide) |
| `color` | VARCHAR(7) | DEFAULT '#3B82F6' (hex for calendar UI) |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally) + PermissionsGuard)

| Method | Path | Description | Required permission |
|---|---|---|---|
| GET | `/api/v1/admin/holidays` | List all holidays (filterable) | `HOLIDAYS_VIEW` |
| POST | `/api/v1/admin/holidays` | Create holiday | `HOLIDAYS_CREATE` |
| GET | `/api/v1/admin/holidays/:id` | Get holiday detail | `HOLIDAYS_VIEW` |
| PUT | `/api/v1/admin/holidays/:id` | Update holiday | `HOLIDAYS_UPDATE` |
| DELETE | `/api/v1/admin/holidays/:id` | Delete holiday | `HOLIDAYS_DELETE` |

### Employee Endpoints (guards: `EmployeeGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/holidays` | List holidays for the employee (default: full current year; pass `upcoming=true` for today-onward only) |

---

## Query Parameters

### GET `/api/v1/admin/holidays`

| Param | Type | Description |
|---|---|---|
| `year` | number | Filter by year. Recurring holidays match any year. One-time match exact year. |
| `department_id` | UUID | Filter by department (matches holidays whose `departments` array contains this UUID, plus company-wide holidays where `departments` is null) |
| `is_recurring` | boolean | Filter recurring or one-time holidays |
| `search` | string | Search by name |
| `include_inactive` | boolean | If true, returns active + inactive holidays. Default: false (active only). |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 20, max: 100 |

### GET `/api/v1/employee/holidays`

| Param | Type | Description |
|---|---|---|
| `year` | number | Filter by year. Default: current year |
| `upcoming` | boolean | If true, restrict results to holidays on or after today (within the resolved year). Default: false. |

Employee endpoint auto-filters by the employee's `department_id`: returns company-wide holidays (`departments` is null) + holidays whose `departments` array contains the employee's department UUID.

---

## Resource Shape (JSON examples)

### HolidayResource (company-wide)

```json
{
  "id": "uuid",
  "name": "National Day",
  "date": "2025-09-23",
  "description": "National Day celebration",
  "is_recurring": true,
  "departments": null,
  "created_at": "2024-01-01T00:00:00.000Z",
  "updated_at": "2024-01-01T00:00:00.000Z"
}
```

### HolidayResource (department-scoped, one or more departments)

```json
{
  "id": "uuid",
  "name": "Engineering & Design Off-site Day",
  "date": "2025-03-15",
  "description": "Annual engineering & design off-site",
  "is_recurring": false,
  "departments": [
    { "id": "uuid-eng", "name": "Engineering" },
    { "id": "uuid-design", "name": "Design" }
  ],
  "created_at": "2025-01-10T00:00:00.000Z",
  "updated_at": "2025-01-10T00:00:00.000Z"
}
```

### Standard List Response

```json
{
  "status": true,
  "message": "Holidays retrieved successfully",
  "data": [ "...HolidayResource[]" ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 12,
    "totalPages": 1
  }
}
```

### Employee Holiday List Response (non-paginated, sorted by date ascending)

```json
{
  "status": true,
  "message": "Holidays retrieved successfully",
  "data": [
    {
      "id": "uuid",
      "name": "National Day",
      "date": "2025-09-23",
      "description": "National Day celebration",
      "is_recurring": true
    },
    {
      "id": "uuid",
      "name": "New Year's Day",
      "date": "2026-01-01",
      "description": "New Year's Day",
      "is_recurring": true
    }
  ]
}
```

---

## Validation Rules

### Create Holiday (CreateHolidayDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255 |
| `date` | required, isDate (YYYY-MM-DD format) |
| `end_date` | optional, isDate, must be >= date |
| `description` | optional, string, maxLength: 500 |
| `type` | required, isEnum: public, religious, national, company |
| `is_recurring` | required, boolean |
| `is_paid` | optional, boolean, default: true |
| `departments` | optional, array of UUIDs, each must exist in departments |
| `color` | optional, string, maxLength: 7, matches hex format |
| `is_active` | optional, boolean, default: true |

### Update Holiday (UpdateHolidayDto)

| Field | Rules |
|---|---|
| `name` | optional, string, maxLength: 255 |
| `date` | optional, isDate (YYYY-MM-DD format) |
| `end_date` | optional, isDate, must be >= date |
| `description` | optional, string, maxLength: 500 |
| `type` | optional, isEnum: public, religious, national, company |
| `is_recurring` | optional, boolean |
| `is_paid` | optional, boolean |
| `departments` | optional, array of UUIDs, each must exist in departments (pass null to make company-wide) |
| `color` | optional, string, maxLength: 7, matches hex format |
| `is_active` | optional, boolean |

---

## Business Rules

1. **Year Filtering Logic:**
   - When `year` param is provided:
     - Recurring holidays: return regardless of the stored date's year (match month-day only)
     - One-time holidays: return only if the stored date's year matches exactly
   - When no `year` param: return all holidays
   - **Leap day (Feb 29) rule:** A recurring holiday stored as Feb 29 resolves to **Feb 28** in non-leap years. This applies everywhere a recurring holiday is materialized against a target year — year-filter queries, the employee list endpoint, and `getHolidayDatesForRange()`. In leap years the date remains Feb 29.
2. **Department Filtering Logic:**
   - Holidays may be scoped to one or more departments via the `departments` JSONB array of department UUIDs. A null (or omitted) `departments` means company-wide.
   - When `department_id` param is provided: check if the holiday's `departments` JSON array contains that department ID, or if `departments` is null (company-wide). Return matching holidays.
   - For employee endpoint: auto-filter by the authenticated employee's `department_id` using the same JSONB containment logic.
3. **Company-wide Holidays:** When `departments` is null (or not provided) on creation, the holiday applies to all departments.
4. **Duplicate Prevention:** While not enforced by unique constraint (same date can have holidays for different departments), the service should warn (not block) if a holiday already exists for the same date and same scope (same department or company-wide).
5. **M07 Integration:** The holiday service must expose a method `getHolidayDatesForRange(startDate, endDate, departmentId?)` that returns a flat `Date[]` of every holiday date within the given range. Multi-day holidays (those with a non-null `end_date`) are **expanded inclusively**: a holiday with `date = 2025-06-16` and `end_date = 2025-06-18` contributes `[2025-06-16, 2025-06-17, 2025-06-18]` (only the subset that falls within `[startDate, endDate]` is returned). Recurring multi-day holidays are expanded per matching year in the range. Used by the leave request module to calculate `total_days` excluding holidays.
6. **Employee View:** Employee holiday list is a simple read-only endpoint. It returns holidays for the current year (or specified `year` param), filtered by the employee's department + company-wide. Sorted by date ascending. Not paginated (max ~50 holidays per year). When `upcoming=true` is passed, the response is further filtered to holidays whose resolved (possibly recurring-materialized) date is on or after today — for multi-day holidays, `end_date` on or after today also qualifies so in-progress holidays remain visible.
7. **Active / Inactive Holidays (`is_active`):**
   - `is_active = false` is a soft-deactivate flag (historical records kept, not returned in operational reads).
   - **Admin list (`GET /api/v1/admin/holidays`):** excludes inactive by default. Pass `include_inactive=true` to return active + inactive together.
   - **Admin detail (`GET /api/v1/admin/holidays/:id`):** always returns the holiday regardless of `is_active`.
   - **Admin update/delete:** always permitted on inactive holidays.
   - **Employee list (`GET /api/v1/employee/holidays`):** inactive holidays are always excluded.
   - **`getHolidayDatesForRange()` (M07 integration):** inactive holidays are always excluded — they do not affect leave-day calculations.

---

## NestJS Module Structure (file paths)

```
apps/api/src/holiday/
  holiday.module.ts
  holiday.controller.ts              # Admin CRUD endpoints
  holiday-employee.controller.ts     # Employee read-only endpoint
  holiday.service.ts
  holiday.repository.ts
  prisma-holiday-lookup.service.ts   # M07 HolidayLookupService adapter (US3)
  serializers/
    holiday.serializer.ts
    holiday-employee.serializer.ts   # Slim version for employee view
  tests/
    holiday.service.spec.ts
    holiday.repository.spec.ts
    prisma-holiday-lookup.service.spec.ts
# Zod schemas live in packages/dto/src/holiday/ (not duplicated as Nest-side wrappers)
# Controller specs + e2e specs deferred to M32 per Constitution Principle V
```

### Prisma Schema Addition

```
enum HolidayType {
  public
  religious
  national
  company

  @@map("holiday_type")
}

model Holiday {
  id          String      @id @db.Uuid
  name        String      @db.VarChar(255)
  date        DateTime    @db.Date
  endDate     DateTime?   @map("end_date") @db.Date
  description String?     @db.Text
  type        HolidayType @default(public)
  isRecurring Boolean     @default(false) @map("is_recurring")
  isPaid      Boolean     @default(true) @map("is_paid")
  departments Json?       @db.JsonB
  color       String?     @default("#3B82F6") @db.VarChar(7)
  isActive    Boolean     @default(true) @map("is_active")
  createdAt   DateTime    @default(now()) @map("created_at")
  updatedAt   DateTime    @updatedAt @map("updated_at")

  @@map("holidays")
}
```

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/holidays` returns active holidays only by default (excludes `is_active = false`)
- [ ] `GET /api/v1/admin/holidays?include_inactive=true` returns both active and inactive holidays
- [ ] `GET /api/v1/admin/holidays/:id` returns the holiday even if `is_active = false`
- [ ] `GET /api/v1/admin/holidays` returns paginated response with `meta` object
- [ ] `GET /api/v1/admin/holidays?year=2025` returns recurring holidays (any year) + one-time holidays from 2025 only
- [ ] `GET /api/v1/admin/holidays?year=2025` does NOT return one-time holidays from 2024 or 2026
- [ ] `GET /api/v1/admin/holidays?department_id=uuid` returns holidays whose `departments` array contains that UUID + company-wide holidays (`departments` is null)
- [ ] `GET /api/v1/admin/holidays?is_recurring=true` returns only recurring holidays
- [ ] `GET /api/v1/admin/holidays?search=national` searches by holiday name
- [ ] `GET /api/v1/admin/holidays/:id` returns holiday detail with hydrated `departments` array (or null for company-wide)
- [ ] `GET /api/v1/admin/holidays/:id` returns 404 for non-existent holiday
- [ ] `POST /api/v1/admin/holidays` creates a company-wide holiday when `departments` is omitted or null
- [ ] `POST /api/v1/admin/holidays` creates a multi-department holiday when `departments` is an array of one or more UUIDs
- [ ] `POST /api/v1/admin/holidays` with `is_recurring: true` marks it as annual recurring
- [ ] `POST /api/v1/admin/holidays` validates every UUID in `departments` exists; returns 422 if any are invalid
- [ ] `PUT /api/v1/admin/holidays/:id` updates holiday fields (partial update)
- [ ] `PUT /api/v1/admin/holidays/:id` can change `departments` to null (make company-wide) or to a new array
- [ ] `DELETE /api/v1/admin/holidays/:id` deletes the holiday
- [ ] `DELETE /api/v1/admin/holidays/:id` returns 404 for non-existent holiday
- [ ] `GET /api/v1/employee/holidays` returns holidays whose `departments` array contains the employee's `department_id` + company-wide holidays (`departments` is null)
- [ ] `GET /api/v1/employee/holidays` returns holidays sorted by date ascending
- [ ] `GET /api/v1/employee/holidays?year=2025` filters correctly with recurring logic
- [ ] `GET /api/v1/employee/holidays` defaults to full current year (returns holidays before and after today)
- [ ] `GET /api/v1/employee/holidays?upcoming=true` returns only holidays whose resolved date (or `end_date` for multi-day) is on or after today, within the resolved year
- [ ] `GET /api/v1/employee/holidays` does NOT return holidays whose `departments` array excludes the employee's department (and is non-null)
- [ ] `GET /api/v1/employee/holidays` does NOT return holidays with `is_active = false`
- [ ] `getHolidayDatesForRange()` does NOT return dates from holidays with `is_active = false`
- [ ] Holiday service exposes `getHolidayDatesForRange()` method for M07 integration
- [ ] `getHolidayDatesForRange()` expands multi-day holidays (with `end_date`) into every date from `date` to `end_date` inclusive
- [ ] `getHolidayDatesForRange()` truncates the expansion to the requested `[startDate, endDate]` window (dates outside are not returned)
- [ ] `getHolidayDatesForRange()` expands recurring multi-day holidays per matching year within the range
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] Any non-existent UUID in the `departments` array returns 422
- [ ] Unit tests cover year filtering logic (recurring vs one-time)
- [ ] Unit tests cover Feb 29 recurring holiday resolving to Feb 28 in non-leap years, and remaining Feb 29 in leap years (across list, employee list, and `getHolidayDatesForRange()`)
- [ ] Unit tests cover department filtering logic (department-specific + company-wide)
- [ ] Unit tests cover `getHolidayDatesForRange()` method, including multi-day expansion and recurring multi-day expansion across years
- [ ] E2E tests cover all admin CRUD endpoints (success, 401, 403, 404, 422)
- [ ] E2E tests cover employee holiday list endpoint

---

## Implementation Notes

- Year filtering for recurring holidays should compare only month and day: use PostgreSQL `EXTRACT(MONTH FROM date)` and `EXTRACT(DAY FROM date)` or filter in application code after fetching. When materializing a recurring Feb 29 date for a non-leap target year, substitute Feb 28.
- The `getHolidayDatesForRange(startDate, endDate, departmentId?)` method should be efficient (single query). For recurring holidays, generate the matching dates for the target year range.
- Employee holiday endpoint is intentionally NOT paginated (holidays per year are a small dataset). Return all matching holidays sorted by date.
- Department scope is stored as a JSONB array (`departments`) of department UUIDs on the Holiday model — not a Prisma `@relation`. Department objects in the response are hydrated via a separate `departments` lookup (`prisma.department.findMany({ where: { id: { in: holiday.departments } } })`). A null `departments` value means company-wide.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-04-21 | Clarifications ratified | 5 Q/A bullets applied; e2e deferral recorded |
| 2026-04-21 | Plan + research + tasks generated | 49-task breakdown across 6 phases, 3 user stories |
| 2026-04-21 | Analyze pass | 0 CRITICAL, 0 HIGH, 0 remaining MEDIUM after F1/F2/C2/U1 remediation |
| 2026-04-22 | Implementation complete | 274/274 tests pass (30 new M08 service tests + 6 adapter tests). Migration applied, GIN index present. Cross-module binding swap in `leave.module.ts` verified via full test suite. |
