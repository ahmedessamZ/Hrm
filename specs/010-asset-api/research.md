# Phase 0 Research — M10 Asset API

All NEEDS CLARIFICATION markers from the Technical Context are resolved. This document captures design rationales for decisions that will shape Phase 1 artifacts and the eventual implementation.

---

## 1. Concurrency-safe status transitions

**Decision:** Wrap `assign` and `return` in a single `prisma.$transaction` that issues `SELECT ... FOR UPDATE` on the target asset row before re-reading its status and issuing the conditional `UPDATE`. The 409 Conflict path is taken when the post-lock status check disagrees with the operation's precondition.

**Rationale:** Ratified in Clarifications Q2 (2026-04-22). Pessimistic row locking is the lowest-effort mechanism that eliminates the read-then-write race without adding a `version` column, retry logic, or cross-request state. Admin assignments are infrequent in an HR PaaS context, so the lock window (a single UPDATE statement) has no throughput cost worth mitigating.

**Implementation note:** Prisma has no native `SELECT FOR UPDATE` binding. The service will use `tx.$queryRaw` for the locking read and `tx.asset.update` for the write, both on the same transaction client. Pseudocode:

```ts
return this.prisma.$transaction(async (tx) => {
  const [asset] = await tx.$queryRaw<Asset[]>`
    SELECT * FROM "assets" WHERE "id" = ${id} AND "is_active" = TRUE FOR UPDATE
  `;
  if (!asset) throw new NotFoundException('Asset not found');
  if (asset.status !== 'available') throw new ConflictException(`Asset is ${asset.status}`);
  // ... employee existence check (outside lock is fine — employee row isn't the contested resource)
  return tx.asset.update({ where: { id }, data: { status: 'assigned', assigned_to, assigned_at: new Date() } });
});
```

**Alternatives considered:**
- Optimistic concurrency via `version` integer + conditional UPDATE: adds schema churn and a retry path for a problem that doesn't surface at expected load.
- Plain transaction at default isolation (`READ COMMITTED`): still permits a lost-update window between the read and the write. Unacceptable for a 409-on-conflict contract.
- Serializable isolation: broader locking than necessary; risks serialization failures on unrelated rows.

---

## 2. `asset_id` generation

**Decision:** Define a dedicated PostgreSQL sequence `asset_id_seq` in the M10 migration (`CREATE SEQUENCE "asset_id_seq" START 1`). The service calls `nextval('asset_id_seq')` via `tx.$queryRaw` inside the same transaction as the INSERT; it formats the integer with `String(n).padStart(6, '0')` prefixed by `AST`.

**Rationale:** Ratified in Clarifications Q5 (2026-04-22). Sequences are atomic by construction — no read-then-write race, no retry loop. 6-digit padding supports 999,999 assets per deployment, which is ample for the PaaS model (one company per deployment, asset counts typically in the low thousands). The cost of a sequence is a few bytes on disk and no maintenance.

**Implementation note:** Prisma has no first-class abstraction for standalone sequences (only for PK sequences via `autoincrement()`). The generated Prisma migration will be opened and `CREATE SEQUENCE ... START 1` added as a sibling statement next to `CREATE TABLE "assets"`. Prisma will see the sequence on future `prisma migrate` runs only if it's in the baseline migration, so it MUST be in the initial `20260422NNNNNN_m10_assets/migration.sql` file — not in a follow-up migration.

**Alternatives considered:**
- Counter table with `SELECT ... FOR UPDATE`: two round trips per create, more boilerplate, no benefit over a sequence.
- Query MAX + retry on unique violation: simple but noisy under concurrent creates; sequence is strictly better.
- UUID-derived human-readable IDs: not human-friendly for bulk spreadsheets and tickets.

**Edge case — first asset:** `nextval` on a fresh sequence returns 1 → `AST000001`. No special-case code needed.

---

## 3. Soft-delete via `is_active`

**Decision:** `is_active: Boolean @default(true)` is the soft-delete flag. `DELETE /admin/assets/:id` sets `is_active = false`. All list/detail/update/assign/return endpoints filter `is_active = true` by default; operations targeting `is_active = false` rows return 404.

**Rationale:** Ratified in Clarifications Q1 (2026-04-22). The field pre-exists in the spec's Prisma model and the clarification chose to give it a concrete semantic rather than remove it.

**Constitution deviation:** The platform convention (Principle IV, via CLAUDE.md) is `deleted_at: DateTime?` for soft-deletes. This deviation is recorded in `plan.md`'s Complexity Tracking table. A reviewer may escalate to a constitution amendment if the `deleted_at` convention is deemed strictly binding.

**Implementation note:** Every query in `AssetService` adds `is_active: true` to its `where` clause. A single private helper `activeAssetFilter()` returns `{ is_active: true }` to centralize this and prevent forgotten filters. For the employee list endpoint, the same filter applies in addition to `assigned_to: req.user.id`.

---

## 4. Warranty auto-calculation on update

**Decision:** On PATCH, recalculate `warranty_expires_at` if and only if the request body includes a change to `purchase_date` OR `warranty_months`. An explicit `warranty_expires_at` in the same body always wins (overrides the auto-calculated value).

**Rationale:** Ratified in Clarifications Q4 (2026-04-22). Matches standard form-UI expectations and supports genuine override cases (e.g., an extended warranty purchased separately from the original hardware).

**Implementation note:** The service's `update` method computes the new warranty in three steps:

1. Merge provided PATCH fields with existing row to produce the post-update state.
2. If (`purchase_date` in body OR `warranty_months` in body) AND both resulting values are non-null, compute `warranty_expires_at = addMonths(purchase_date, warranty_months)` using `date-fns` (already a transitive dep of Prisma via its own ecosystem — otherwise add to `apps/api/package.json`).
3. If the PATCH body also contains `warranty_expires_at`, the explicit value replaces the computed one.

If neither input changes, `warranty_expires_at` is left alone.

**Alternatives considered:**
- "Create-only auto-calc" (option B in Q4): rejected — surprising UX when editing purchase date.
- "Always auto-calc, reject explicit `warranty_expires_at`" (option D): rejected — eliminates a real use case (extended warranties).

---

## 5. Status transitions (state machine)

**Decision:** The valid transitions are:

| From | To | Via |
|---|---|---|
| available | assigned | `POST /admin/assets/:id/assign` |
| assigned | available | `POST /admin/assets/:id/return` |
| available | under_repair | `PATCH /admin/assets/:id { status: 'under_repair' }` |
| under_repair | available | `PATCH /admin/assets/:id { status: 'available' }` |
| available | retired | `PATCH /admin/assets/:id { status: 'retired' }` |
| under_repair | retired | `PATCH /admin/assets/:id { status: 'retired' }` |
| retired | available | `PATCH /admin/assets/:id { status: 'available' }` *(Q3 ratified)* |

**Invalid transitions** (all return 409 Conflict):

- `assigned → retired` directly (return first)
- `assigned → under_repair` directly (return first)
- `retired → under_repair` directly (go to available first)
- `retired → assigned` directly (go to available first, then use assign endpoint)
- `under_repair → assigned` directly (go to available first, then use assign endpoint)
- `under_repair → under_repair` (no-op; allowed silently, but nothing changes)
- Setting `status: 'assigned'` via PATCH at all (always 422 — use assign endpoint)

**Rationale:** Ratified in Clarifications Q3 (2026-04-22, `retired` is reversible to `available`) and derived from the spec's existing Business Rule #7.

**Implementation note:** The service performs transition validation inside the `withAssetLock` helper so that the row's current status cannot drift between check and write. A lookup table `VALID_TRANSITIONS: Record<AssetStatus, AssetStatus[]>` expresses the allowed target states from each source; absent entries → 409.

---

## 6. `purchase_cost` currency

**Decision:** **Deferred to M14 (Settings & Branding).** The asset record stores `purchase_cost: Decimal?` as a plain number; currency is implicit in the deployment's company settings. No `currency` column is added to the asset row. Admin UI and future reports will format costs using the Settings module's company-level currency once M14 lands.

**Rationale:** The PaaS model (one deployment per company) means a single primary currency per deployment. Per-asset currency overrides are not a known requirement and would add storage + validation complexity. This stays within the scope of M10 and pushes the display-formatting concern to the layer that owns it (Settings + frontend).

**Alternatives considered:**
- Add `currency: String @db.Char(3)` now: premature; not in spec; scope creep for a display concern.
- Hard-code a specific currency: violates the PaaS multi-region deployment goal.

---

## 7. Employee endpoint behavior after return

**Decision:** When an asset is returned, it disappears immediately from `GET /employee/assets` for the previous assignee (the list is filtered by `assigned_to = req.user.id`, and return clears `assigned_to`). No "recently returned" history is exposed to the employee.

**Rationale:** Derived from the spec's existing employee endpoint definition (no history parameter, no history-inclusive filter) and consistent with the "view only their own assigned assets" language in the Scope section. History is available to admins through the audit-oriented admin list and could be exposed to employees in a later module if needed.
