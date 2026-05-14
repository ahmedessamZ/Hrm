# Quickstart: M02 — Authentication System

**Branch**: `002-authentication` | **Date**: 2026-04-12  
**Prerequisites**: M01 complete, branch `002-authentication` checked out

---

## 1. Install Dependencies

```bash
cd apps/api
pnpm add @nestjs/passport passport passport-jwt @nestjs/jwt
pnpm add @nestjs/throttler @nestjs/schedule
pnpm add nodemailer bcryptjs nanoid cookie-parser
pnpm add -D @types/passport-jwt @types/nodemailer @types/bcryptjs @types/cookie-parser
```

---

## 2. Add Env Vars

Add to `apps/api/.env`:

```env
JWT_SECRET=your-secret-key-at-least-32-chars
JWT_ACCESS_EXPIRES_IN=900
JWT_REFRESH_EXPIRES_IN=604800

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=noreply@company.com
SMTP_PASS=app-specific-password
MAIL_FROM="HRM" <noreply@company.com>
FRONTEND_URL=http://localhost:3000

SEED_ADMIN_EMAIL=admin@company.com
SEED_ADMIN_PASSWORD=ChangeMe123!
```

Update `apps/api/src/config/env.validation.ts` to validate all new vars (see `research.md §9`).

---

## 3. Add Prisma Models + Migrate

Add the four models from `data-model.md` to `apps/api/prisma/schema.prisma`, then:

```bash
cd apps/api
pnpm prisma migrate dev --name add_auth_tables
pnpm prisma generate
```

---

## 4. Seed Initial Admin

```bash
cd apps/api
pnpm db:seed
```

This upserts the admin from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD`. Safe to re-run (idempotent).

---

## 5. Wire AppModule

`apps/api/src/app.module.ts` additions:

```typescript
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,                                    // Added M02 — first migration exists now
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    ScheduleModule.forRoot(),
    AuthModule,
    CommonModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard }, // enables @Throttle() on routes
  ],
})
export class AppModule {}
```

---

## 6. Register cookie-parser in main.ts

```typescript
import cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser()); // REQUIRED — without this, req.cookies is always undefined
  // ... rest of bootstrap
}
```

---

## 7. Smoke Test

```bash
# Start the API
pnpm dev

# Admin login
curl -c cookies.txt -X POST http://localhost:3001/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@company.com","password":"ChangeMe123!"}'
# Expected: 200, Set-Cookie headers, admin profile in data

# Me (with cookies)
curl -b cookies.txt http://localhost:3001/api/v1/auth/me
# Expected: 200, admin profile

# Refresh
curl -b cookies.txt -c cookies.txt -X POST http://localhost:3001/api/v1/auth/refresh
# Expected: 200, new Set-Cookie headers

# Logout
curl -b cookies.txt -X POST http://localhost:3001/api/v1/auth/logout
# Expected: 200, Max-Age=0 Set-Cookie headers

# Rate limit test (6th request within 60s)
for i in {1..6}; do
  curl -X POST http://localhost:3001/api/v1/auth/admin/login \
    -H "Content-Type: application/json" \
    -d '{"email":"x@x.com","password":"x"}'
done
# Expected: first 5 return 401, 6th returns 429
```

---

## 8. Key Implementation Notes

| Concern | Approach |
|---|---|
| Refresh token lookup | `WHERE selector = ?` then `sha256(rawToken) === row.tokenHash` — never bcrypt for tokens |
| Refresh token storage in cookie | `{selector}.{rawToken}` — dot-separated |
| Cookie setting | `@Res({ passthrough: true })` so `ResponseInterceptor` still wraps the body |
| Throttle wiring | `APP_GUARD: ThrottlerGuard` in providers — `@Throttle()` decorator does nothing without this |
| Logout revocation | Best-effort — if `hrm_refresh_token` cookie absent, proceed silently and still return 200 |
| `/me` suspended check | Re-query DB — do not trust JWT payload for `status` |
| Reset URL | No `email` in query string — `?token={rawToken}` only |
| Password min on login | 1 char — intentional, no format policy at login stage |
| SMTP_PORT env type | `z.coerce.number()` in env schema — env vars are strings, nodemailer expects a number |
| SameSite on cookie clear | Must include `SameSite=Strict` to match set attributes — some browsers reject mismatched clears |

---

## 9. File Checklist

```
[ ] apps/api/src/app.module.ts              — PrismaModule, AuthModule, ThrottlerModule, ScheduleModule, APP_GUARD
[ ] apps/api/src/main.ts                   — cookieParser() middleware
[ ] apps/api/src/config/env.validation.ts  — JWT, SMTP, FRONTEND_URL, SEED vars
[ ] apps/api/prisma/schema.prisma          — Admin, Employee, RefreshToken, PasswordResetToken
[ ] apps/api/prisma/seed.ts                — Initial admin upsert
[ ] apps/api/src/auth/auth.module.ts
[ ] apps/api/src/auth/controllers/ (×3)
[ ] apps/api/src/auth/services/ (×4)
[ ] apps/api/src/auth/strategies/jwt.strategy.ts
[ ] apps/api/src/auth/guards/jwt-auth.guard.ts
[ ] apps/api/src/auth/decorators/ (×2)
[ ] apps/api/src/auth/interfaces/ (×2)
[ ] packages/dto/src/auth/ (×5 files)
[ ] packages/dto/src/index.ts              — export * from './auth'
```
