# Implementation Plan: M09 — Recruitment API

**Branch**: `009-recruitment` | **Date**: 2026-04-22 | **Spec**: `specs/009-recruitment/spec.md`  
**Input**: Feature specification from `specs/009-recruitment/spec.md`

---

## Summary

Full recruitment pipeline backend for the HR Dashboard. Adds 8 Prisma models (job categories, openings, stages, custom questions, join table, applications, answers, notes) with a NestJS module exposing 27 admin endpoints and 3 public careers endpoints. Key behaviors: configurable pipeline stages with per-stage email dispatch via EventEmitter2, slug auto-generation with deduplication, constrained job-status state machine, and 6 seeded default stages. Guards follow the established `AdminGuard + PermissionsGuard` pattern from M04–M07.

---

## Technical Context

**Language/Version**: TypeScript 5 strict / Node.js 20 LTS  
**Primary Dependencies**: NestJS 10, Prisma 5, `@nestjs/event-emitter` (to install), `@nestjs/platform-express` (multer, already present), `@nestjs/throttler` (already in AppModule)  
**Storage**: PostgreSQL 15 via Prisma + local/S3 via existing `StorageService`  
**Testing**: Jest 29 + ts-jest (existing setup)  
**Target Platform**: Linux server — NestJS API (`apps/api`)  
**Project Type**: Backend API module (NestJS)  
**Performance Goals**: No explicit SLA; standard <200ms p95 for list queries with indexed FKs  
**Constraints**: No Redis; email dispatch via EventEmitter2 (in-process). Rate limiting (5 apps/email/hour) implemented at DB query level — no Redis required.  
**Scale/Scope**: Single deployment per client; expected dozens of concurrent job openings, hundreds of applications per job

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. CLAUDE.md Integrity | ✅ PASS | `update-agent-context.sh` step SKIPPED per governance deferred TODO in constitution. CLAUDE.md will NOT be modified. |
| II. Spec-Driven Development | ✅ PASS | Spec complete + clarified (5 Q&A in `## Clarifications`). Plan → Tasks → Analyze → Implement in sequence. |
| III. Module Scope Discipline | ✅ PASS | M09 owns all 8 new models. Existing models (`Department`, `Position`, `Admin`, `File`) modified only to add back-relations — no logic changes. M04/M05/M07 tables are NOT recreated. |
| IV. Architectural Conventions | ⚠️ VIOLATION RESOLVED | Spec's `repositories/` directory **removed from plan**. Architecture is Controller → DTO → Service → Prisma (no repository layer). All 8 services call `PrismaService` directly. See Complexity Tracking. |
| V. Service-Layer Test Coverage | ✅ PASS | Unit tests required for: slug generation/deduplication, job-status state machine, stage email dispatch, default stage assignment, required-answer validation, per-email rate limit check. |

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Spec listed `repositories/` directory | Not adopted in plan — spec was written before Principle IV was checked | Direct Prisma in services is sufficient; repository layer adds abstraction without benefit in a simple CRUD module |
| `src/recruitment/` nested structure with `controllers/`, `services/`, `dto/`, `serializers/`, `tests/` subdirectories (deviates from flat `src/<feature>/` convention in M04–M07) | M09 has 6 controllers + 6 services + 15 DTOs + 8 serializers + 5 test files = 40 files. A flat `src/recruitment/` directory would be unnavigable and conflict with NestJS best practices for large modules. | Flat layout matches prior modules but is only viable for 1–3 controllers per module. Reviewer must explicitly approve this deviation. |

---

## Project Structure

### Documentation (this feature)

```text
specs/009-recruitment/
├── plan.md           ← this file
├── research.md       ← Phase 0 output
├── data-model.md     ← Phase 1 output
├── contracts/        ← Phase 1 output (API contracts)
│   ├── admin-recruitment.md
│   └── public-careers.md
├── quickstart.md     ← Phase 1 output
└── tasks.md          ← Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code

```text
apps/api/
├── prisma/
│   ├── schema.prisma               MODIFY — add 8 models + 6 enums + back-relations
│   ├── seed.ts                     MODIFY — add seedJobStages()
│   └── migrations/
│       └── 20260422000000_m09_recruitment/  CREATE
│           └── migration.sql
│
└── src/
    └── modules/
        └── recruitment/             CREATE (entire directory)
            ├── recruitment.module.ts
            ├── controllers/
            │   ├── job-category.controller.ts
            │   ├── job-opening.controller.ts
            │   ├── job-application.controller.ts
            │   ├── job-stage.controller.ts
            │   ├── custom-question.controller.ts
            │   └── careers.controller.ts          ← public endpoints
            ├── services/
            │   ├── job-category.service.ts
            │   ├── job-opening.service.ts
            │   ├── job-application.service.ts
            │   ├── job-stage.service.ts
            │   ├── custom-question.service.ts
            │   └── recruitment-email.service.ts   ← EventEmitter2 listener
            ├── dto/                               ← local Zod schemas (no @hrm/dto yet)
            │   ├── create-job-category.dto.ts
            │   ├── update-job-category.dto.ts
            │   ├── create-job-opening.dto.ts
            │   ├── update-job-opening.dto.ts
            │   ├── job-opening-query.dto.ts
            │   ├── create-job-stage.dto.ts
            │   ├── update-job-stage.dto.ts
            │   ├── reorder-stages.dto.ts
            │   ├── create-custom-question.dto.ts
            │   ├── update-custom-question.dto.ts
            │   ├── create-application.dto.ts
            │   ├── application-query.dto.ts
            │   ├── move-application-stage.dto.ts
            │   ├── update-application-status.dto.ts
            │   └── create-application-note.dto.ts
            ├── serializers/
            │   ├── job-category.serializer.ts
            │   ├── job-opening.serializer.ts
            │   ├── job-opening-list.serializer.ts
            │   ├── job-application.serializer.ts
            │   ├── job-application-list.serializer.ts
            │   ├── job-stage.serializer.ts
            │   ├── custom-question.serializer.ts
            │   └── application-note.serializer.ts
            └── tests/
                ├── job-category.service.spec.ts
                ├── job-opening.service.spec.ts
                ├── job-application.service.spec.ts
                ├── job-stage.service.spec.ts
                └── custom-question.service.spec.ts
```

**Structure Decision**: Single NestJS module at `src/recruitment/` with 6 controllers and 6 services. No repository layer — services call `PrismaService` directly. DTOs are local Zod schemas following the same pattern as prior modules.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `PrismaService` | `src/prisma/prisma.service.ts` | DB access | All 6 services |
| `StorageService` | `src/storage/storage.service.ts` | File upload, URL generation, delete | `JobApplicationService` (CV upload) |
| `FilesService` | `src/storage/files.service.ts` | `files` table CRUD | Via `StorageService` |
| `StorageModule` | `src/storage/storage.module.ts` | Exports both storage services | `RecruitmentModule` imports |
| `MailService` | `src/mail/mail.service.ts` | Email sending stub | `RecruitmentEmailService` |
| `MailModule` | `src/mail/mail.module.ts` | Exports `MailService` | `RecruitmentModule` imports |
| `AdminGuard` | `src/common/guards/admin.guard.ts` | Admin-only route gate | All 5 admin controllers |
| `PermissionsGuard` | `src/common/guards/permissions.guard.ts` | Permission-level gate | All 5 admin controllers |
| `@Permissions()` | `src/common/decorators/permissions.decorator.ts` | Per-action permission | All admin endpoint methods |
| `PERMISSIONS` | `src/rbac/constants/permissions.ts` | `RECRUITMENT_*` keys (already defined) | All admin endpoint methods |
| `@Public()` | `src/common/decorators/public.decorator.ts` | Skip JWT on careers endpoints | `CareersController` |
| `@CurrentUser()` | `src/common/decorators/current-user.decorator.ts` | Extract admin from JWT | `JobOpeningService` (created_by) |
| `ZodValidationPipe` | `src/common/pipes/zod-validation.pipe.ts` | Schema validation | All controllers |
| `FileInterceptor` | `@nestjs/platform-express` (already installed) | CV file upload | `CareersController.apply()` |
| `ThrottlerModule` | Already in `AppModule` | Global rate limiting | Careers public endpoints |
| `seed.ts` | `prisma/seed.ts` | Upsert pattern for seeding | Add `seedJobStages()` |

---

## File Inventory

### Files to Create

**Module core**
- `src/recruitment/recruitment.module.ts`

**Controllers (6)**
- `src/recruitment/controllers/job-category.controller.ts`
- `src/recruitment/controllers/job-opening.controller.ts`
- `src/recruitment/controllers/job-application.controller.ts`
- `src/recruitment/controllers/job-stage.controller.ts`
- `src/recruitment/controllers/custom-question.controller.ts`
- `src/recruitment/controllers/careers.controller.ts`

**Services (6)**
- `src/recruitment/services/job-category.service.ts`
- `src/recruitment/services/job-opening.service.ts`
- `src/recruitment/services/job-application.service.ts`
- `src/recruitment/services/job-stage.service.ts`
- `src/recruitment/services/custom-question.service.ts`
- `src/recruitment/services/recruitment-email.service.ts`

**DTOs (15)**
- `src/recruitment/dto/create-job-category.dto.ts`
- `src/recruitment/dto/update-job-category.dto.ts`
- `src/recruitment/dto/create-job-opening.dto.ts`
- `src/recruitment/dto/update-job-opening.dto.ts`
- `src/recruitment/dto/job-opening-query.dto.ts`
- `src/recruitment/dto/create-job-stage.dto.ts`
- `src/recruitment/dto/update-job-stage.dto.ts`
- `src/recruitment/dto/reorder-stages.dto.ts`
- `src/recruitment/dto/create-custom-question.dto.ts`
- `src/recruitment/dto/update-custom-question.dto.ts`
- `src/recruitment/dto/create-application.dto.ts`
- `src/recruitment/dto/application-query.dto.ts`
- `src/recruitment/dto/move-application-stage.dto.ts`
- `src/recruitment/dto/update-application-status.dto.ts`
- `src/recruitment/dto/create-application-note.dto.ts`

**Serializers (8)**
- `src/recruitment/serializers/job-category.serializer.ts`
- `src/recruitment/serializers/job-opening.serializer.ts`
- `src/recruitment/serializers/job-opening-list.serializer.ts`
- `src/recruitment/serializers/job-application.serializer.ts`
- `src/recruitment/serializers/job-application-list.serializer.ts`
- `src/recruitment/serializers/job-stage.serializer.ts`
- `src/recruitment/serializers/custom-question.serializer.ts`
- `src/recruitment/serializers/application-note.serializer.ts`

**Tests (5)**
- `src/recruitment/tests/job-category.service.spec.ts`
- `src/recruitment/tests/job-opening.service.spec.ts`
- `src/recruitment/tests/job-application.service.spec.ts`
- `src/recruitment/tests/job-stage.service.spec.ts`
- `src/recruitment/tests/custom-question.service.spec.ts`

**Migration**
- `prisma/migrations/20260422000000_m09_recruitment/migration.sql`

### Files to Modify

- `prisma/schema.prisma` — Add 6 enums, 8 models, back-relations on `Admin`, `Department`, `Position`, `File`
- `prisma/seed.ts` — Add `seedJobStages()` function and call in main()
- `src/app.module.ts` — Import `EventEmitterModule.forRoot()` and `RecruitmentModule`
- `apps/api/package.json` — Add `@nestjs/event-emitter` dependency

### Files to Delete

_(none)_

---

## Phase 0: Research

### R1 — `@nestjs/event-emitter` Setup

**Decision**: Use `@nestjs/event-emitter` (wraps `eventemitter2`). Install via `pnpm add @nestjs/event-emitter`. Register `EventEmitterModule.forRoot()` in `AppModule`. Emit events with `EventEmitter2.emit('recruitment.stage_changed', payload)` in `JobApplicationService.moveStage()`. Listen with `@OnEvent('recruitment.stage_changed')` in `RecruitmentEmailService`.

**Rationale**: Cleanest NestJS-native async approach. Zero Redis dependency. Error boundary in listener — caught exceptions log via `Logger` and do not bubble to HTTP response.

**Alternatives considered**: `@nestjs/bull` (requires Redis, overkill for stub mail), synchronous (blocks HTTP response), EventEmitter node core (no DI integration).

### R2 — Slug Generation

**Decision**: Implement a local `SlugService` utility (no external library). Algorithm:
1. `slugify(title)` → lowercase, strip non-alphanumeric (keep hyphens), collapse multiple hyphens
2. Query `WHERE slug LIKE '${base}%'` to find all matching slugs
3. If none → use base slug. If exists → find max suffix N, use `${base}-${N+1}`

**Rationale**: The spec requires global uniqueness with `-N` suffixes. No external package needed for this simple operation.

**Alternatives considered**: `slugify` npm package — adds a dependency for trivial logic.

### R3 — Per-Email Application Rate Limiting (5/hour)

**Decision**: DB-level count check in `CareersService.apply()`. Before creating an application, run:
```sql
COUNT(*) FROM job_applications 
WHERE applicant_email = $email AND applied_at > NOW() - INTERVAL '1 hour'
```
If count >= 5 → throw `ThrottlerException` (429). No Redis needed.

**Rationale**: Volume is low (public job board for a single company). DB query is fast with an index on `(applicant_email, applied_at)`. In-memory counters would reset on pod restart; Redis is not in the stack.

**Alternatives considered**: Redis-based counter (not in stack), ThrottlerModule per-IP (wrong granularity — needs per-email).

### R4 — Stage Reordering

**Decision**: When updating a stage's `order` value, use a Prisma transaction to shift other stages. Algorithm:
- If order increases (moving down): decrement `order` of stages with `order > old AND order <= new`
- If order decreases (moving up): increment `order` of stages with `order >= new AND order < old`
- Then set target stage to new order

**Rationale**: Keeps order values dense and consistent without gaps.

### R5 — Optional reCAPTCHA (Business Rule #16)

**Decision**: Deferred to M14 (Settings & Branding). reCAPTCHA requires a global toggle (`RECAPTCHA_SECRET_KEY` env var + a configurable enabled/disabled flag). M14 is not a declared dependency of M09 and implementing a partial toggle here would create dead code. Add a `// reCAPTCHA: deferred to M14` comment in `CareersService.apply()`.

**Rationale**: Implementing an "optional" feature with no config layer is worse than deferring it. The rate-limiting (5/email/hour via DB count) provides adequate bot protection for v1.

### R6 — Job-Status State Machine

**Decision**: Implement as a constant map in `JobOpeningService`:
```typescript
const ALLOWED_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  draft: ['open'],
  open: ['closed'],
  closed: ['open', 'archived'],
  archived: [],
};
```
If new status not in allowed list → `BadRequestException` (400).

**Rationale**: Simple map is readable and testable. No state-machine library needed.

---

## Phase 1: Design Artifacts

See generated files:
- `specs/009-recruitment/data-model.md`
- `specs/009-recruitment/contracts/admin-recruitment.md`
- `specs/009-recruitment/contracts/public-careers.md`
- `specs/009-recruitment/quickstart.md`

---

## Implementation Sequence

Tasks are broken into atomic steps in `tasks.md` (generated by `/speckit-tasks`). The recommended implementation order:

1. Install `@nestjs/event-emitter`, update `AppModule`
2. Add Prisma schema (enums + 8 models + back-relations) + migrate
3. Add `seedJobStages()` to seed.ts
4. `JobCategoryService` + controller + serializer + tests
5. `JobStageService` + controller + serializer + tests (includes reorder logic)
6. `CustomQuestionService` + controller + serializer + tests
7. `JobOpeningService` + controller + serializer + tests (includes slug, state machine)
8. `RecruitmentEmailService` (EventEmitter2 listener)
9. `JobApplicationService` + admin controller + serializer + tests (includes stage move, email dispatch)
10. `CareersController` + `CareersService` (public endpoints, rate limiting)
11. Wire `RecruitmentModule`, register in `AppModule`
12. Run all tests, verify seed
