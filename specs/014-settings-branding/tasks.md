---

description: "Tasks for M14 — Settings & Branding API"
---

# Tasks: M14 — Settings & Branding API

**Input**: Design documents from `/specs/014-settings-branding/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅, quickstart.md ✅

**Tests**: Service-level unit tests are **mandatory** per Constitution Principle V (every method with branching logic ships with at least one Jest unit test using a mocked `PrismaService`). Lightweight controller-wiring tests are included to satisfy the spec's acceptance criteria for `success`, `401/403/422` paths at the structural level. Full HTTP e2e coverage of `401/403` is deferred to M32 (test-infrastructure module) per the constitution's e2e exception.

**Organization**: Tasks are grouped by user story. The 4 stories below are derived from the spec's acceptance criteria and downstream dependencies (M17 read-only consumer; M27 admin/portal UI consumer).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- All paths are relative to repo root

## Path Conventions

- Backend NestJS app: `apps/api/`
- Shared DTO package: `packages/dto/`
- Shared types package: `packages/types/`
- Spec sibling artifacts: `specs/014-settings-branding/`

---

## User Stories Derived From Spec

| ID | Title | Priority | Source |
|---|---|---|---|
| US1 | Admin reads & updates non-logo settings | P1 (MVP) | spec acceptance criteria lines 257–264 |
| US2 | Unauthenticated branding for the login page | P1 | spec acceptance criteria lines 273–274; required by M27 login page |
| US3 | Admin uploads / replaces logo files | P2 | spec acceptance criteria lines 265–269 |
| US4 | Admin deletes logo files | P2 | spec acceptance criteria lines 270–272 |

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Database schema, migration, shared DTOs/types, idempotent seed.

- [X] T001 Add `Setting` Prisma model (UUID PK, unique `key`, nullable `value`, snake_case `@map`, `@@index([key])`, `@@map("settings")`) to `apps/api/prisma/schema.prisma`
- [X] T002 Run `cd apps/api && pnpm prisma migrate dev --name m14_settings` to generate `apps/api/prisma/migrations/<timestamp>_m14_settings/migration.sql` and regenerate the Prisma client (depends on T001)
- [X] T003 [P] Create `UpdateSettingsSchema` (Zod) in `packages/dto/src/setting/update-settings.schema.ts` — plain `z.object({...})` (no `.strict()` — unknown keys are silently stripped, matching spec Business Rule #1) with optional `company_name` (1–255), `primary_color` (`/^#[0-9A-Fa-f]{6}$/`), `timezone` (refine against `Intl.supportedValuesOf('timeZone')`), `first_day_of_week` (enum sunday|monday|saturday), `date_format` (enum YYYY-MM-DD|DD/MM/YYYY|MM/DD/YYYY|DD-MM-YYYY); export `UpdateSettingsDto = z.infer<typeof UpdateSettingsSchema>`
- [X] T004 [P] Create barrel `packages/dto/src/setting/index.ts` re-exporting `./update-settings.schema` (depends on T003)
- [X] T005 [P] Add `export * from './setting';` to `packages/dto/src/index.ts` (depends on T004)
- [X] T006 [P] Create `packages/types/src/setting.ts` exporting `SettingsResource`, `PublicSettingsResource`, `LogoUploadResource` interfaces per data-model.md
- [X] T007 [P] Add `export * from './setting';` to `packages/types/src/index.ts` (depends on T006)
- [X] T008 Add `async function seedSettings()` to `apps/api/prisma/seed.ts` — idempotent `prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } })` for each predefined key (`company_name`="My Company", `logo_light`=null, `logo_dark`=null, `primary_color`="#3B82F6", `timezone`="UTC", `first_day_of_week`="sunday", `date_format`="YYYY-MM-DD"); call `await seedSettings()` from the existing `main()` (depends on T002)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: NestJS module skeleton wired into `AppModule` so user-story phases can hang concrete handlers off it.

**⚠️ CRITICAL**: No user story work can begin until Phase 2 is complete.

- [X] T009 Create `SettingService` skeleton in `apps/api/src/setting/setting.service.ts` — `@Injectable()`, constructor injects `PrismaService` and `StorageService`; private `PREDEFINED_KEYS` constant array; method stubs `getAll`, `bulkUpdate`, `uploadLogo`, `deleteLogo`, `getPublic` returning `throw new Error('not implemented')` — file must compile clean (depends on T002, T007)
- [X] T010 [P] Create `SettingController` skeleton in `apps/api/src/setting/setting.controller.ts` — `@Controller('admin/settings')` with `@UseGuards(AdminGuard, PermissionsGuard)` (JwtAuthGuard is APP_GUARD); per-route `@Permissions(PERMISSIONS.SETTINGS_VIEW)` on GET and `@Permissions(PERMISSIONS.SETTINGS_UPDATE)` on PATCH/POST/DELETE; inject `SettingService`; class body empty until US1/US3/US4 add routes (depends on T009)
- [X] T011 [P] Create `SettingPublicController` skeleton in `apps/api/src/setting/setting-public.controller.ts` — `@Controller('settings')`, inject `SettingService`; class body empty until US2 adds the route (depends on T009)
- [X] T012 Create `SettingModule` in `apps/api/src/setting/setting.module.ts` — `@Module({ imports: [PrismaModule, StorageModule], controllers: [SettingController, SettingPublicController], providers: [SettingService] })` (depends on T010, T011)
- [X] T013 Register `SettingModule` in `apps/api/src/app.module.ts` `imports` array (alphabetical insertion alongside other `./modules/*` imports) (depends on T012)

**Checkpoint**: `pnpm --filter api typecheck` passes; module compiles with no exposed routes; foundation ready.

---

## Phase 3: User Story 1 — Admin reads & updates non-logo settings (Priority: P1) 🎯 MVP

**Goal**: HR admin authenticates and can fetch the full settings object (with seeded defaults) and partially update non-logo fields. Validates hex color, IANA timezone, day/format enums.

**Independent Test**: Log in as admin, `GET /api/v1/admin/settings` → 200 with all 7 seeded keys (logos null). `PATCH` with `{"company_name":"Acme","primary_color":"#FF0000","timezone":"Africa/Cairo"}` → 200 reflecting changes; second `GET` confirms persistence. `PATCH` with bad hex → 422; bad timezone → 422; non-admin token → 403; no token → 401; `PATCH` with `logo_light` key → 200 with `logo_light` silently ignored (key not in schema; Business Rule #1).

### Implementation for User Story 1

- [X] T014 [US1] Implement `getAll(): Promise<SettingsResource>` in `apps/api/src/setting/setting.service.ts` — `prisma.setting.findMany()` returning all rows; build `Map<key, value>`; collect non-null logo UUIDs (`logo_light`, `logo_dark`); single `prisma.file.findMany({ where: { id: { in: ids } } })` to resolve; map to `FileResource` via `StorageService.toFileResource(file)`; build `SettingsResource` object with defaults applied for any missing keys (defense-in-depth in case seed not yet run); orphaned UUIDs (UUID set but file row missing) resolve to `null` and log a warning
- [X] T015 [US1] Implement `bulkUpdate(dto: UpdateSettingsDto): Promise<SettingsResource>` in `apps/api/src/setting/setting.service.ts` — defense-in-depth: filter dto keys against `PREDEFINED_KEYS` (excluding `logo_light`/`logo_dark`); for each remaining key, `prisma.setting.upsert({ where: { key }, update: { value: String(v) }, create: { key, value: String(v) } })` (run inside `prisma.$transaction` for atomicity across the per-key upserts); after success, return `await this.getAll()` (depends on T014)
- [X] T016 [US1] Add `@Get() getAll()` handler to `apps/api/src/setting/setting.controller.ts` calling `this.settingService.getAll()` and returning `{ message: 'Settings retrieved', data }` (depends on T014)
- [X] T017 [US1] Add `@Patch() @HttpCode(HttpStatus.OK) bulkUpdate()` handler to `apps/api/src/setting/setting.controller.ts` taking `@Body(new ZodValidationPipe(UpdateSettingsSchema)) dto: UpdateSettingsDto`, calling `this.settingService.bulkUpdate(dto)`, returning `{ message: 'Settings updated', data }` (depends on T015, T016)
- [X] T018 [P] [US1] Create `apps/api/src/setting/tests/setting.service.spec.ts` with `getAll` cases (defaults returned when no overrides; logo_light null when value null; logo_light returns FileResource when value points to existing file; orphaned UUID returns null + warning) and `bulkUpdate` cases (predefined keys upserted; unknown keys — and `logo_light`/`logo_dark` — in the dto are silently filtered by the service-layer `PREDEFINED_KEYS` guard before any `prisma.setting.upsert` call; transaction is used) using `jest.fn()` mocks for `PrismaService` and `StorageService` (depends on T014, T015)
- [X] T019 [P] [US1] Create `apps/api/src/setting/tests/setting.controller.spec.ts` covering `SettingController` routing/wiring — verifies `@UseGuards(AdminGuard, PermissionsGuard)` is on the class, `@Permissions` decorators on each route, `@Get` and `@Patch` decorators present, `@Body` is wrapped with `ZodValidationPipe(UpdateSettingsSchema)`, methods delegate to the injected `SettingService` mock; provide `RbacService` mock returning `Set(['settings.view', 'settings.update'])` so `PermissionsGuard` instantiates (depends on T016, T017)

**Checkpoint**: US1 fully functional. `pnpm jest src/setting/tests/setting.service.spec.ts` and `setting.controller.spec.ts` are green. Manual quickstart steps 4b–4g pass.

---

## Phase 4: User Story 2 — Unauthenticated branding for the login page (Priority: P1)

**Goal**: A login page (M27) can fetch the deployment's branding (`company_name`, logo URLs, `primary_color`) without authentication. Response is short-cached at the browser layer so repeat page loads don't hit the DB.

**Independent Test**: With no token, `GET /api/v1/settings/public` → 200 with `data: { company_name, logo_light_url, logo_dark_url, primary_color }`; response header `Cache-Control: public, max-age=60` present. Logo URLs are `null` initially. After uploading a logo (US3), the URL appears here within ~60s.

### Implementation for User Story 2

- [X] T020 [US2] Implement `getPublic(): Promise<PublicSettingsResource>` in `apps/api/src/setting/setting.service.ts` — read only the four branding keys (`company_name`, `logo_light`, `logo_dark`, `primary_color`); resolve logo UUIDs to URLs via `StorageService.toFileResource(file).url` (or `null`); return `{ company_name, logo_light_url, logo_dark_url, primary_color }`
- [X] T021 [US2] Add `@Public() @Get('public') @Header('Cache-Control', 'public, max-age=60') getPublic()` handler to `apps/api/src/setting/setting-public.controller.ts` — calls `this.settingService.getPublic()`, returns `{ message: 'Public settings retrieved', data }` (depends on T020)
- [X] T022 [P] [US2] Extend `apps/api/src/setting/tests/setting.service.spec.ts` with `getPublic` cases (returns only the 4 branding fields and excludes timezone/first_day_of_week/date_format; logo URLs null when no logo set; URLs returned when logos set) (depends on T020)
- [X] T023 [P] [US2] Create `apps/api/src/setting/tests/setting-public.controller.spec.ts` — verifies `@Public()` decorator metadata is present on the route (use `Reflector.get(IS_PUBLIC_KEY, handler)` or read decorator metadata directly), `@Header('Cache-Control', 'public, max-age=60')` is registered, route delegates to `service.getPublic()` (depends on T021)

**Checkpoint**: US2 fully functional. Anonymous curl returns branding + correct cache header. Login page (M27) can integrate.

---

## Phase 5: User Story 3 — Admin uploads / replaces logo files (Priority: P2)

**Goal**: HR admin uploads a `light` or `dark` logo. New file is durable before old file is deleted (Clarification Q2 atomicity). 2 MB / image-only validation.

**Independent Test**: With admin token, `POST /api/v1/admin/settings/logo` (multipart `variant=light`, `file=@logo.png`) → 201 with the new `FileResource`. Subsequent `GET /admin/settings` shows `logo_light` populated. Re-upload replaces the file (old one removed from `uploads/`). 3 MB file → 413; non-image → 422; `variant=neon` → 422; missing `file` → 422.

### Implementation for User Story 3

- [X] T024 [P] [US3] Create `UploadLogoVariantSchema` (Zod enum `light|dark`) and `UploadLogoVariant` type export in `apps/api/src/setting/dto/upload-logo.dto.ts`
- [X] T025 [US3] Implement `uploadLogo(variant: UploadLogoVariant, file: Express.Multer.File): Promise<LogoUploadResource>` in `apps/api/src/setting/setting.service.ts` — validate MIME (`image/jpeg|png|svg+xml`) → 422 `BadRequestException` if not; compute `key = 'logo_' + variant`; (1) `const newFile = await storage.upload(file.buffer, file.mimetype, 'branding', file.originalname)`; (2) read prior setting via `prisma.setting.findUnique({ where: { key } })` capturing `oldFileId`; (3) wrap setting upsert + (on success) old file delete: `try { await prisma.setting.upsert({ where:{key}, update:{value:newFile.id}, create:{key, value:newFile.id} }); } catch (e) { await storage.delete(newFile.id).catch(()=>{}); throw e; }`; (4) if `oldFileId`, `await storage.delete(oldFileId).catch((e) => logger.warn(...))`; return `{ variant, file: storage.toFileResource(newFile) }` (depends on T024)
- [X] T026 [US3] Add `@Post('logo') @HttpCode(HttpStatus.CREATED) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } })) uploadLogo()` handler to `apps/api/src/setting/setting.controller.ts` — takes `@Body('variant', new ZodValidationPipe(UploadLogoVariantSchema)) variant: UploadLogoVariant` and `@UploadedFile() file: Express.Multer.File | undefined`; throws `BadRequestException('File is required')` (→ 422 via global filter) if `file` is undefined; calls `service.uploadLogo(variant, file)`; returns `{ message: 'Logo uploaded successfully', data }` (depends on T024, T025)
- [X] T027 [P] [US3] Extend `apps/api/src/setting/tests/setting.service.spec.ts` with `uploadLogo` cases (success with no prior logo — no `storage.delete` call; replacement — old file deleted; partial-failure — DB upsert throws after upload, new file is cleaned up via `storage.delete(newFile.id)` and original error re-raised; partial-failure — old-file delete throws, new logo still set, warning logged; invalid MIME → `BadRequestException`) (depends on T025)
- [X] T028 [P] [US3] Extend `apps/api/src/setting/tests/setting.controller.spec.ts` with `POST /logo` cases — verifies `FileInterceptor` is applied with `fileSize: 2097152`, `variant` is validated by `ZodValidationPipe(UploadLogoVariantSchema)`, missing file produces 422-equivalent error, route delegates to `service.uploadLogo` (depends on T026)

**Checkpoint**: US3 fully functional. Quickstart steps 4h–4l pass.

---

## Phase 6: User Story 4 — Admin deletes logo files (Priority: P2)

**Goal**: HR admin removes an existing logo. Setting value is set to `null` only after successful storage delete. 404 when no logo exists.

**Independent Test**: With admin + a logo present, `DELETE /api/v1/admin/settings/logo/light` → 204; subsequent `GET` shows `logo_light: null`. Repeat → 404. `DELETE .../logo/neon` → 400 (variant validation).

### Implementation for User Story 4

- [X] T029 [US4] Implement `deleteLogo(variant: UploadLogoVariant): Promise<void>` in `apps/api/src/setting/setting.service.ts` — `key = 'logo_' + variant`; `const setting = await prisma.setting.findUnique({ where: { key } })`; if `!setting?.value` → throw `new NotFoundException('Logo not found')`; `await storage.delete(setting.value)`; `await prisma.setting.update({ where: { key }, data: { value: null } })` (depends on T009)
- [X] T030 [US4] Add `@Delete('logo/:variant') @HttpCode(HttpStatus.NO_CONTENT) deleteLogo()` handler to `apps/api/src/setting/setting.controller.ts` — `@Param('variant', new ZodValidationPipe(UploadLogoVariantSchema)) variant: UploadLogoVariant`; calls `await service.deleteLogo(variant)`; returns nothing (204) (depends on T029)
- [X] T031 [P] [US4] Extend `apps/api/src/setting/tests/setting.service.spec.ts` with `deleteLogo` cases (success — storage.delete called with current file id, then setting nulled; setting value null → throws `NotFoundException`; storage.delete throws → setting NOT nulled, error propagates) (depends on T029)
- [X] T032 [P] [US4] Extend `apps/api/src/setting/tests/setting.controller.spec.ts` with `DELETE /logo/:variant` cases — verifies `@HttpCode(204)` is applied, variant param validated by `ZodValidationPipe`, route delegates to `service.deleteLogo`, 404 from service propagates as 404 to client (via global filter) (depends on T030)

**Checkpoint**: All 4 user stories independently functional. Full module deliverable complete.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verify the integrated module passes its quality gates and complies with the constitution.

- [ ] T033 Run `cd apps/api && pnpm prisma db seed` — confirm 7 settings rows created idempotently; re-running does not overwrite admin overrides
- [ ] T034 Run `cd apps/api && pnpm jest src/setting` — all 3 spec files green
- [ ] T035 [P] Run `pnpm --filter @hrm/dto build && pnpm --filter @hrm/types build` — shared package `.d.ts` files updated for downstream packages
- [ ] T036 [P] Run `pnpm --filter api typecheck` (or `pnpm --filter api build`) — strict TS passes module-wide
- [ ] T037 Execute the manual smoke flow in `specs/014-settings-branding/quickstart.md` steps 4a–4o against a locally running API; verify expected status codes and `Cache-Control` header
- [ ] T038 Verify Constitution Principle I — run `git diff origin/main -- CLAUDE.md`; output MUST be empty. If anything was inadvertently appended (e.g. by an IDE auto-context tool), revert with `git checkout origin/main -- CLAUDE.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No external dependencies. Order within phase: T001 → T002 → T008; the dto/types chains (T003→T004→T005 and T006→T007) are independent of T001/T002 and can run in parallel.
- **Foundational (Phase 2)**: Depends on Setup completion. BLOCKS all user-story phases.
- **User Stories (Phase 3+)**: All depend on Foundational. US1 and US2 are independent and parallelizable; US3 and US4 are independent and parallelizable. (All four can be parallel if staffed, since they touch shared `setting.service.ts` / `setting.controller.ts` only via append-style additions — but a single dev should serialize within these files.)
- **Polish (Phase 7)**: Depends on whichever stories are in scope for the deliverable.

### User Story Dependencies

- **US1 (P1, MVP)**: Depends only on Phase 2.
- **US2 (P1)**: Depends only on Phase 2. Independent of US1 (uses `service.getPublic`, a separate code path).
- **US3 (P2)**: Depends only on Phase 2. Independent of US1/US2.
- **US4 (P2)**: Depends only on Phase 2. Logically pairs with US3 (a deletable logo must first be uploaded), but the test suite mocks the prior state so US4 is independently testable.

### Within Each User Story

- Service implementation before controller route registration (the route imports the typed service method).
- Controller route registration before its corresponding controller test (test asserts the route exists).
- Service tests can be authored in parallel with controller route addition (different files).

### Parallel Opportunities

- **Within Phase 1**: After T002 finishes, kick off (T003 → T004 → T005), (T006 → T007), and T008 in parallel.
- **Within Phase 2**: T010 [P] || T011 [P] after T009.
- **Within US1**: T018 [P] || T019 [P] after T017.
- **Within US2**: T022 [P] || T023 [P] after T021.
- **Within US3**: T027 [P] || T028 [P] after T026.
- **Within US4**: T031 [P] || T032 [P] after T030.
- **Across stories**: With multiple devs, US1/US2/US3/US4 may all run after Phase 2 (with care over shared `setting.service.ts` / `setting.controller.ts` writes — coordinate via PR rebases).
- **Within Phase 7**: T035 [P] || T036 [P].

---

## Parallel Example: Setup Phase

```bash
# After T002 (migrate dev) finishes, three independent tracks can run in parallel:

# Track A — DTO package
Task: "Create UpdateSettingsSchema in packages/dto/src/setting/update-settings.schema.ts"   # T003
# (then T004 in same track, then T005)

# Track B — Types package
Task: "Create resource interfaces in packages/types/src/setting.ts"                          # T006
# (then T007 in same track)

# Track C — Seed
Task: "Add seedSettings() to apps/api/prisma/seed.ts"                                        # T008
```

## Parallel Example: User Story 1 (after impl tasks land)

```bash
# After T017 finishes, the two test files are independent:
Task: "Create setting.service.spec.ts with getAll + bulkUpdate cases"                        # T018
Task: "Create setting.controller.spec.ts with admin route wiring tests"                      # T019
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Phase 1: Setup (8 tasks)
2. Phase 2: Foundational (5 tasks)
3. Phase 3: US1 (6 tasks)
4. **STOP & VALIDATE**: Admin can read/update settings. M17 unblocked for read-only consumption.

### Recommended Delivery Order

1. **MVP**: Phase 1 → Phase 2 → US1. Enables M17 (reads) and partial M27.
2. **Login page enabler**: + US2. M27 login page can render branded chrome.
3. **Branding completion**: + US3 + US4. Full feature.
4. **Polish**: Phase 7 quality gates.

### Parallel Team Strategy

Once Phase 2 is done (single dev hour or two), four developers can take US1, US2, US3, US4 in parallel. Coordinate writes to `setting.service.ts` and `setting.controller.ts` via small per-story PRs.

---

## Notes

- **[P] tasks** = different files, no dependencies on incomplete tasks at the same level.
- **[Story] label** is omitted for Setup, Foundational, and Polish phases per the rules; present on all user-story tasks.
- **Tests**: Service-level Jest specs are mandatory under Constitution V. Controller-wiring specs are included to satisfy the spec's acceptance-criteria intent at the structural level; full HTTP e2e (especially for `401`/`403` paths) is M32's responsibility.
- **CLAUDE.md must remain unchanged** — Phase 7 ends with a `git diff` check. Constitution Principle I is NON-NEGOTIABLE.
- **No `tenant_id`** is introduced anywhere. PaaS, single deployment per client.
- **Commit per task or per logical group**; do not bundle multiple stories into a single commit.
