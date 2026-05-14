# Tasks: M09 — Recruitment API

**Input**: `specs/009-recruitment/plan.md`, `spec.md`, `data-model.md`, `contracts/`  
**Prerequisites**: M01 ✅ M02 ✅ M03 ✅ M05 ✅  
**Total tasks**: 45 | **Phases**: 7 (Setup → Foundation → US1 → US2 → US3 → US4 → Polish)

## Format: `[ID] [P?] [Story?] Description — file path`

- **[P]**: Can run in parallel with other [P] tasks (different files, no shared dependencies)
- **[Story]**: User story this task belongs to (US1–US4)
- Exact file paths included in every task

---

## Phase 1: Setup — Dependencies & AppModule (2 tasks)

**Purpose**: Install the one new dependency and wire it into AppModule before any feature code.

- [ ] T001 Add `@nestjs/event-emitter` to dependencies in `apps/api/package.json`, then run `pnpm install` inside `apps/api/`
- [ ] T002 Import `EventEmitterModule.forRoot()` in the imports array of `apps/api/src/app.module.ts` (after `ScheduleModule`); add `import { EventEmitterModule } from '@nestjs/event-emitter'` at the top

**Checkpoint**: `pnpm build --filter api` compiles without errors.

---

## Phase 2: Foundation — Prisma Schema, Seed & Module Scaffold (4 tasks)

**Purpose**: All 8 database models must exist before any service can be implemented. The module scaffold must exist before controllers and services are added.

⚠️ **CRITICAL — no user story work begins until T006 is complete.**

- [ ] T003 Add 6 enums (`WorkType`, `WorkMode`, `ExperienceLevel`, `JobStatus`, `ApplicationStatus`, `QuestionType`) and 8 models (`JobCategory`, `JobOpening`, `JobStage`, `CustomQuestion`, `JobCustomQuestion`, `JobApplication`, `JobApplicationAnswer`, `JobApplicationNote`) with all fields, FKs, indexes, and `@@map` directives exactly as specified in `specs/009-recruitment/data-model.md`. Also add back-relations on existing models: `jobOpeningsCreated`/`applicationNotes` on `Admin`, `jobOpenings` on `Department`, `jobOpenings` on `Position`, `cvApplications` on `File`. File: `apps/api/prisma/schema.prisma`

- [ ] T004 Add `seedJobStages()` function to `apps/api/prisma/seed.ts` using `prisma.jobStage.upsert` (keyed on `name`) for all 6 default stages (Applied/is_default=true/order=1, Screening/sendEmail=false/order=2, Interview/order=3, Offer/order=4, Rejected/order=5, Hired/order=6) with email subjects and bodies from the seed table in `specs/009-recruitment/spec.md`. Call `await seedJobStages()` inside `main()`.

- [ ] T005 Create `apps/api/src/` directory and `apps/api/src/recruitment/recruitment.module.ts` as a minimal `@Module({})` stub (empty imports/controllers/providers arrays). Then import and add `RecruitmentModule` to the `imports` array in `apps/api/src/app.module.ts`.

- [ ] T006 Run `pnpm prisma migrate dev --name m09_recruitment` inside `apps/api/` to generate and apply the migration, then run `pnpm prisma db seed` to populate the 6 default stages. Verify `prisma/migrations/` contains the new migration folder.

**Checkpoint**: `pnpm prisma studio` shows all 8 new tables; `job_stages` table has 6 rows.

---

## Phase 3: US1 — Reference Data Management (16 tasks)

**User Story**: As an HR admin, I can configure job categories, pipeline stages, and custom questions so that job openings and applications are properly organized.

**Independent Test**: `GET /api/v1/admin/recruitment/categories`, `GET /api/v1/admin/recruitment/stages`, and `GET /api/v1/admin/recruitment/questions` all return 200 with the seeded/created data. Stage list is ordered by `order` field. Creating a duplicate category name returns 409.

> Categories and Questions groups (T011–T020) can be worked in parallel with the Stages group (T007–T010) — they touch different files.

### Pipeline Stages

- [ ] T007 [US1] Create `apps/api/src/recruitment/dto/create-job-stage.dto.ts` (Zod schema: `name` required string max 255, `order` required int min 1, `color` optional hex regex `/^#[0-9A-Fa-f]{6}$/`, `email_subject` optional string max 255, `email_body` optional string, `is_default` optional boolean) and `apps/api/src/recruitment/dto/update-job-stage.dto.ts` (all fields optional partial of create schema)

- [ ] T008 [US1] Create `apps/api/src/recruitment/serializers/job-stage.serializer.ts` — plain function `serializeJobStage(stage, applicationsCount?)` returning `{ id, name, order, color, email_subject, email_body, send_email, is_default, is_active, applications_count, created_at, updated_at }` matching `JobStageResource` from the spec

- [ ] T009 [US1] Implement `apps/api/src/recruitment/services/job-stage.service.ts` with `PrismaService` injected directly. Methods: `findAll()` (order by `order` ASC, include `_count.applications`), `findById(id)` (404 if not found), `create(dto)` (if `is_default=true` unset previous default in same `prisma.$transaction([])`), `update(id, dto)` (same default logic; if `order` changes apply shift algorithm — all `updateMany` shifts + final `update` MUST be wrapped in a single `prisma.$transaction([...])` call to prevent partial reordering on failure), `delete(id)` (409 if `isDefault=true`; 409 if `applications._count > 0`)

- [ ] T010 [US1] Create `apps/api/src/recruitment/controllers/job-stage.controller.ts` — `@Controller('admin/recruitment/stages')`, `@UseGuards(AdminGuard, PermissionsGuard)` at class level, routes: `GET /` (`RECRUITMENT_VIEW`), `POST /` (`RECRUITMENT_MANAGE_PIPELINE`), `GET /:id` (`RECRUITMENT_VIEW`), `PUT /:id` (`RECRUITMENT_MANAGE_PIPELINE`), `DELETE /:id` (`RECRUITMENT_MANAGE_PIPELINE`). Each method calls `JobStageService` and returns serialized result.

### Job Categories

- [ ] T011 [P] [US1] Create `apps/api/src/recruitment/dto/create-job-category.dto.ts` (Zod: `name` required string max 255, `description` optional string max 1000, `is_active` optional boolean default true) and `apps/api/src/recruitment/dto/update-job-category.dto.ts` (all fields optional)

- [ ] T012 [P] [US1] Create `apps/api/src/recruitment/serializers/job-category.serializer.ts` — `serializeJobCategory(category, jobsCount?)` returning `{ id, name, description, is_active, jobs_count, created_at, updated_at }`

- [ ] T013 [P] [US1] Implement `apps/api/src/recruitment/services/job-category.service.ts` — `findAll()`, `findById(id)`, `create(dto)` (409 on duplicate name via Prisma P2002 unique constraint catch), `update(id, dto)` (same 409 handling, exclude self from uniqueness), `delete(id)` (409 if any `JobOpening` with this `jobCategoryId` and `deletedAt = null` exists)

- [ ] T014 [P] [US1] Create `apps/api/src/recruitment/controllers/job-category.controller.ts` — `@Controller('admin/recruitment/categories')`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes: `GET /` (VIEW), `POST /` (CREATE), `GET /:id` (VIEW), `PUT /:id` (UPDATE), `DELETE /:id` (DELETE)

### Custom Questions

- [ ] T015 [P] [US1] Create `apps/api/src/recruitment/dto/create-custom-question.dto.ts` (Zod: `question_text` string max 500, `question_type` enum of QuestionType values, `options` optional array of strings with `.superRefine()` to require min 2 items when type is `select` or `checkbox`, `is_required` optional boolean) and `apps/api/src/recruitment/dto/update-custom-question.dto.ts` (all optional, same options superRefine)

- [ ] T016 [P] [US1] Create `apps/api/src/recruitment/serializers/custom-question.serializer.ts` — `serializeCustomQuestion(q)` returning `{ id, question_text, question_type, options, is_required, is_active, created_at, updated_at }`

- [ ] T017 [P] [US1] Implement `apps/api/src/recruitment/services/custom-question.service.ts` — `findAll()`, `findById(id)`, `create(dto)`, `update(id, dto)`, `delete(id)` (409 if question appears in any `JobCustomQuestion` record)

- [ ] T018 [P] [US1] Create `apps/api/src/recruitment/controllers/custom-question.controller.ts` — `@Controller('admin/recruitment/questions')`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes: `GET /` (VIEW), `POST /` (CREATE), `GET /:id` (VIEW), `PUT /:id` (UPDATE), `DELETE /:id` (DELETE)

### Tests

- [ ] T019 [P] [US1] Write `apps/api/src/recruitment/tests/job-stage.service.spec.ts` — mock `PrismaService`; test: `create` with `is_default=true` unsets previous default, `delete` throws 409 when `isDefault=true`, `delete` throws 409 when applications count > 0, `update` with new `order` triggers shift transaction

- [ ] T020 [P] [US1] Write `apps/api/src/recruitment/tests/job-category.service.spec.ts` — test: `create` throws 409 on P2002 Prisma error, `delete` throws 409 when active job openings exist

- [ ] T021 [P] [US1] Write `apps/api/src/recruitment/tests/custom-question.service.spec.ts` — test: `delete` throws 409 when linked to a job, `create` with `select` type without options fails Zod validation

### Wire into module

- [ ] T022 [US1] Update `apps/api/src/recruitment/recruitment.module.ts` to declare and export: `JobStageController`, `JobCategoryController`, `CustomQuestionController` in `controllers`; `JobStageService`, `JobCategoryService`, `CustomQuestionService` in `providers`; import `PrismaModule`.

**Checkpoint**: `GET /api/v1/admin/recruitment/stages` returns 200 with 6 seeded stages. `POST /api/v1/admin/recruitment/categories` with duplicate name returns 409. `DELETE /api/v1/admin/recruitment/stages/:defaultStageId` returns 409.

---

## Phase 4: US2 — Job Opening Management (7 tasks)

**User Story**: As an HR admin, I can create and manage job openings with configurable details, attach custom questions, and control the job's lifecycle status.

**Independent Test**: `POST /api/v1/admin/recruitment/jobs` creates a job with auto-generated slug. Creating a second job with the same title produces slug `title-2`. `PUT /jobs/:id` with status `archived → open` returns 400. `GET /jobs` returns paginated results filtered by `status=open`.

- [ ] T023 [US2] Create all 3 job opening DTOs: `apps/api/src/recruitment/dto/create-job-opening.dto.ts` (all required/optional fields from spec validation table, including `custom_question_ids` optional array of UUID strings), `apps/api/src/recruitment/dto/update-job-opening.dto.ts` (all optional partial), `apps/api/src/recruitment/dto/job-opening-query.dto.ts` (Zod for all 9 query params: search, department_id, category_id, status, work_type, experience_level, sort_by, sort_order, page, per_page with defaults)

- [ ] T024 [US2] Create `apps/api/src/recruitment/serializers/job-opening.serializer.ts` — `serializeJobOpening(opening, includes)` returning full `JobOpeningResource` shape including nested `department`, `position`, `category`, `created_by`, `custom_questions[]` with `order` from `JobCustomQuestion`, and `applications_count`; and `apps/api/src/recruitment/serializers/job-opening-list.serializer.ts` — slim `JobOpeningListResource` shape

- [ ] T025 [US2] Implement `apps/api/src/recruitment/services/job-opening.service.ts` with these methods:
  - `generateSlug(title, excludeId?)`: slugify title → kebab-case, query `WHERE slug LIKE '${base}%'`, return next available slug
  - `list(query, adminId)`: paginated query with all filters, `WHERE deletedAt = null`, include `_count.applications`
  - `create(dto, adminId)`: generate slug, validate dept/position exist (404), validate category exists if provided (404), create job + upsert `JobCustomQuestion` join records in transaction
  - `findById(id)`: include relations + question order; 404 if not found or soft-deleted
  - `update(id, dto)`: state machine validation (`ALLOWED_TRANSITIONS` map — throw `BadRequestException` for invalid); re-generate slug only if title changed; update custom questions via delete-then-insert in transaction
  - `softDelete(id)`: set `deletedAt = new Date()`

- [ ] T026 [US2] Create `apps/api/src/recruitment/controllers/job-opening.controller.ts` — `@Controller('admin/recruitment/jobs')`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes: `GET /` (VIEW, paginated), `POST /` (CREATE), `GET /:id` (VIEW), `PUT /:id` (UPDATE), `DELETE /:id` (DELETE), `GET /:id/applications` (VIEW — delegates to `JobApplicationService.listByJob(id, query)`)

- [ ] T027 [US2] Write `apps/api/src/recruitment/tests/job-opening.service.spec.ts` — mock `PrismaService`; test: `generateSlug` with unique title returns base slug, with collision returns `-2` suffix, with two collisions returns `-3`; `update` with `archived→open` throws `BadRequestException`; `update` with `closed→open` succeeds; `update` with `draft→open` succeeds

- [ ] T028 [US2] Update `apps/api/src/recruitment/recruitment.module.ts`: add `JobOpeningController` to controllers, `JobOpeningService` to providers

- [ ] T029 [US2] ~~DEFERRED TO T042~~ — `GET /jobs/:id/applications` wiring requires `JobApplicationService` which is created in Phase 5 (T033). Leave a stub comment `// TODO: wire GET /:id/applications — see T042` in `job-opening.controller.ts` at this point. Do not inject `JobApplicationService` yet.

**Checkpoint**: Full job opening CRUD works. Slug deduplication verified manually. Invalid status transition returns 400.

---

## Phase 5: US3 — Application Management — Admin (8 tasks)

**User Story**: As an HR admin, I can view, create, and manage job applications — moving candidates through pipeline stages, updating their status, adding internal notes, and triggering stage-change emails.

**Independent Test**: `POST /api/v1/admin/recruitment/applications` creates application assigned to default stage. `PUT /applications/:id/stage` with a stage that has `email_subject` configured emits `recruitment.stage_changed` event (check mail stub logs). `PUT /applications/:id/status` sets status independently without changing stage.

- [ ] T030 [P] [US3] Create `apps/api/src/recruitment/services/recruitment-email.service.ts` — `@Injectable()` class with `EventEmitter2` injected; `@OnEvent('recruitment.stage_changed')` method `handleStageChanged(payload: StageChangedEvent)`: perform template variable substitution (`{{applicant_name}}`, `{{job_title}}`, `{{stage_name}}`, `{{company_name}}`). For `{{company_name}}`, resolve via `process.env.APP_NAME ?? 'Our Company'` as a fallback until M14 (Settings) is available. Call `MailService.sendStageChangeEmail(to, subject, body)` (add this method stub to `apps/api/src/mail/mail.service.ts`), wrap in try/catch and log errors with `Logger`.

- [ ] T031 [P] [US3] Create all 5 application DTOs:
  - `apps/api/src/recruitment/dto/create-application.dto.ts` — fields: `job_opening_id` UUID, `first_name`/`last_name` string max 255, `applicant_email` email, `applicant_phone` optional max 50, `linkedin_url` optional URL max 500, `cover_letter` optional string, `years_of_experience` optional int ≥ 0, `answers` optional array of `{ question_id: UUID, answer: string }`
  - `apps/api/src/recruitment/dto/application-query.dto.ts` — search, job_id, stage_id, status, sort_by, sort_order, page, per_page
  - `apps/api/src/recruitment/dto/move-application-stage.dto.ts` — `stage_id` UUID required, `send_email` boolean optional default true
  - `apps/api/src/recruitment/dto/update-application-status.dto.ts` — `status` enum of ApplicationStatus values
  - `apps/api/src/recruitment/dto/create-application-note.dto.ts` — `note` string max 5000, `is_internal` boolean optional default true

- [ ] T032 [P] [US3] Create serializers:
  - `apps/api/src/recruitment/serializers/job-application.serializer.ts` — `serializeApplication(app)` with full `JobApplicationResource` shape: nested `job`, `stage`, `cv` (via `StorageService.toFileResource`), `answers[]`, `notes[]`
  - `apps/api/src/recruitment/serializers/job-application-list.serializer.ts` — slim list shape
  - `apps/api/src/recruitment/serializers/application-note.serializer.ts` — `serializeNote(note)` with nested `admin`

- [ ] T033 [US3] Implement `apps/api/src/recruitment/services/job-application.service.ts` — inject `PrismaService`, `EventEmitter2`, `StorageService`. Methods:
  - `listAll(query)`: paginated, filterable by job/stage/status/search, exclude soft-deleted jobs
  - `listByJob(jobId, query)`: paginated for a specific job; 404 if job not found
  - `findById(id)`: include answers, notes, cv file, stage, job; 404 if not found
  - `create(dto, adminId?)`: resolve default stage (is_default=true, else lowest order); validate required questions answered (422 if missing); create application + answers in transaction
  - `moveStage(id, dto)`: update `jobStageId`; if new stage has `emailSubject`/`emailBody` AND `send_email!=false`, substitute template vars and emit `recruitment.stage_changed` event; return updated application
  - `updateStatus(id, dto)`: update `status` field only
  - `addNote(id, dto, adminId)`: create `JobApplicationNote` linked to application + admin

- [ ] T034 [US3] Create `apps/api/src/recruitment/controllers/job-application.controller.ts` — `@Controller('admin/recruitment/applications')`, `@UseGuards(AdminGuard, PermissionsGuard)`, routes: `GET /` (VIEW), `POST /` (MANAGE_PIPELINE), `GET /:id` (VIEW), `PUT /:id/stage` (MANAGE_PIPELINE), `PUT /:id/status` (MANAGE_PIPELINE), `POST /:id/notes` (MANAGE_PIPELINE)

- [ ] T035 [US3] Write `apps/api/src/recruitment/tests/job-application.service.spec.ts` — mock `PrismaService`, `EventEmitter2`, `StorageService`; test:
  - `create` assigns to `is_default` stage when none specified
  - `create` assigns to lowest-order stage when no default exists
  - `create` throws 422 when required question has no answer
  - `moveStage` emits `recruitment.stage_changed` when stage has email template and `send_email=true`
  - `moveStage` does NOT emit event when stage has no email template
  - `moveStage` does NOT emit event when `send_email=false`
  - `addNote` creates note linked to correct admin

- [ ] T036 [US3] Update `apps/api/src/recruitment/recruitment.module.ts`: add `JobApplicationController` to controllers; add `JobApplicationService`, `RecruitmentEmailService` to providers; import `StorageModule`, `MailModule`, `EventEmitterModule` (re-export not needed — AppModule registers it globally)

- [ ] T037 [US3] Add `sendStageChangeEmail(to: string, subject: string, body: string): Promise<void>` stub method to `apps/api/src/mail/mail.service.ts` (logs the call via `Logger`, does not actually send yet — MailService will be implemented in M13)

**Checkpoint**: `POST /applications` with missing required answer returns 422. `PUT /applications/:id/stage` logs `[STUB] Stage change email →` in the server console when the target stage has an email template. `PUT /applications/:id/status` updates status without touching stage.

---

## Phase 6: US4 — Public Careers API (5 tasks)

**User Story**: As a job seeker, I can browse open positions on the public careers page and submit an application with my CV and answers to custom questions, without needing an account.

**Independent Test**: `GET /api/v1/careers` returns 200 with no auth header. `POST /api/v1/careers/senior-backend-developer/apply` with a valid PDF and required answers returns 201. Submitting 6 applications from the same email within an hour returns 429 on the 6th attempt.

- [ ] T038 [US4] Create `apps/api/src/recruitment/dto/public-apply.dto.ts` — Zod schema for public application form body (multipart fields parsed as strings): `first_name`, `last_name`, `applicant_email` email, `applicant_phone` optional, `linkedin_url` optional URL, `cover_letter` optional, `years_of_experience` optional int string coerced, `answers` optional JSON string (parsed to array of `{question_id, answer}`)

- [ ] T039 [US4] Implement `apps/api/src/recruitment/services/careers.service.ts` — inject `PrismaService`, `StorageService`, `EventEmitter2`. Methods:
  - `listOpen(query)`: paginated public listing — `WHERE status='open' AND startDate <= today AND endDate >= today AND deletedAt IS NULL`; include department, category; support search, department_id, category_id, work_type, experience_level filters
  - `findOpenBySlug(slug)`: 404 if not found, not open, or soft-deleted; include custom questions ordered by `JobCustomQuestion.order`
  - `apply(slug, dto, cvFile?)`: (1) find open job by slug; (2) rate-limit check — count applications with same `applicantEmail` in last hour via `prisma.jobApplication.count({where:{applicantEmail, appliedAt:{gte: new Date(Date.now()-3600000)}}})`, throw `ThrottlerException` if ≥5; (3) validate required question answers (422 if missing); (4) upload CV if provided via `storageService.upload(buffer, 'application/pdf', 'cvs', originalName)`; (5) resolve default/lowest stage; (6) create application + answers in Prisma transaction; (7) emit `recruitment.stage_changed` if default stage has email template; return `{id, applied_at}`

- [ ] T040 [US4] Create `apps/api/src/recruitment/controllers/careers.controller.ts` — `@Controller('careers')`, `@Public()` at class level (skips JwtAuthGuard globally). Routes:
  - `GET /` — delegates to `CareersService.listOpen(query)`; no auth
  - `GET /:slug` — delegates to `CareersService.findOpenBySlug(slug)`; no auth
  - `POST /:slug/apply` — `@UseInterceptors(FileInterceptor('cv', { limits: { fileSize: 5*1024*1024 }, fileFilter: (_, file, cb) => file.mimetype === 'application/pdf' ? cb(null,true) : cb(new BadRequestException('CV must be a PDF'),false) }))`, `@UploadedFile() cv?: Express.Multer.File`, parse `answers` JSON string from body

- [ ] T041 [US4] Update `apps/api/src/recruitment/recruitment.module.ts`: add `CareersController` to controllers; add `CareersService` to providers

- [ ] T042 [US4] Close T029 forward reference: update `apps/api/src/recruitment/controllers/job-opening.controller.ts` — inject `JobApplicationService`, remove the stub comment, implement `@Get(':id/applications') @Permissions(PERMISSIONS.RECRUITMENT_VIEW) listApplications(@Param('id') id: string, @Query() query: ApplicationQueryDto)` delegating to `jobApplicationService.listByJob(id, query)`. Ensure `JobApplicationService` is listed in `recruitment.module.ts` providers before this controller.

**Checkpoint**: `curl http://localhost:3000/api/v1/careers` returns open jobs with no Authorization header. Submitting a non-PDF file to `/apply` returns 422/400.

---

## Phase 7: Polish & Cross-Cutting Concerns (2 tasks)

- [ ] T043 Run `pnpm --filter api test src/recruitment` and fix any failing tests. Verify all 5 service spec files pass: `job-category`, `job-stage`, `custom-question`, `job-opening`, `job-application`.

- [ ] T044 Validate `specs/009-recruitment/quickstart.md` end-to-end: install dependency, migrate, seed, start server, verify all 3 curl commands return expected responses. Confirm `job_stages` table has 6 rows with correct `is_default` and `send_email` values.

- [ ] T045 **Deferral note — no code needed**: Business Rule #16 (optional reCAPTCHA on public apply) is explicitly deferred to M14 (Settings & Branding). Confirm no reCAPTCHA logic was added to `CareersController` or `CareersService`. Add `// reCAPTCHA: deferred to M14` comment above the `apply()` method signature in `careers.service.ts`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundation)**: Depends on Phase 1 — T006 (migration) BLOCKS all user story work
- **Phase 3 (US1)**: Depends on T006 — stages/categories/questions groups can run in parallel with each other
- **Phase 4 (US2)**: Depends on Phase 3 complete (job openings need stage for default assignment reference in tests; needs category + question FKs)
- **Phase 5 (US3)**: Depends on Phase 4 (applications FK to job openings and stages). T030, T031, T032 can start in parallel immediately after T006.
- **Phase 6 (US4)**: Depends on Phase 5 (CareersService.apply reuses application creation logic pattern)
- **Phase 7 (Polish)**: Depends on all phases complete

### User Story Dependencies

| Story | Can Start After | Parallel With |
|---|---|---|
| US1 — Reference Data | T006 | US1 sub-groups are parallel with each other |
| US2 — Job Openings | US1 complete | Nothing (depends on US1 FKs) |
| US3 — Applications (Admin) | US2 complete (T030–T032 can start after T006) | T030, T031, T032 parallel |
| US4 — Public Careers | US3 complete | T038–T040 parallel |

### Within-Story Sequence (critical paths)

**US1 Stages**: T007 → T008 → T009 → T010 (tests T019 run parallel with T010)  
**US1 Categories**: T011 → T012 → T013 → T014 (parallel with stages; tests T020 parallel)  
**US1 Questions**: T015 → T016 → T017 → T018 (parallel with stages/cats; tests T021 parallel)  
**US2**: T023 → T024 → T025 → T026 → T028 (tests T027 parallel with T026)  
**US3**: T030/T031/T032 parallel → T033 → T034 → T036 (tests T035 parallel with T034; T037 parallel)  
**US4**: T038/T039/T040 parallel → T041 → T042  

---

## Parallel Execution Examples

### Phase 3 — 3 parallel tracks

```
Track A (Stages):    T007 → T008 → T009 → T010
Track B (Categories): T011 → T012 → T013 → T014
Track C (Questions):  T015 → T016 → T017 → T018
Test track (all US1): T019, T020, T021 [after respective service task]
```

### Phase 5 — US3 parallel start

```
Track A: T030 (RecruitmentEmailService) → T036
Track B: T031 (5 DTOs) → T033 (JobApplicationService)
Track C: T032 (3 serializers) → T034 (controller)
Track D: T037 (MailService stub) — anytime
Tests:   T035 after T033
```

---

## Implementation Strategy

### MVP (US1 + US2 Only)

1. Complete Phase 1 + Phase 2 (T001–T006)
2. Complete Phase 3 — US1 (T007–T022): Reference data configurable
3. Complete Phase 4 — US2 (T023–T029): Job openings manageable
4. **Stop & validate**: HR can post jobs, configure stages, add questions. No application management yet.

### Full Delivery

5. Complete Phase 5 — US3 (T030–T037): Admin can manage candidates
6. Complete Phase 6 — US4 (T038–T042): Public can apply
7. Complete Phase 7 — Polish (T043–T044)

### Team Allocation (2 developers)

| Dev A | Dev B |
|---|---|
| T001–T006 (Setup + Foundation) | — (waits for T006) |
| T007–T010 (Stages) | T011–T018 (Categories + Questions, parallel) |
| T023–T028 (Job Openings) | T019–T022 (US1 tests + module wire) |
| T030 (Email service) | T031–T032 (DTOs + serializers) |
| T033–T034 (Application service + controller) | T035, T037 (tests + mail stub) |
| T036 (module wire) | T038–T041 (Public careers) |
| T042–T044 (Polish) | T043–T044 (tests) |
