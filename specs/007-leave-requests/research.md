# Phase 0 Research — M07 Leave & Request API

**Date:** 2026-04-20
**Spec:** [spec.md](./spec.md)

This document resolves all "NEEDS CLARIFICATION" unknowns and documents the technical decisions that feed Phase 1 design.

---

## Decision 1 — Holiday lookup when M08 is not yet shipped

**Decision:** Add a thin `HolidayLookupService` interface in M07 with a default no-op implementation. When M08 (Holiday API) ships, it provides the concrete implementation via a NestJS module import; M07 adapts by injecting the production service. No hard dependency on M08's tables during migration.

**Rationale:**
- Spec rule 5 (Holiday exclusion) references M08 holidays, but M07 is listed with `Depends on: M04, M06` — not M08. M08 is independently scheduled (`not-started` per docs/STATUS.md).
- Blocking M07 on M08 contradicts the 3-Engineer Parallel Tracks table in STATUS.md which schedules M07 before M08 completion on Engineer 1's track.
- Rule 5's spirit is correctness-when-data-available. An empty holiday list yields a slightly higher `total_days` count (pessimistic for the employee, safe for the employer) and is not a correctness bug.
- Once M08 ships, no M07 code change is required — only the module wiring in `app.module.ts`.

**Alternatives considered:**
- (a) Hard block M07 until M08 ships — rejected: contradicts parallel schedule; M08 is a small module that M07 should not gate.
- (b) Inline holiday queries directly against `holidays` table — rejected: breaks Principle III (M07 would assume a table it doesn't own).
- (c) Copy-paste holidays into a Leave-owned table — rejected: duplicates authoritative data.

**Implementation contract:**
```typescript
// Defined in M07
export interface HolidayLookupService {
  // Returns the set of date strings (YYYY-MM-DD) that are holidays within [from, to].
  // Deployment TZ–aware (matches M06's TZ handling).
  findHolidayDatesInRange(from: Date, to: Date): Promise<Set<string>>;
}

// M07 ships a default:
@Injectable()
export class NoOpHolidayLookupService implements HolidayLookupService {
  async findHolidayDatesInRange() { return new Set<string>(); }
}
// M08 will register its own implementation under the same token.
```

---

## Decision 2 — File attachment linking (request_attachments)

**Decision:** Add a dedicated `request_attachments` junction table owned by M07 rather than extending the global `File` model with `entity_type` / `entity_id` columns.

**Rationale:**
- The shared `File` model currently uses only the `collection` string for grouping (no `entity_type` / `entity_id` per the Agent exploration). Spec assumed such columns; they don't exist.
- Extending `File` with polymorphic columns would be an unowned cross-module edit, violating Principle III.
- A junction table is a cleaner normalized design: `request_attachments(id, request_id, file_id, created_at)` with FKs and `ON DELETE CASCADE` to `requests`.
- Spec's behavioral requirements (attach at submission only, include in GET responses, 5-file limit, MIME/size enforcement) are preserved.

**Alternatives considered:**
- (a) Extend global `File` with `entity_type` + `entity_id` nullable columns — rejected: cross-module change; other modules would eventually compete for this schema.
- (b) Use `File.collection` as `"request_attachment:<request_id>"` composite string — rejected: un-indexable, un-queryable without parsing.
- (c) Store as `Json` blob on `requests.attachments` column — rejected: loses storage-abstraction integration (deletion, URL generation).

**Schema:**
```prisma
model RequestAttachment {
  id         String   @id @db.Uuid
  requestId  String   @map("request_id") @db.Uuid
  fileId     String   @map("file_id") @db.Uuid
  createdAt  DateTime @default(now()) @map("created_at")

  request Request @relation(fields: [requestId], references: [id], onDelete: Cascade)
  file    File    @relation(fields: [fileId], references: [id], onDelete: Restrict)

  @@index([requestId])
  @@map("request_attachments")
}
```

**Storage collection name:** `"request_attachments"` (passed to `StorageService.upload`).

---

## Decision 3 — Employee active status field

**Decision:** Use `employee.status == 'active'` (from existing `EmployeeStatus` enum) wherever the spec refers to a "deactivated" or "active" employee. There is NO separate `is_active` boolean on `Employee` in the current schema.

**Rationale:**
- The existing `Employee` model uses `status: EmployeeStatus` with values `active | inactive | suspended | terminated`.
- Spec text (authored before the schema audit) says "is_active=false". We interpret "not active" as `status != 'active'` (covers inactive, suspended, terminated).
- This matches M04's convention and avoids schema churn.

**Impact on spec:**
- Acceptance criterion "returns 403 when caller is deactivated (`is_active=false`)" becomes "returns 403 when caller has `status != 'active'`".
- Acceptance criterion referencing "deactivated employee (manager_id pointing to a deactivated employee)" becomes "employee whose `status != 'active'`".

(Spec text kept as-is for readability; implementation uses `status` enum. A follow-up clarification bullet may be added during implementation if this causes confusion.)

---

## Decision 4 — Manager relation lookup

**Decision:** Use the existing `Employee.reportingTo` field (UUID → `Employee.id`) as the "direct manager" reference. Spec refers to `employee.manager_id`; the equivalent existing column is `reporting_to` / `reportingTo` in Prisma.

**Rationale:**
- M04's Employee schema (already shipped per code audit; STATUS.md marks `not-started` but the model exists) uses `reportingTo String? @map("reporting_to")` with a self-relation (`EmployeeManager`).
- No schema change needed.
- The `directReports` reverse relation is already defined (`Employee[] @relation("EmployeeManager")`).

**Terminology normalization:**
- Spec text: `employee.manager_id`
- Implementation: `employee.reportingTo` (Prisma) / `reporting_to` (DB column)

All acceptance-criteria logic translates directly; no semantic change.

---

## Decision 5 — ISO week computation

**Decision:** Use `dayjs` with the `isoWeek` plugin (already a workspace dependency used by M06's `work-plan-resolver.service.ts`) to compute ISO year-week keys.

**Rationale:**
- M06 already depends on dayjs; reusing it avoids a new dependency.
- `dayjs.extend(isoWeek)` provides `.isoWeek()` and `.isoWeekYear()` which return the exact 2-digit-week, 4-digit-year needed for the `YYYY-Www` key.
- Fewer dependencies == simpler supply chain.

**Key format:** `${isoWeekYear}-W${String(isoWeek).padStart(2, '0')}` (e.g., `"2026-W15"`).

**Alternatives considered:**
- `date-fns` — rejected: second date library in the repo.
- `Intl.DateTimeFormat` — rejected: no ISO week support natively.
- Hand-rolled — rejected: ISO 8601 week rules (week starts Monday, week 1 contains the first Thursday) are error-prone to re-implement.

---

## Decision 6 — Cross-year balance split algorithm

**Decision:** On submission, pre-compute the per-year and per-month and per-week day breakdown inside the Prisma transaction, before inserting the `requests` row. Store the full `total_days` value on `requests.total_days` as the sum of all bucket counts. No per-bucket persisted columns.

**Rationale:**
- Spec Clarification Q3 mandates pro-rata split across calendar years; the only value persisted on the request is the scalar total (matching existing schema).
- Per-bucket aggregation (used/pending/available per year, per month, per week) is recomputed from the request range at read time (balance endpoint, submission validation) — correctness trumps caching for this scale (a single employee has O(dozens) of active requests at most).
- Storing per-bucket breakdowns would denormalize data that must stay consistent with `(start_date, end_date)`.

**Algorithm (submission validation):**
```
1. Resolve employee.workPlan on start_date (WorkPlanResolverService).
2. Resolve holidays in [start_date, end_date] (HolidayLookupService).
3. Enumerate dates D in [start_date, end_date]:
     if weekday(D) NOT IN workPlan.workingDays: skip
     if D IN holidayDates: skip
     else add D to workingDates
4. total_days = workingDates.length
5. Bucket workingDates by:
   - year (for per-year balance check)
   - calendar month YYYY-MM (for max_days_per_month check)
   - ISO week YYYY-Www (for max_days_per_week check)
6. For each bucket, query existing approved+pending days in that bucket (same employee, same vacation_type) and validate.
```

---

## Decision 7 — Concurrency / race control for submission

**Decision:** Wrap submission in `prisma.$transaction(async (tx) => { ... }, { isolationLevel: 'Serializable' })`. Perform balance/cap/overlap queries and the insert inside the same serializable transaction.

**Rationale:**
- Two simultaneous submissions by the same employee (e.g., double-submit) could both pass balance validation when checked independently. Serializable isolation prevents this.
- PostgreSQL handles serialization conflicts by retrying or failing with a `40001` error — service layer catches the specific error and returns a 409 ("Please retry") to the client.
- Matches M06's attendance-mutation pattern (also transactional for its audit trail).

**Alternatives considered:**
- Row-level advisory locks on `(employee_id, vacation_type_id)` — rejected: more code, same effect as Serializable.
- Read-committed with optimistic retry at service layer — rejected: harder to reason about correctness.

---

## Decision 8 — Approval state machine service boundary

**Decision:** Introduce a dedicated `ApprovalService` that exposes: `initialStageForSubmission(request, snapshot)`, `managerApprove(requestId, actingEmployeeId)`, `managerReject(...)`, `hrApprove(...)`, `hrReject(...)`, `hrEscalate(...)`, `cancel(...)`. Each method runs inside its own Prisma transaction, updates `requests` and writes a `request_approvals` row atomically.

**Rationale:**
- Concentrating state transitions in one class makes the rules from spec's "Approval Flow" directly auditable against the code.
- Callers (controllers, tests) don't re-derive transitions.
- Principle V (service-layer test coverage) is cleanly satisfied — every transition is a testable service method.

---

## Decision 9 — CLAUDE.md mutation during Phase 1

**Decision:** SKIP `.specify/scripts/bash/update-agent-context.sh claude` during this plan run (Phase 1 step 3). Document the skip here so reviewers see the deliberate choice.

**Rationale:**
- Constitution Principle I (NON-NEGOTIABLE) forbids feature work from mutating `CLAUDE.md`.
- `.specify/memory/constitution.md` explicitly records this as "Deferred TODO (SPECKIT_PLAN_HOOK)" and sanctions skipping.
- Alternative (running the script then reverting via `git checkout`) is forbidden in this session: user manages git (CLAUDE.md rule), and this skill should not run git commands.

**Consequence:** Future sessions will not have a module-context bullet auto-inserted. M07 context is fully captured in `specs/007-leave-requests/{spec,plan,research,data-model,quickstart}.md`, which is sufficient per Principle II (spec artifacts are the source of truth).

---

## Decision 10 — Dependency-status discrepancy with docs/STATUS.md

**Decision:** Proceed with M07 planning on the basis that M04's Employee model, M04's EmployeeService, and M06's WorkPlan / EmployeeWorkPlan / WorkPlanResolverService already exist in `apps/api/src/` and `apps/api/prisma/schema.prisma` (verified in the code audit), even though `docs/STATUS.md` lists M04 as `not-started` and M06 as `in-progress`.

**Rationale:**
- The code audit found the prerequisite models and services implemented.
- The STATUS file appears to lag the code. This is a bookkeeping issue, not a technical blocker for planning.
- Flagging this in the plan is transparent; fixing STATUS.md is outside M07's scope (Principle III).

**Action item (for the implementer, NOT for M07):** open a documentation-only PR to reconcile `docs/STATUS.md` with the shipped code before M07 merges.

---

## Summary — What's left to research

Nothing. All Phase 0 unknowns are resolved above. Proceed to Phase 1 (design & contracts).
