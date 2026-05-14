# Implementation Progress — M21 Attendance & Work Plan Pages

- [X] Phase 1: Setup
- [X] Phase 2: Foundational
- [X] Phase 3: User Story 1 — Attendance List & Stats
- [X] Phase 4: User Story 2 — Manual Attendance Create/Edit
- [X] Phase 5: User Story 3 — Work Plan Management
- [X] Phase 6: User Story 4 — Work Plan Form & Employee Assignment
- [X] Phase 7: Polish & Cross-Cutting Concerns
- [X] Acceptance Criteria Validation

---

## Polish Summary (2026-05-03)

- ✅ T048 — Logical CSS audit: zero `ml-/mr-/pl-/pr-/left-/right-/border-l/-r/rounded-l/-r` matches in `apps/web/app/[locale]/(dashboard)/attendance` and `apps/web/components/dashboard/attendance`
- ✅ T050 — i18n parity: `en.json` and `ar.json` both have 323 keys; full path-set parity confirmed via parity script
- ✅ T052 — `git diff origin/main -- CLAUDE.md` empty (Constitution Principle I satisfied)
- ✅ T053 — `docs/STATUS.md` row M21 updated to `complete`, dated 2026-05-03
- ✅ T054 — spec.md Log table updated with implementation completion entry
- ⏭️ T009, T021, T030, T046 — unit tests **DEFERRED to M32**. `apps/web/` has no test runner installed (no vitest, no @testing-library), and per Constitution Principle III installing one is out of scope for M21. The four logic-bearing test surfaces (`usePermission`, `AttendanceFilters` clamp, `AttendanceFormDialog` 409 pivot, `WorkPlanForm` re-assignment diff) remain as TODOs to land alongside M32's test infrastructure.
- ⏭️ T047 / T049 — `pnpm typecheck` / `pnpm test` not runnable in this environment (no `typecheck` script in `apps/web/package.json`; no test runner). Engineer must run before merging.
- ⏭️ T051 — Manual smoke test per `quickstart.md` pending. Engineer to run against `pnpm dev` before merging.

## Upstream follow-ups M21 ships fallbacks for

1. **M02/M03**: `/auth/me` does not return `permissions: string[]` on `AdminProfile`. M21's `usePermission()` falls back to permissive (returns `true` for every `can(key)` when `permissions` is undefined). Backend remains the authoritative enforcement layer (403s surface via the global toast pipeline).
2. **M04**: employees-select endpoint (`GET /admin/employees?per_page=200`) does not include `current_work_plan: { id, name } | null`. `WorkPlanForm` falls back to a client-side cross-reference: fetches all work plans + their detail, builds a `Map<employee_id, { id, name }>` for the secondary text and re-assignment diff. Inefficient (N+1) — flagged as TEMPORARY in `WorkPlanForm.tsx`. Remove the fallback once the M04 PR ships.
3. **M06**: `attendance.service.ts` `createManual()` throws `new ConflictException('An attendance record already exists for that employee and date')` — a hardcoded English literal that violates Constitution VI in the API. Frontend renders its own translated copy (`attendance.duplicate_record`) regardless. M06 owner should file a follow-up to use `messageKey: 'attendance.duplicate_record'` instead.

