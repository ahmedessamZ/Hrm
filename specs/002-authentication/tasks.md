# Tasks: M02 — Authentication System

**Input**: Design documents from `/specs/002-authentication/`  
**Branch**: `002-authentication`  
**Prerequisites**: M01 complete, plan.md + spec.md + research.md + data-model.md + contracts/auth-api.md

**Tests**: Not included (not requested in spec).

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks in the same phase
- **[Story]**: Which user story this task belongs to
- All file paths match the File Inventory in `plan.md`

---

## User Stories

| ID | Story | Priority | Deliverable |
|---|---|---|---|
| US1 | Admin authentication | P1 | Admin login + refresh + logout + /me |
| US2 | Employee authentication | P1 | Employee login (shares refresh/logout/me with US1) |
| US3 | Employee password reset | P2 | Forgot-password + reset-password via SMTP |

---

## Phase 1: Setup

**Purpose**: Install dependencies, configure environment, wire global middleware.

- [ ] T001 Install auth dependencies in `apps/api`: `@nestjs/passport passport passport-jwt @nestjs/jwt @nestjs/throttler @nestjs/schedule nodemailer bcryptjs cookie-parser` and dev types `@types/passport-jwt @types/nodemailer @types/bcryptjs @types/cookie-parser`
- [ ] T002 Add `app.use(cookieParser())` to `apps/api/src/main.ts` — required before any route reads `req.cookies`
- [ ] T003 Extend `apps/api/src/config/env.validation.ts` — add `JWT_SECRET` (string, min 32), `JWT_ACCESS_EXPIRES_IN` (z.coerce.number, default 900), `JWT_REFRESH_EXPIRES_IN` (z.coerce.number, default 604800), `SMTP_HOST`, `SMTP_PORT` (z.coerce.number, default 587), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `FRONTEND_URL` (z.string().url()), `SEED_ADMIN_EMAIL` (z.string().email()), `SEED_ADMIN_PASSWORD` (z.string().min(8))
- [ ] T004 Add all new env vars from T003 to `apps/api/.env` (use placeholder values for development)

**Checkpoint**: Dependencies installed, env vars validated at startup.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema, JWT infrastructure, shared token logic, and Zod schemas. MUST be complete before any user story work begins.

**⚠️ CRITICAL**: US1, US2, and US3 all depend on this phase.

### Database

- [ ] T005 Add all four models from `data-model.md` to `apps/api/prisma/schema.prisma`: `Admin`, `Employee`, `RefreshToken` (selector + tokenHash pattern), `PasswordResetToken` (email @unique, tokenHash @unique). See exact schema in `data-model.md`.
- [ ] T006 Run `pnpm prisma migrate dev --name add_auth_tables` from `apps/api` to generate and apply the migration
- [ ] T007 Create `apps/api/prisma/seed.ts` — upsert initial admin from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD` env vars using `bcryptjs.hash(password, 12)` and `prisma.admin.upsert({ where: { email }, update: { password: hash }, create: { email, password: hash, name: 'Super Admin', status: 'active' } })`. Using `update: { password: hash }` (not `{}`) ensures re-running `pnpm db:seed` with a new `SEED_ADMIN_PASSWORD` actually rotates the password — `update: {}` would silently do nothing. Add `"prisma": { "seed": "tsx prisma/seed.ts" }` to `apps/api/package.json`.

### Zod Schemas (`packages/dto`)

- [ ] T008 [P] Create `packages/dto/src/auth/admin-login.schema.ts` — `AdminLoginSchema`: `email` (z.string().email()), `password` (z.string().min(1))
- [ ] T009 [P] Create `packages/dto/src/auth/employee-login.schema.ts` — `EmployeeLoginSchema`: same fields as admin login
- [ ] T010 [P] Create `packages/dto/src/auth/forgot-password.schema.ts` — `ForgotPasswordSchema`: `email` (z.string().email())
- [ ] T011 [P] Create `packages/dto/src/auth/reset-password.schema.ts` — `ResetPasswordSchema`: `token` (z.string()), `password` (z.string().min(8)), `passwordConfirmation` (z.string())  with `.refine(data => data.password === data.passwordConfirmation, { message: 'Passwords do not match', path: ['passwordConfirmation'] })`
- [ ] T012 Create `packages/dto/src/auth/index.ts` — barrel: `export * from './admin-login.schema'; export * from './employee-login.schema'; export * from './forgot-password.schema'; export * from './reset-password.schema';`
- [ ] T013 Update `packages/dto/src/index.ts` — add `export * from './auth';`

### JWT Infrastructure

- [ ] T014 Create `apps/api/src/auth/interfaces/jwt-payload.interface.ts` — `interface JwtPayload { sub: string; type: 'admin' | 'employee'; iat: number; exp: number; }`
- [ ] T015 Create `apps/api/src/auth/interfaces/auth-user.interface.ts` — `interface AuthUser { id: string; type: 'admin' | 'employee'; }` (shape of `req.user` after JWT validation)
- [ ] T015b Create `packages/types/src/user-status.ts` — `export enum UserStatus { Active = 'active', Suspended = 'suspended' }`. Export from `packages/types/src/index.ts`. Use `UserStatus.Active` / `UserStatus.Suspended` everywhere in `AuthService`, `PasswordResetService`, and any future service that checks account status — eliminates magic string `'active'` / `'suspended'` scatter.
- [ ] T016 Create `apps/api/src/auth/strategies/jwt.strategy.ts` — Passport `JwtStrategy` extending `PassportStrategy(Strategy)`. Custom extractor: check `req.cookies?.['hrm_access_token']` first, fall back to `ExtractJwt.fromAuthHeaderAsBearerToken()`. Validate callback: return `{ id: payload.sub, type: payload.type }` as `AuthUser`. Inject `ConfigService` for `JWT_SECRET`.
- [ ] T017 Create `apps/api/src/auth/guards/jwt-auth.guard.ts` — `JwtAuthGuard` extending `AuthGuard('jwt')`. Override `canActivate` to check for `@Public()` metadata via `Reflector`; skip guard if present.
- [ ] T018 [P] Create `apps/api/src/auth/decorators/current-user.decorator.ts` — `@CurrentUser()` param decorator: `createParamDecorator((_, ctx) => ctx.switchToHttp().getRequest().user)`
- [ ] T019 [P] Create `apps/api/src/auth/decorators/public.decorator.ts` — `@Public()` metadata decorator: `SetMetadata('isPublic', true)`

### Token Service

- [ ] T020 Create `apps/api/src/auth/services/token.service.ts` with the following methods:
  - `generateAccessToken(userId: string, type: 'admin' | 'employee'): string` — sign JWT with `sub`, `type`, TTL from `JWT_ACCESS_EXPIRES_IN`
  - `generateRefreshToken(): { selector: string; rawToken: string; tokenHash: string }` — `selector = randomBytes(8).toString('base64url')`, `rawToken = randomBytes(32).toString('hex')`, `tokenHash = sha256(rawToken)`
  - `storeRefreshToken(userId, userType, selector, tokenHash, expiresAt): Promise<void>` — insert row in `refresh_tokens` via `PrismaService`
  - `rotateRefreshToken(cookieValue: string, prisma: PrismaClient): Promise<{ newSelector, newRawToken, userId, userType }>` — parse `selector.rawToken` from cookie, `WHERE selector = ?`, verify `sha256(rawToken) === row.tokenHash`, check not revoked (if revoked → revoke all for user → throw 401), check not expired → mark old revoked → insert new row (all in `prisma.$transaction`)
  - `revokeRefreshToken(selector: string): Promise<void>` — best-effort: `UPDATE SET revoked = true WHERE selector = ?` (if not found, ignore)
  - `revokeAllUserTokens(userId: string, userType: string): Promise<void>` — `UPDATE SET revoked = true WHERE userId AND userType`
  - `setAuthCookies(res: Response, accessToken: string, refreshToken: string): void` — set `hrm_access_token` (Max-Age=900000) and `hrm_refresh_token` (Max-Age=604800000), both `httpOnly: true, sameSite: 'strict', secure: NODE_ENV === 'production', path: '/'`
  - `clearAuthCookies(res: Response): void` — set both cookies with `Max-Age=0`, same attributes as above (including `SameSite=Strict`)

### AppModule Wiring

- [ ] T021 Update `apps/api/src/app.module.ts` — add to imports: `PrismaModule`, `ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])`, `ScheduleModule.forRoot()`, `AuthModule`. Add to providers: `{ provide: APP_GUARD, useClass: ThrottlerGuard }`.
- [ ] T022 Create `apps/api/src/auth/auth.module.ts` — declare controllers (`AdminAuthController`, `EmployeeAuthController`, `AuthController`), providers (`AuthService`, `TokenService`, `PasswordResetService`, `TokenCleanupService`, `JwtStrategy`). Import `PassportModule`, `PrismaModule`, and `JwtModule` with async config (`ScheduleModule` is registered globally in `AppModule`, not here):
  ```typescript
  JwtModule.registerAsync({
    inject: [ConfigService],
    useFactory: (config: ConfigService) => ({
      secret: config.get<string>('JWT_SECRET'),
      signOptions: { expiresIn: config.get<number>('JWT_ACCESS_EXPIRES_IN') },
    }),
  })
  ```

**Checkpoint**: `pnpm dev` starts without errors. `pnpm db:seed` creates the initial admin. JWT strategy resolves tokens from cookie and Bearer header.

---

## Phase 3: User Story 1 — Admin Authentication (P1) 🎯 MVP

**Goal**: Admin can log in with email/password, receive httpOnly JWT cookies, call `/auth/me`, refresh tokens, and log out.

**Independent Test**: `curl` admin login → get cookies → call `/auth/me` → call `/auth/refresh` → call `/auth/logout` → verify cookies cleared.

- [ ] T023 [US1] Create `apps/api/src/auth/services/auth.service.ts` with:
  - `adminLogin(dto: AdminLoginDto): Promise<{ accessToken, refreshToken, profile }>` — find admin by email (`prisma.admin.findUnique`), throw 401 if not found, `bcrypt.compare` password (throw 401 if mismatch), check `status === 'active'` (throw 403 if suspended), generate access + refresh tokens via `TokenService`, store refresh token, return profile `{ id, name, email, status }`
  - `getMe(user: AuthUser): Promise<AdminProfile | EmployeeProfile>` — re-query DB using `user.id` and `user.type`; throw 403 if `status !== 'active'`
- [ ] T024 [US1] Create `apps/api/src/auth/controllers/admin-auth.controller.ts` — `@Controller('auth/admin')`, route: `@Post('login') @Public() @Throttle({ default: { ttl: 60000, limit: 5 } })`. Inject `AuthService` and `TokenService`. Use `@Res({ passthrough: true })` to set cookies. Declare explicit return type `Promise<{ message: string; data: AdminProfileDto }>` where `AdminProfileDto = { id: string; name: string; email: string; status: string }` — TypeScript will reject any attempt to include a `token` field in the response, enforcing the "no tokens in JSON body" requirement at compile time rather than by convention.
- [ ] T025 [US1] Create `apps/api/src/auth/controllers/auth.controller.ts` — `@Controller('auth')`. Three routes:
  - `@Post('refresh') @Public() @Throttle({ default: { ttl: 60000, limit: 20 } })` — read `req.cookies['hrm_refresh_token']`, call `tokenService.rotateRefreshToken(cookieValue)`, set new cookies via `tokenService.setAuthCookies(res, ...)`, return `{ message: 'Token refreshed', data: null }`
  - `@Post('logout') @UseGuards(JwtAuthGuard)` — best-effort revocation: read `req.cookies['hrm_refresh_token']`; if present, parse the selector as `cookieValue.slice(0, cookieValue.indexOf('.'))` → call `tokenService.revokeRefreshToken(selector)`; if cookie absent or selector not found in DB, proceed silently. Always call `tokenService.clearAuthCookies(res)` and return `{ message: 'Logged out successfully', data: null }`.
  - `@Get('me') @UseGuards(JwtAuthGuard)` — call `authService.getMe(@CurrentUser() user)`, return profile with explicit return type `Promise<{ message: string; data: AdminProfileDto | EmployeeProfileDto }>`

**Checkpoint**: Admin login, /me, /refresh, /logout all work end-to-end with real cookies.

---

## Phase 4: User Story 2 — Employee Authentication (P1)

**Goal**: Employee can log in with email/password and receive the same httpOnly JWT cookies. Refresh/logout/me already work for employees via the `type` field in the JWT payload.

**Independent Test**: Employee login → cookies set with `type: 'employee'` in JWT → `/auth/me` returns employee profile with `employeeId`.

- [ ] T026 [US2] Add `employeeLogin(dto: EmployeeLoginDto): Promise<{ accessToken, refreshToken, profile }>` to `apps/api/src/auth/services/auth.service.ts` — same flow as `adminLogin` but queries `prisma.employee.findUnique`. Profile includes `{ id, employeeId, name, email, status }`.
- [ ] T027 [US2] Update `apps/api/src/auth/services/auth.service.ts` `getMe()` — employee branch already handled by `user.type === 'employee'` lookup in `prisma.employee.findUnique`; verify `employeeId` is included in employee profile return.
- [ ] T028 [US2] Create `apps/api/src/auth/controllers/employee-auth.controller.ts` — `@Controller('auth/employee')`. Route: `@Post('login') @Public() @Throttle({ default: { ttl: 60000, limit: 5 } })`. Same cookie-setting pattern as admin login. Declare explicit return type `Promise<{ message: string; data: EmployeeProfileDto }>` where `EmployeeProfileDto = { id: string; employeeId: string; name: string; email: string; status: string }` — TypeScript compile-time enforcement that no token field leaks into the response body.

**Checkpoint**: Employee login returns 200 with `employeeId` in data. `/auth/me` with an employee JWT returns employee profile. Suspended employee gets 403 on login and on /me.

---

## Phase 5: User Story 3 — Employee Password Reset (P2)

**Goal**: Employee can request a password reset email and use the link to set a new password.

**Independent Test**: Call forgot-password with seeded employee email → verify `password_reset_tokens` row inserted → call reset-password with raw token → verify employee password updated and all refresh tokens revoked.

- [ ] T029 [US3] Create `apps/api/src/auth/services/password-reset.service.ts` with:
  - `forgotPassword(email: string): Promise<void>` — find employee by email (`prisma.employee.findUnique`); if not found, return silently (no enumeration). Generate `rawToken = randomBytes(32).toString('hex')`, `tokenHash = createHash('sha256').update(rawToken).digest('hex')`. Upsert `PasswordResetToken`: `{ where: { email }, update: { tokenHash, expiresAt }, create: { email, tokenHash, expiresAt } }` where `expiresAt = new Date(Date.now() + 3600_000)`. Send reset email via nodemailer with link `${FRONTEND_URL}/portal/reset-password?token=${rawToken}`.
  - `resetPassword(token: string, newPassword: string): Promise<void>`:
    1. Compute `tokenHash = createHash('sha256').update(token).digest('hex')`
    2. `prisma.passwordResetToken.findUnique({ where: { tokenHash } })` — throw `UnprocessableEntityException('Invalid or expired reset token')` if not found or `record.expiresAt < new Date()`
    3. Resolve employee: `prisma.employee.findUnique({ where: { email: record.email } })` — this gives the `employee.id` needed for token revocation (the `PasswordResetToken` only stores `email`, not `userId`)
    4. Hash new password: `bcrypt.hash(newPassword, 12)`
    5. In `prisma.$transaction`: (a) update employee password, (b) delete reset token record, (c) `prisma.refreshToken.updateMany({ where: { userId: employee.id, userType: 'employee' }, data: { revoked: true } })`
- [ ] T030 [US3] Add forgot-password and reset-password routes to `apps/api/src/auth/controllers/employee-auth.controller.ts`:
  - `@Post('forgot-password') @Public() @Throttle({ default: { ttl: 60000, limit: 5 } })` — call `passwordResetService.forgotPassword(dto.email)`, always return `{ message: 'Password reset link sent', data: null }`
  - `@Post('reset-password') @Public() @Throttle({ default: { ttl: 60000, limit: 5 } })` — call `passwordResetService.resetPassword(dto.token, dto.password)`, return `{ message: 'Password reset successful', data: null }`
  - Use `ZodValidationPipe` (from `apps/api/src/common/pipes/zod-validation.pipe.ts`) with `ForgotPasswordSchema` and `ResetPasswordSchema`

**Checkpoint**: Forgot-password returns 200 for both valid and invalid emails. Reset-password with valid token updates password and revokes all refresh tokens. Expired token returns 422.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Token cleanup cron, global guard ordering verification.

- [ ] T031 Create `apps/api/src/auth/services/token-cleanup.service.ts` — `@Injectable()` service with `@Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)` method `cleanupExpiredTokens()`. Uses `PrismaService` to run `Promise.all([prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }), prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } })])`.
- [ ] T032 Verify `JwtAuthGuard` correctly skips routes decorated with `@Public()` using `Reflector`. Check that `ThrottlerGuard` (registered as `APP_GUARD`) runs before `JwtAuthGuard` on auth routes so rate-limit errors (429) are returned before auth errors (401).
- [ ] T033 Update `docs/STATUS.md` — mark M02 as `complete`.

---

## Dependencies (Story Completion Order)

```
Phase 1 (Setup)
    ↓
Phase 2 (Foundational) — T005–T022
    ↓              ↓
Phase 3 (US1)  Phase 4 (US2) ← can start in parallel once Phase 2 done
    ↓
Phase 5 (US3) ← depends on employee login working (Phase 4)
    ↓
Phase 6 (Polish)
```

---

## Parallel Execution Opportunities

| Group | Tasks | Can run in parallel because |
|---|---|---|
| Zod schemas | T008, T009, T010, T011 | Different files, no interdependencies |
| Decorators | T018, T019 | Different files |
| US1 + US2 foundation | T023–T025 can start while T026–T028 are prepared | US2 only adds a new method to AuthService |

---

## Suggested MVP Scope

**Phases 1 + 2 + 3** — Admin login, token refresh, logout, and /me. This delivers a working authenticated API that all subsequent modules (M03+) can guard with `@UseGuards(JwtAuthGuard)`.

Add **Phase 4** (employee login) immediately after — it's a single service method + controller.

**Phase 5** (password reset) can be deferred if SMTP is not yet configured.

---

## Implementation Notes for Each Task

| Task | Key reference |
|---|---|
| T005 | `data-model.md` — exact Prisma schema including corrections vs spec |
| T020 `rotateRefreshToken` | `research.md §2 + §3` — selector parse, sha256 compare, replay detection in `$transaction` |
| T020 `setAuthCookies` / `clearAuthCookies` | `contracts/auth-api.md` — must include `SameSite=Strict` on clear headers |
| T023 `adminLogin` | `research.md §8` — `@Res({ passthrough: true })` pattern |
| T025 logout | `contracts/auth-api.md` — best-effort revocation; always return 200 if access token valid |
| T025 `/auth/me` | `contracts/auth-api.md` — re-query DB, check status, return 403 for suspended |
| T029 `forgotPassword` | `data-model.md` — upsert not delete+insert |
| T029 `resetPassword` | `contracts/auth-api.md` — lookup by `tokenHash`, not by email |
| T031 | `research.md §5` — `CronExpression.EVERY_DAY_AT_MIDNIGHT` |
