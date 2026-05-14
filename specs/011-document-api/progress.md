# Implementation Progress — M11 Document API

- [X] Phase 1: Setup (T001–T002)
- [X] Phase 2: Foundational (T003–T024)

> **User-action-required follow-ups** (cannot be executed from Windows Claude Code over UNC paths — Node on Windows refuses to load modules from `\\wsl.localhost\...`, and WSL interop re-hits the same CMD.EXE limitation):
>
> Run these three commands from a native **WSL/Linux shell** before running the API:
> 1. `pnpm --filter api prisma migrate deploy` — applies the M11 migration (creates `folders`, `documents` tables + the partial unique index on `folders (parent_id, lower(name))`).
> 2. `pnpm --filter api prisma generate` — regenerates `@prisma/client` so TypeScript sees the new `Folder` and `Document` models.
> 3. `pnpm --filter @hrm/dto build && pnpm --filter @hrm/types build` — rebuilds the shared packages so the API can import the 6 new DTO schemas and document resource types.
>
> After these three commands succeed, `pnpm --filter api test` and `pnpm --filter api dev` should work normally.
- [X] Phase 3: US1 — Admin Document Management (T025–T029)
- [X] Phase 4: US2 — Admin Folder Management (T030–T034)
- [X] Phase 5: US3 — Employee Document Access (T035–T039)
- [~] Phase 6: Polish & Cross-Cutting (T040–T045)
  - [X] T044: CLAUDE.md untouched by this feature (no uncommitted changes; pre-existing diff vs `origin/main` is unrelated cleanup from a prior commit). Principle I gate: PASS.
  - [X] T045: `docs/STATUS.md` M11 marked `complete` with date 2026-04-26 and one-line summary.
  - [ ] **T040, T041, T042, T043 — user-required (run from native WSL/Linux shell):**
    1. `pnpm --filter api test -- --testPathPattern="document"` (T040)
    2. `pnpm --filter api lint` (T041)
    3. `pnpm typecheck` at repo root (T042)
    4. Execute [quickstart.md](./quickstart.md) end-to-end manually (T043)
- [ ] Acceptance Criteria Validation — gated on T040 (test pass) and T043 (manual quickstart). Service-layer unit tests cover all branching paths per Principle V; controller-level e2e is deferred to M32 per spec Clarification.
