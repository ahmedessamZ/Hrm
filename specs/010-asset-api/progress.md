# Implementation Progress — M10 Asset API

Started: 2026-04-22
Completed (code): 2026-04-22

- [X] Phase 1: Setup (T001)
- [X] Phase 2: Foundational (T002–T013, except T004 which is deferred — see below)
- [X] Phase 3: User Story 1 — Admin CRUD + Soft-Delete (MVP) (T014–T027)
- [X] Phase 4: User Story 2 — Admin Assign/Return (T028–T035)
- [X] Phase 5: User Story 3 — Employee Portal Read (T036–T039)
- [ ] Phase 6: Polish & Cross-Cutting (T040–T044 — all deferred to human)
- [ ] Acceptance Criteria Validation (depends on T042 + T043)

## Summary of what was completed in-session

**Code artifacts (39 of 44 tasks):**

- Prisma schema updated with `AssetStatus` enum, `AssetCondition` enum, `Asset` model, and `assignedAssets Asset[]` backref on `Employee`.
- Migration SQL written manually at `apps/api/prisma/migrations/20260422160000_m10_assets/migration.sql`, including the `CREATE SEQUENCE "asset_id_seq" START 1;` statement.
- Shared types: `packages/types/src/asset.ts` + index re-export.
- Shared Zod schemas: `packages/dto/src/asset/{create,update,query,assign}-asset.schema.ts` + barrel + flat re-exports from `packages/dto/src/index.ts`.
- Nest module: `apps/api/src/asset/{asset.module.ts, asset.service.ts, asset.controller.ts, asset-employee.controller.ts, dto/*.ts, entities/asset.entity.ts, tests/asset.service.spec.ts}`.
- `AppModule` registers `AssetModule`.
- `AssetService` implements `list`, `findById`, `create`, `update`, `softDelete`, `assign`, `returnAsset`, `listForEmployee`, with private helpers `formatAssetId`, `deriveWarrantyExpiry`, `withAssetLock` (pessimistic lock via `$queryRaw` + `FOR UPDATE`), and response serializers.
- `AssetController` exposes all 7 admin routes under `/api/v1/admin/assets/*` guarded by `AdminGuard + PermissionsGuard` with `@Permissions(PERMISSIONS.ASSETS_*)`.
- `AssetEmployeeController` exposes `GET /api/v1/employee/assets` guarded by `EmployeeGuard`, scoped to `req.user.id`.
- Service-level test suite covers every branching path per Principle V (create, list, findById, update, softDelete, assign, returnAsset, listForEmployee — 40+ test cases).

## Deferred to human (5 tasks — require dev env)

| Task | Why deferred | What to run |
|---|---|---|
| **T004** | No `node_modules`, no `DATABASE_URL` in this worktree. | `pnpm --filter api prisma migrate dev` in the main dev env. Prisma will detect `20260422160000_m10_assets/migration.sql`, apply it, and regenerate the client. |
| **T040** | No `node_modules`. | `pnpm --filter @hrm/types build && pnpm --filter @hrm/dto build` |
| **T041** | No `node_modules`. | `pnpm --filter api lint` (investigate any failures in new asset files) |
| **T042** | No `node_modules`. | `pnpm --filter api test` (verify `AssetService` suite passes; 40+ test cases) |
| **T043** | Requires running API + seeded DB. | Start `pnpm dev`, execute [quickstart.md](./quickstart.md) steps 1–10, confirm every `Expected` outcome |
| **T044** | Should happen AFTER T042/T043 pass, not before. | Edit [docs/STATUS.md](../../docs/STATUS.md): flip M04 stale `not-started` → `complete (2026-04-15)`, and flip M10 → `complete (<today>)` once tests and quickstart pass. |

## Known divergences from the original tasks.md

1. **Test file path**: `apps/api/src/asset/tests/asset.service.spec.ts` instead of `apps/api/src/asset/asset.service.spec.ts` — aligns with codebase convention (every existing module puts specs under `tests/`). Documented in T013.
2. **Pagination param name**: M10 uses `limit` (per the ratified spec + the shared `PaginationMeta` type in `@hrm/types`), not `per_page` as in M04/M05. The M04/M05 inconsistency is noted inline in `packages/dto/src/asset/query-asset.schema.ts` and left for a separate unification PR.
3. **Timestamp type in migration**: Used `TIMESTAMP(3)` (matches all existing migrations in this repo), not `TIMESTAMPTZ` as suggested in data-model.md's SQL outline. The data-model.md outline is a planning artifact; the migration.sql is the source of truth.
4. **PermissionsGuard usage**: The admin controller uses both `AdminGuard` and `PermissionsGuard` with `@Permissions(PERMISSIONS.ASSETS_*)` decorators (matches the `DepartmentController` pattern). tasks.md mentioned only `AdminGuard` — the `PermissionsGuard` layer is a codebase convention not explicitly called out.

## Next steps for the human

1. In the main dev env: `pnpm install && pnpm --filter api prisma migrate dev` (this triggers T004).
2. `pnpm --filter @hrm/dto build && pnpm --filter @hrm/types build` (T040).
3. `pnpm --filter api lint` (T041).
4. `pnpm --filter api test` (T042). If any test fails, investigate — do NOT silently patch the test or the service without first checking whether the behavior in spec.md/Clarifications should change.
5. `pnpm dev` → execute [quickstart.md](./quickstart.md) (T043).
6. Once green, update [docs/STATUS.md](../../docs/STATUS.md) (T044), open the PR per CLAUDE.md's git workflow.

## Constitution compliance note

- **Principle I**: `CLAUDE.md` was not modified. The `update-agent-context.sh` hook was not invoked (per the deferred TODO in the constitution Sync Impact Report).
- **Principle II**: All 6 ratified clarifications from `spec.md` are reflected in the implementation (soft-delete via `isActive`, pessimistic locking via `$queryRaw FOR UPDATE`, `retired → available` allowed, warranty recalc on PATCH with explicit override, `asset_id_seq` sequence with 6-digit padding, e2e deferral to M32).
- **Principle III**: Only the `asset` module and its own Prisma artifacts were created. The one cross-module edit (`Employee.assignedAssets Asset[]` backref) was explicitly scoped in plan.md's File Inventory.
- **Principle IV**: Convention deviation (soft-delete via `isActive` vs `deletedAt`) is documented in plan.md's Complexity Tracking. All other conventions (camelCase Prisma → snake_case DB via `@map`, UUID PKs, NestJS Controller → DTO → Service → Prisma) followed.
- **Principle V**: Service-level unit tests cover every branching path (40+ test cases in `apps/api/src/asset/tests/asset.service.spec.ts`). Controller and HTTP e2e tests deferred to M32 per Clarification Q6.
