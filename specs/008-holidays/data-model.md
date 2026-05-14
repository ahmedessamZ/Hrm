# M08 Data Model

**Feature:** M08 — Holiday API
**Date:** 2026-04-21
**Scope:** 1 new Prisma model, 1 new enum, 1 GIN index, zero cross-module schema edits.

---

## Prisma Schema Additions

Add the following to `apps/api/prisma/schema.prisma`. No existing models are modified in schema.prisma (the `leave.module.ts` provider-swap is a DI change, not a schema change).

```prisma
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
  isPaid      Boolean     @default(true)  @map("is_paid")
  departments Json?       @db.JsonB
  color       String?     @default("#3B82F6") @db.VarChar(7)
  isActive    Boolean     @default(true) @map("is_active")
  createdAt   DateTime    @default(now()) @map("created_at")
  updatedAt   DateTime    @updatedAt       @map("updated_at")

  @@index([date])
  @@index([isRecurring])
  @@index([isActive])
  @@map("holidays")
}
```

The `@@map("holiday_type")` on the enum matches the PostgreSQL type name convention used elsewhere in the schema (e.g., `work_plan_type`, `request_status`).

The composite `@@index([date])` accelerates year-filter and `getHolidayDatesForRange()` queries. `@@index([isActive])` helps the default admin list (inactive-exclusion) and employee list.

---

## Migration SQL supplement

Prisma's generated migration will create the table and indexes above. **Add manually to the migration file** (because Prisma does not generate GIN indexes on JSONB columns):

```sql
-- Fast JSONB containment for department filtering (departments @> '["uuid"]')
CREATE INDEX idx_holidays_departments_gin ON holidays USING GIN (departments jsonb_path_ops);
```

This index is required by Decision 9 (raw-SQL containment query). `jsonb_path_ops` is the smaller/faster operator class appropriate for `@>` containment.

---

## Field Reference

| Field | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NO | `gen_random_uuid()` | PK |
| `name` | VARCHAR(255) | NO | — | Holiday display name |
| `date` | DATE | NO | — | Start date. For recurring holidays, month-day is authoritative; year is decorative except that Feb 29 is honored in leap years. |
| `end_date` | DATE | YES | NULL | Inclusive end date for multi-day holidays. Invariant: `end_date >= date`. NULL = single-day. |
| `description` | TEXT | YES | NULL | Optional description (≤500 chars enforced at DTO) |
| `type` | ENUM(`holiday_type`) | NO | `public` | One of: `public`, `religious`, `national`, `company` |
| `is_recurring` | BOOLEAN | NO | `false` | If true, the holiday recurs every year (month-day match) |
| `is_paid` | BOOLEAN | NO | `true` | Always true in this version per spec's out-of-scope list; column kept for forward compatibility |
| `departments` | JSONB | YES | NULL | Array of department UUIDs as JSON strings, e.g. `["uuid1","uuid2"]`. NULL = company-wide. |
| `color` | VARCHAR(7) | YES | `#3B82F6` | Hex color for calendar UI (M26) |
| `is_active` | BOOLEAN | NO | `true` | Soft-deactivate flag (see Decision 6) |
| `created_at` | TIMESTAMP | NO | `now()` | Audit |
| `updated_at` | TIMESTAMP | NO | `@updatedAt` | Audit |

---

## Invariants

1. **`end_date >= date`** — enforced at the DTO layer (Zod refinement). No DB CHECK constraint (consistent with the rest of the schema, which places validation at the service boundary).
2. **Recurring year-spanning forbidden** — if `is_recurring = true` and `end_date` is not null, then `extract(year from date) = extract(year from end_date)`. Enforced at the DTO layer. Rationale: a recurring multi-day holiday that crosses years cannot be cleanly materialized against a single target year (see research.md Decision 5).
3. **`departments` contents are department UUIDs that exist in the `departments` table** — enforced at the service layer (cross-reference check, not a DB FK since the column is JSONB).
4. **`color` matches `#[0-9A-Fa-f]{6}`** — enforced at the DTO layer.
5. **No `tenant_id`** — per Constitution Principle IV and CLAUDE.md.

---

## Query Patterns

### Admin list with optional `department_id` filter

When `department_id` is absent:

```typescript
prisma.holiday.findMany({
  where: {
    ...(year ? {
      OR: [
        { isRecurring: true },
        { date: { gte: new Date(`${year}-01-01`), lte: new Date(`${year}-12-31`) } },
      ],
    } : {}),
    ...(is_recurring !== undefined ? { isRecurring: is_recurring } : {}),
    ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    ...(!includeInactive ? { isActive: true } : {}),
  },
  orderBy: { date: 'asc' },
  skip: (page - 1) * perPage,
  take: perPage,
});
```

When `department_id` IS present, use `$queryRaw` for JSONB containment:

```typescript
prisma.$queryRaw<Holiday[]>`
  SELECT * FROM holidays
  WHERE (departments IS NULL OR departments @> to_jsonb(ARRAY[${departmentId}::uuid]::uuid[]))
    ${year ? Prisma.sql`AND (is_recurring = true OR EXTRACT(YEAR FROM date) = ${year})` : Prisma.empty}
    ${isRecurring !== undefined ? Prisma.sql`AND is_recurring = ${isRecurring}` : Prisma.empty}
    ${search ? Prisma.sql`AND name ILIKE ${'%' + search + '%'}` : Prisma.empty}
    ${!includeInactive ? Prisma.sql`AND is_active = true` : Prisma.empty}
  ORDER BY date ASC
  OFFSET ${(page - 1) * perPage} LIMIT ${perPage}
`;
```

A parallel `COUNT(*)` query supplies the pagination `total`.

### Employee list

Same shape as admin list with `department_id` filter, but:

- `year` defaults to current year if omitted.
- `is_active = true` is hard-coded (no opt-out).
- No pagination.
- Sorted ascending by materialized date.
- Followed by application-side materialization (Feb 29 → Feb 28) and optional `upcoming=true` filter.

### `getHolidayDatesForRange(startDate, endDate, departmentId?)`

1. Fetch all holidays matching `(is_active = true)` AND (department filter, if any) AND (date-or-recurring falls within `[startDate, endDate]` window).
2. For each year touched by the window (`startDate.year` .. `endDate.year` inclusive), call `expand(holiday, year, startDate, endDate)` (see research.md Decision 5) and flatten the resulting `Date[]` arrays.

---

## Relationship Notes

- No `@relation` on the Holiday model. `departments` is a JSONB UUID array, hydrated at the serializer layer (see research.md Decision 2).
- The `Department` model is unchanged. No `Department.holidays` reverse relation.
- The `Employee` model is unchanged. The employee's department is resolved from `Employee.departmentId` at the controller level when the authenticated user hits `GET /employee/holidays`.
