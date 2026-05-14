# Quickstart: M12 — Medical Insurance API

## Prerequisites

- M04 (Employee API) must be complete and migrated — `MedicalRecord` has a FK to `employees`.
- Local PostgreSQL running and `apps/api/.env` configured.

## Implementation Order

1. Update Prisma schema → migrate → generate client
2. Create DTOs (`@hrm/dto`) and types (`@hrm/types`)
3. Build serializer, service, controller, module
4. Register in AppModule
5. Write unit tests

## Key Commands

```bash
# From apps/api/
npx prisma migrate dev --name m12_medical_records
npx prisma generate

# Build shared packages after editing them
pnpm --filter @hrm/dto build
pnpm --filter @hrm/types build

# Run unit tests
pnpm --filter api test -- --testPathPattern=medical-record
```

## Gotchas

- **Decimal fields**: Prisma returns `Decimal` objects for `annualCost` / `monthlyCost`. Serialize as `Number(record.annualCost)`.
- **Date-only fields**: `activationDate` and `deactivationDate` are `Date` objects from Prisma. Serialize as `record.activationDate?.toISOString().split('T')[0] ?? null`.
- **Route order**: Register `GET employee/:employeeId` BEFORE `GET :id` in the controller, otherwise NestJS may route requests incorrectly.
- **Employee soft-delete**: When checking employee existence, always filter `deletedAt: null` to exclude soft-deleted employees.
- **Permissions**: `PERMISSIONS.MEDICAL_RECORDS_*` are already seeded in `src/rbac/constants/permissions.ts` — no changes needed.
- **Global JwtAuthGuard**: Do not add `JwtAuthGuard` to the controller — it's a global `APP_GUARD` in `AppModule`. Only add `AdminGuard` and `PermissionsGuard`.
