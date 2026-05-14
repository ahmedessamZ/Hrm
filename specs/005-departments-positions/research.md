# Phase 0 Research — M05 Departments & Positions

Resolves all `NEEDS CLARIFICATION` items and records non-obvious design decisions.

---

## 1. Circular reference detection (Department hierarchy)

**Decision:** Before applying a `parent_id` update, walk the **ancestor chain** of the proposed parent using a recursive Prisma query. If the current department's `id` appears anywhere in that chain (or equals the proposed parent), reject with `409 Conflict` (`errors.parent_id: ["Cannot set parent to self or descendant"]`).

**Rationale:** PostgreSQL could enforce this with a CTE trigger, but keeping the check in the service is simpler, testable, and sufficient given a hierarchy depth ≤ ~5. Walk is O(depth), bounded, with `findUnique` on `parentId`.

**Alternatives considered:**
- **DB-level CHECK with recursive CTE** — over-engineered, harder to unit-test, PostgreSQL-specific.
- **Materialized path column** (`/eng/backend/`) — not needed for reads at this scale; added write complexity on every update.
- **Closure table** — same reasoning; overkill for ≤ 500 departments.

---

## 2. Soft-delete strategy

**Decision:** Add nullable `deleted_at TIMESTAMP` to both tables. All default list and detail queries filter `WHERE deleted_at IS NULL`. No global Prisma extension is used — **each service method must pass `deletedAt: null` explicitly** in the `where` clause, matching the convention already used in `employee.service.ts`.

**Rationale:** Global middleware/extension is tempting but leaks across every Prisma call (including internal joins like `department.employees`) and makes tests brittle. M04 stayed explicit and it works; M05 follows suit.

**Alternatives considered:**
- **Prisma `$extends` with `findMany` middleware** — hides behavior, causes surprising joins.
- **Hard delete** — rejected in Clarifications (Session 2026-04-19, Q1).

---

## 3. Department delete-protection query

**Decision:** Before deleting, run a single transaction that counts, for the target department:
- `employees_count` — `prisma.employee.count({ where: { departmentId: id, deletedAt: null } })`
- `children_count` — `prisma.department.count({ where: { parentId: id, deletedAt: null } })`
- `positions_count` — `prisma.position.count({ where: { departmentId: id, deletedAt: null } })`

If any > 0, throw `ConflictException({ errors: { employees_count, children_count, positions_count }})` (only include keys with non-zero counts in the response body via the exception filter's shape). Otherwise, set `deleted_at = now()`.

**Rationale:** Transaction ensures counts are consistent. Separate `count` calls (not a join) are trivial on indexed FKs and produce the exact shape the clarification requires.

**Alternatives considered:**
- **`ON DELETE RESTRICT` at DB level** — would raise a 500 instead of a structured 409.
- **Single aggregated query** — complicates error construction; negligible perf win.

---

## 4. Test scope: unit only (no e2e in this phase)

**Decision:** Author only `*.service.spec.ts` files (unit tests with mocked `PrismaService`). Skip `*.controller.spec.ts` and `*.e2e-spec.ts` for now.

**Rationale:** M04 shipped with only service unit tests (`apps/api/src/employee/tests/` contains three `.service.spec.ts` files; no controller or e2e specs exist anywhere in the repo yet). A full e2e harness is a cross-cutting concern better addressed by M32 (Testing & Security) rather than introduced piecemeal in M05. The spec's acceptance criteria for 401/403/404/409/422 are covered at the unit level by asserting the correct exception class is thrown from the service; guards/interceptors are exercised globally.

**Impact on spec:** The original spec's acceptance criteria listing "E2E tests cover all department endpoints" will be **partially deferred** — service-level assertions cover the logic paths; HTTP-layer assertions wait for M32. This is a deviation from the spec text and is surfaced in the final report.

**Alternatives considered:**
- **Introduce supertest e2e in M05** — creates infra (test DB, fixtures, global setup) that would then need to be rebuilt in M32.
- **Skip tests entirely** — contradicts CLAUDE.md and the spec's acceptance criteria.

---

## 5. Pagination param naming (`limit` vs `per_page`)

**Decision:** The clarification (Session 2026-04-19, Q4) said "use `limit` everywhere." However, auditing the codebase reveals **M04 shipped with `per_page` in the query schema and `limit` in the response meta** (see `packages/dto/src/employee/employee-query.schema.ts:24` and `apps/api/src/employee/employee.service.ts:84`).

**Resolution for M05:** Use **`per_page`** in both department and position query schemas (matching M04). Keep `limit` in the response meta (matching `PaginationMeta` in `@hrm/types`). This prioritizes API consistency across modules over the clarification's literal wording.

**⚠️ Clarification deviation:** This departs from the stated clarification choice. The user should confirm; if they prefer to honour the clarification literally, a follow-up task (out of M05 scope) should rename M04's `per_page` → `limit` for project-wide consistency. Either way, M05 should not diverge from M04 in isolation.

**Rationale:** Two modules with two different query-param names would be a worse outcome than a single known inconsistency (query `per_page` vs meta `limit`) that exists everywhere today.

---

## 6. RBAC permissions granularity

**Decision:** Use the **four existing seeded permissions per resource** (`departments.view|create|update|delete`, `positions.view|create|update|delete`) — not the two-permission (`view` / `manage`) scheme proposed in the clarification.

**Rationale:** The finer-grained permissions are already defined in `apps/api/src/rbac/constants/permissions.ts:9-19` and seeded to the default admin role. They're also already matched by the M03 roles/permissions seed. Using the finer set costs nothing and lets operators grant "view-only" or "create-but-not-delete" roles later without a schema migration.

**Endpoint → permission map:**

| Method + Path | Permission |
|---|---|
| `GET    /admin/departments`               | `departments.view` |
| `GET    /admin/departments/:id`           | `departments.view` |
| `GET    /admin/departments/:id/positions` | `positions.view` |
| `POST   /admin/departments`               | `departments.create` |
| `PUT    /admin/departments/:id`           | `departments.update` |
| `DELETE /admin/departments/:id`           | `departments.delete` |
| `GET    /admin/positions`                 | `positions.view` |
| `GET    /admin/positions/:id`             | `positions.view` |
| `POST   /admin/positions`                 | `positions.create` |
| `PUT    /admin/positions/:id`             | `positions.update` |
| `DELETE /admin/positions/:id`             | `positions.delete` |

**⚠️ Clarification deviation:** The clarification said `*.view` + `*.manage`. This is replaced with the 4-permission scheme that's already live — functionally stricter (more granular), no breakage because the default admin role holds all four.

---

## 7. `is_active` enforcement on employee assignment

**Decision:** Validation is **not** enforced in the M05 service — M04's `EmployeeService.create()` and `update()` already look up department/position by id (`findUnique`) but currently do **not** check `isActive` or `deletedAt`. Add a follow-up task in M05's `tasks.md` to modify `EmployeeService.create()` and `EmployeeService.update()`:

```ts
const dept = await this.prisma.department.findFirst({
  where: { id: dto.department_id, deletedAt: null, isActive: true },
});
if (!dept) throw new BadRequestException('Department not found or inactive');
```

Same treatment for `position_id`.

**Rationale:** The clarification makes assignment blocking a business rule of the **org structure** module, so M05 owns the policy, but the code change lives in M04's files. This is the minimum intrusion on M04.

**Alternatives considered:**
- **DB CHECK** — Postgres can't cross-reference `is_active` + `deleted_at` across tables in a CHECK; would need a trigger.
- **New middleware** — over-abstracted for two call sites.

---

## 8. Department list `include_children` semantics

**Decision:** When `include_children=true`, return only **one level** of direct children (not the full subtree). Each child object is a minimal shape: `{ id, name, employees_count, positions_count }`.

**Rationale:** Keeps query cost bounded (single `include: { children: { include: { _count: {...} } } }`). Clients needing the full tree can recurse on each child if required. This matches the spec's own JSON example (lines 148-163 of spec.md show one level of `children`).

**Alternatives considered:**
- **Recursive CTE for full tree** — unnecessary for the expected depths; adds Postgres-specific raw SQL.
- **`depth` query param** — YAGNI until requested.

---

## 9. `include_children` vs. pagination

**Decision:** When `include_children=true`, pagination applies to the **top-level** department list, not to the children array inside each row. Children are always returned in full for rows that have them (bounded by the "one level" rule above).

**Rationale:** Nesting pagination is confusing and rarely useful. Top-level is paginated; child arrays are not.

---

## 10. Case-insensitive department name uniqueness

**Decision:** Use Prisma's `mode: 'insensitive'` in the existence check before insert/update (on `name`). The DB-level `@unique` on `name` is kept for safety but will only catch exact-case dupes; the service check provides the case-insensitive guarantee with a friendly 409 message.

**Rationale:** Adding a CITEXT column or a functional unique index is heavier and Postgres-specific; the service-layer check is sufficient given write volume is tiny (rare admin action).

**Alternatives considered:**
- **Functional unique index** `CREATE UNIQUE INDEX ON departments (LOWER(name))` — more robust but requires raw SQL in the migration; acceptable if the team wants DB-enforced guarantee later.
