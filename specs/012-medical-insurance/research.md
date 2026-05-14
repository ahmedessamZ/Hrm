# Research: M12 — Medical Insurance API

**Status**: Complete — no unknowns remain after clarification session (2026-04-23).

---

## Decisions

### 1. Cost Fields — Required vs Nullable

- **Decision**: `annual_cost` and `monthly_cost` are required numeric fields; zero is a valid "not yet determined" value.
- **Rationale**: Matches the Prisma schema default of `0`. Avoids nullable complexity on numeric fields. Zero is semantically meaningful ("cost unknown / free").
- **Alternatives considered**: Nullable Decimal — rejected because it adds null-checks throughout serializers and frontend without meaningful semantic difference.

### 2. Employee Existence Check on Lookup Endpoint

- **Decision**: `GET /employee/:employeeId` returns 404 if the employee does not exist (not an empty array).
- **Rationale**: Consistent with the pattern used by all other lookup-by-employee endpoints in the codebase (assets, attendance, requests). Prevents clients from misreading "no records" as "employee exists but has no insurance".
- **Alternatives considered**: Empty array regardless — rejected for the reason above.

### 3. Delete Strategy

- **Decision**: Hard delete — records are permanently removed from the database.
- **Rationale**: The spec explicitly states "deletes the record permanently". No `deleted_at` column is in the Prisma model. Medical records are corrected by creating new ones; accidental entries can be removed by hard delete.
- **Alternatives considered**: Soft delete — rejected because the spec's Prisma model has no `deleted_at` field and compliance concerns are addressed via deactivation dates.

### 4. Search Behavior

- **Decision**: Case-insensitive substring match (contains) on employee name.
- **Rationale**: Consistent with how employee search works in M04, M09 (recruitment), and other list endpoints across the codebase. Uses Prisma `mode: 'insensitive'` with `contains`.
- **Alternatives considered**: Starts-with — rejected as less flexible for HR searching partial names.

### 5. Editing Deactivated Records

- **Decision**: Updates are allowed on records with past `deactivation_date`.
- **Rationale**: HR admins need to correct historical data (wrong cost, wrong dates). Locking deactivated records adds complexity with no stated business benefit.
- **Alternatives considered**: Lock with 422 on edit — rejected; no business rule requiring it was identified.

---

## Existing Patterns Confirmed

- **Guard setup**: `AdminGuard` + `PermissionsGuard` (not `JwtAuthGuard` directly — it's a global `APP_GUARD`). Pattern confirmed from recruitment and asset controllers.
- **Serializer pattern**: Separate serializer function per resource shape. Confirmed from `job-category.serializer.ts`, `job-application.serializer.ts`.
- **Prisma Decimal**: Must call `Number(record.annualCost)` in serializer — Prisma returns `Decimal` objects for `@db.Decimal` fields.
- **Date-only fields**: Prisma returns `Date` objects for `@db.Date` fields. Serializer must format as `YYYY-MM-DD` via `.toISOString().split('T')[0]`.
- **Permissions**: `PERMISSIONS.MEDICAL_RECORDS_*` are already defined in `src/rbac/constants/permissions.ts`. No changes needed there.
- **Employee lookup pattern**: Use `prisma.employee.findUnique({ where: { id, deletedAt: null } })` to respect soft-deletes on the Employee model.
