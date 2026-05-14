# Quickstart: M09 — Recruitment API

## Prerequisites

- M01 (Project Setup) — `complete`
- M02 (Authentication) — `complete`
- M03 (RBAC & Permissions) — `complete`
- M05 (Departments & Positions) — `complete`
- Local PostgreSQL running on port 5432
- `.env` configured at `apps/api/.env`

## Install New Dependency

```bash
cd apps/api
pnpm add @nestjs/event-emitter
```

## Run Migration

```bash
cd apps/api
pnpm prisma migrate dev --name m09_recruitment
```

## Run Seed (adds 6 default pipeline stages)

```bash
cd apps/api
pnpm prisma db seed
```

## Start Dev Server

```bash
# From monorepo root
pnpm dev
```

## Verify

```bash
# List public jobs (no auth)
curl http://localhost:3000/api/v1/careers

# List admin jobs (requires JWT cookie or Bearer token)
curl http://localhost:3000/api/v1/admin/recruitment/jobs \
  -H "Authorization: Bearer <access_token>"

# List pipeline stages (should return 6 seeded stages)
curl http://localhost:3000/api/v1/admin/recruitment/stages \
  -H "Authorization: Bearer <access_token>"
```

## Run Tests

```bash
cd apps/api
pnpm test src/recruitment
```

## Key Environment Variables

No new env vars required for M09. Email is handled by the existing `MailService` stub. `STORAGE_DRIVER` (already set) controls CV upload destination.

## Permissions Required

An admin user needs at least `recruitment.view` to read any recruitment data. Assign via the RBAC module (M03) seeded roles, or via the admin panel once M19+ frontend is built.

Default role → permission mappings (seeded in M03):
- `super_admin` → all permissions including all `recruitment.*`
- `hr_manager` → `recruitment.view`, `recruitment.create`, `recruitment.update`, `recruitment.delete`, `recruitment.manage-pipeline`
