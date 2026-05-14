# M05 Quickstart — Departments & Positions

Minimal end-to-end flow for bringing up the feature and verifying it works.

## Prerequisites

- Local PostgreSQL running on port 5432 (see `apps/api/.env`)
- M01–M04 migrations applied; seed data in place (admin user + default role with all permissions)
- `pnpm install` at repo root

## 1. Apply the M05 migration

```bash
cd apps/api
pnpm prisma migrate dev --name m05_departments_positions
```

This runs `20260419_m05_departments_positions/migration.sql`, which:
- Adds `description`, `parent_id`, `deleted_at` to `departments`
- Adds self-FK on `departments.parent_id`
- Adds `description`, `deleted_at` to `positions`
- Creates indexes on `parent_id`, `deleted_at` (both tables)

Verify:
```sql
\d departments
\d positions
```

## 2. Start the API

```bash
# from repo root
pnpm dev
```

Expected startup log excerpt:
```
[Nest] DepartmentModule dependencies initialized
[Nest] PositionModule dependencies initialized
[RouterExplorer] Mapped {/api/v1/admin/departments, GET} route
[RouterExplorer] Mapped {/api/v1/admin/departments, POST} route
... (11 routes total for the two modules)
```

## 3. Log in as admin (grab a token)

```bash
curl -i -c /tmp/hrm.cookies -X POST http://localhost:3000/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -d '{ "email": "admin@example.com", "password": "<seeded-password>" }'
```

Cookies `hrm_access_token` and `hrm_refresh_token` are saved to `/tmp/hrm.cookies`.

## 4. Create a department

```bash
curl -b /tmp/hrm.cookies -X POST http://localhost:3000/api/v1/admin/departments \
  -H 'Content-Type: application/json' \
  -d '{ "name": "Engineering", "description": "Software engineering team" }'
```

Expected: `201` with the `DepartmentResource` envelope (see `contracts/examples/responses.md`).

## 5. Create a child department

```bash
PARENT_ID=<id from step 4>
curl -b /tmp/hrm.cookies -X POST http://localhost:3000/api/v1/admin/departments \
  -H 'Content-Type: application/json' \
  -d "{ \"name\": \"Backend Team\", \"parent_id\": \"$PARENT_ID\" }"
```

Expected: `201`. Response `data.parent` is `{ id, name }` for Engineering.

## 6. List with tree view

```bash
curl -b /tmp/hrm.cookies \
  'http://localhost:3000/api/v1/admin/departments?include_children=true'
```

Expected: Engineering appears with its `children` array populated.

## 7. Attempt a circular update (should fail)

```bash
CHILD_ID=<id from step 5>
curl -i -b /tmp/hrm.cookies -X PUT http://localhost:3000/api/v1/admin/departments/$PARENT_ID \
  -H 'Content-Type: application/json' \
  -d "{ \"parent_id\": \"$CHILD_ID\" }"
```

Expected: `409` with `errors.parent_id: ["Cannot set parent to self or descendant"]`.

## 8. Create a position

```bash
curl -b /tmp/hrm.cookies -X POST http://localhost:3000/api/v1/admin/positions \
  -H 'Content-Type: application/json' \
  -d "{ \"name\": \"Backend Developer\", \"department_id\": \"$CHILD_ID\" }"
```

Expected: `201` with `department: { id, name: "Backend Team" }`.

## 9. Attempt to delete a department with positions (should fail)

```bash
curl -i -b /tmp/hrm.cookies -X DELETE http://localhost:3000/api/v1/admin/departments/$CHILD_ID
```

Expected: `409` with `errors.positions_count: 1`.

## 10. Soft-delete the position, then the department

```bash
POS_ID=<id from step 8>
curl -i -b /tmp/hrm.cookies -X DELETE http://localhost:3000/api/v1/admin/positions/$POS_ID   # 200
curl -i -b /tmp/hrm.cookies -X DELETE http://localhost:3000/api/v1/admin/departments/$CHILD_ID # 200
```

Verify with the DB:
```sql
SELECT id, name, deleted_at FROM positions WHERE id = '<POS_ID>';
SELECT id, name, deleted_at FROM departments WHERE id = '<CHILD_ID>';
```
Both rows should have `deleted_at` set and should not appear in subsequent list queries.

## 11. Run the unit tests

```bash
cd apps/api
pnpm test department position
```

Expected: all `department.service.spec.ts` and `position.service.spec.ts` suites pass.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `403 Insufficient permissions` on every call | Admin user's role is missing `departments.*` / `positions.*` permissions — re-run the RBAC seeder |
| `404` on `/api/v1/admin/departments` | `DepartmentModule` not imported in `app.module.ts` |
| Migration fails: "column parent_id already exists" | An earlier M05 migration attempt left partial state — drop the migration row from `_prisma_migrations` and re-run `migrate dev` |
| Circular check always returns 409 on normal updates | Ensure the walk starts from the **proposed** parent, not from the updated department |
