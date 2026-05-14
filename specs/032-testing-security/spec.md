# M32 — Testing & Security

**Status:** `not-started`
**Layer:** platform
**Depends on:** M01-M17 (all API modules)
**Required by:** M33

---

## Spec

Comprehensive end-to-end testing suite and security hardening for the entire API layer. E2E tests cover all modules using Jest and Supertest against a dedicated test database. The test suite validates authentication flows, RBAC permission enforcement, CRUD operations for every resource, validation error handling, and edge cases. Security hardening includes CORS configuration, rate limiting via NestJS Throttler, input sanitization, and HTTP security headers. This is a PaaS -- no multi-tenancy, no tenant scoping in tests.

---

## Scope

### In scope
- Test database setup and configuration (separate PostgreSQL database)
- Prisma test migration strategy (prisma migrate deploy to test DB)
- Jest + Supertest configuration for E2E testing
- Test utility helpers (auth helper, factory helper, cleanup helper)
- Auth E2E tests: login, refresh, logout, expired token, invalid credentials, suspended account
- RBAC E2E tests: permission enforcement per role for all protected endpoints
- CRUD E2E tests for all 12 resource modules (M04-M15)
- Validation error testing: missing fields, invalid formats, boundary values
- Error response format consistency testing
- CORS configuration for allowed origins
- Rate limiting via NestJS Throttler (login, forgot-password endpoints)
- Input sanitization middleware (strip HTML, prevent XSS)
- HTTP security headers (Helmet middleware)
- SQL injection prevention verification (Prisma parameterized queries)

### Out of scope
- Frontend component tests (separate testing module)
- Performance/load testing
- Penetration testing
- Security audit by external firm
- Automated vulnerability scanning (future CI integration)
- Browser-based E2E tests (Playwright/Cypress)

---

## Database Tables

_No new database tables. Tests use a separate test database with the same schema._

---

## API Endpoints

_No new API endpoints. This module tests existing endpoints from M02-M15._

---

## Test Infrastructure

### Test Database Configuration

```
# .env.test
DATABASE_URL="postgresql://user:pass@localhost:5432/hrm_test"
JWT_SECRET="test-jwt-secret"
JWT_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"
```

- Separate PostgreSQL database `hrm_test` for isolation
- `prisma migrate deploy` runs before test suite starts
- Database truncated between test files (not between individual tests within a file)
- Seeded with minimal required data: at least one admin, one department, one position

### Jest Configuration

```ts
// jest.e2e.config.ts
{
  moduleFileExtensions: ['js', 'ts'],
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  testTimeout: 30000,
  globalSetup: './test/setup.ts',
  globalTeardown: './test/teardown.ts',
  setupFilesAfterSetup: ['./test/jest-setup.ts'],
}
```

### Test Utilities

#### AuthHelper (`test/helpers/auth.helper.ts`)
- `loginAsAdmin(app)` -- authenticates as admin, returns cookies
- `loginAsEmployee(app, employeeId?)` -- authenticates as employee, returns cookies
- `getAuthCookies(response)` -- extracts auth cookies from response headers
- `makeAuthRequest(app, method, path, cookies, body?)` -- shorthand for authenticated requests

#### FactoryHelper (`test/helpers/factory.helper.ts`)
- `createTestAdmin(prisma, overrides?)` -- creates admin with hashed password
- `createTestEmployee(prisma, overrides?)` -- creates employee with department/position
- `createTestDepartment(prisma, overrides?)` -- creates department
- `createTestPosition(prisma, overrides?)` -- creates position
- `createTestAttendance(prisma, employeeId, overrides?)` -- creates attendance record
- `createTestRequest(prisma, employeeId, overrides?)` -- creates leave request
- `createTestAsset(prisma, overrides?)` -- creates asset
- `createTestDocument(prisma, overrides?)` -- creates document with folder and file
- `createTestHoliday(prisma, overrides?)` -- creates holiday
- `createTestMedicalRecord(prisma, employeeId, overrides?)` -- creates medical record

#### CleanupHelper (`test/helpers/cleanup.helper.ts`)
- `truncateAllTables(prisma)` -- truncates all tables in correct order (respecting FKs)
- `seedMinimalData(prisma)` -- seeds admin, department, position for test prerequisites

---

## Test Suites

### Auth Tests (`test/auth.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Admin login success | POST | `/api/v1/auth/admin/login` | 200, sets httpOnly cookies, returns profile |
| Admin login invalid password | POST | `/api/v1/auth/admin/login` | 401, error message |
| Admin login non-existent email | POST | `/api/v1/auth/admin/login` | 401, error message |
| Employee login success | POST | `/api/v1/auth/employee/login` | 200, sets httpOnly cookies |
| Employee login suspended account | POST | `/api/v1/auth/employee/login` | 403, suspension message |
| Token refresh success | POST | `/api/v1/auth/refresh` | 200, new cookies set |
| Token refresh with expired token | POST | `/api/v1/auth/refresh` | 401 |
| Logout clears cookies | POST | `/api/v1/auth/logout` | 200, cookies cleared |
| Access protected route without token | GET | `/api/v1/admin/employees` | 401 |
| Access protected route with expired token | GET | `/api/v1/admin/employees` | 401 |
| Forgot password valid email | POST | `/api/v1/auth/employee/forgot-password` | 200 |
| Reset password with valid token | POST | `/api/v1/auth/employee/reset-password` | 200 |
| Reset password with expired token | POST | `/api/v1/auth/employee/reset-password` | 400 |
| Login throttle after 5 attempts | POST | `/api/v1/auth/admin/login` | 429 |

### RBAC Tests (`test/rbac.e2e-spec.ts`)

RBAC tests are split into two sub-suites:

#### (a) Permission Tests

One Jest `it()` per `PERMISSIONS.*` constant. Pattern: create an admin whose role has exactly that one permission, verify 200; create an admin with a role that does NOT have that permission, verify 403. Every constant exported from `src/common/permissions.constants.ts` must have a corresponding test.

```ts
it('PERMISSIONS.EMPLOYEE_VIEW — allows GET /admin/employees', async () => {
  const { cookies } = await loginAsAdminWithPermissions(app, [PERMISSIONS.EMPLOYEE_VIEW]);
  await request(app.getHttpServer())
    .get('/api/v1/admin/employees')
    .set('Cookie', cookies)
    .expect(200);
});

it('PERMISSIONS.EMPLOYEE_VIEW — blocks GET /admin/employees when missing', async () => {
  const { cookies } = await loginAsAdminWithPermissions(app, []); // no permissions
  await request(app.getHttpServer())
    .get('/api/v1/admin/employees')
    .set('Cookie', cookies)
    .expect(403);
});
```

#### (b) Guard Tests

Tests that the guard logic itself enforces correct token types — independent of specific permissions:

| Test | Expected |
|---|---|
| `AdminGuard` — valid admin JWT token | Passes guard (200) |
| `AdminGuard` — employee JWT token on admin endpoint | 401 (wrong token type) |
| `AdminGuard` — no token | 401 |
| `EmployeeGuard` — valid employee JWT token | Passes guard (200) |
| `EmployeeGuard` — admin JWT token on employee endpoint | 401 (wrong token type) |
| `EmployeeGuard` — no token | 401 |
| `JwtAuthGuard` — expired access token | 401 |
| `JwtAuthGuard` — tampered signature | 401 |

```ts
it('AdminGuard — employee token is rejected with 401', async () => {
  const { cookies } = await loginAsEmployee(app);
  await request(app.getHttpServer())
    .get('/api/v1/admin/employees')
    .set('Cookie', cookies)
    .expect(401);
});

it('EmployeeGuard — admin token is rejected with 401', async () => {
  const { cookies } = await loginAsAdmin(app);
  await request(app.getHttpServer())
    .get('/api/v1/employee/profile')
    .set('Cookie', cookies)
    .expect(401);
});
```

#### Original summary table (preserved for reference)

| Test | Expected |
|---|---|
| Admin can access admin endpoints | 200 |
| Employee cannot access admin endpoints | 401 |
| Employee can access own profile | 200 |
| Employee cannot access other employee's data | 403 |
| Admin with `manage_employees` role can create employees | 200 |
| Admin without `manage_employees` role is denied | 403 |
| Super admin role has access to all endpoints | 200 |

### Employee CRUD Tests (`test/employees.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| List employees with pagination | GET | `/api/v1/admin/employees` | 200, paginated |
| List with search filter | GET | `/api/v1/admin/employees?search=ahmed` | 200, filtered |
| Create employee with valid data | POST | `/api/v1/admin/employees` | 201 |
| Create employee missing required fields | POST | `/api/v1/admin/employees` | 422 |
| Create employee duplicate email | POST | `/api/v1/admin/employees` | 422 |
| View employee detail | GET | `/api/v1/admin/employees/:id` | 200 |
| View non-existent employee | GET | `/api/v1/admin/employees/:id` | 404 |
| Update employee | PUT | `/api/v1/admin/employees/:id` | 200 |
| Soft delete employee | DELETE | `/api/v1/admin/employees/:id` | 200 |
| Bulk import with valid Excel | POST | `/api/v1/admin/employees/import` | 200 |
| Employee view own profile | GET | `/api/v1/employee/profile` | 200 |
| Employee update limited fields | PUT | `/api/v1/employee/profile` | 200 |
| Employee cannot update restricted fields | PUT | `/api/v1/employee/profile` | 422 |

### Attendance CRUD Tests (`test/attendance.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| List attendance records | GET | `/api/v1/admin/attendance` | 200, paginated |
| Create manual attendance | POST | `/api/v1/admin/attendance` | 201 |
| Employee check-in | POST | `/api/v1/employee/attendance/check-in` | 200 |
| Employee double check-in same day | POST | `/api/v1/employee/attendance/check-in` | 400 |
| Employee check-out | POST | `/api/v1/employee/attendance/check-out` | 200 |
| Employee check-out without check-in | POST | `/api/v1/employee/attendance/check-out` | 400 |
| Get live duration while checked in | GET | `/api/v1/employee/attendance/duration` | 200 |
| Get monthly stats | GET | `/api/v1/employee/attendance/stats` | 200 |

### Leave Request Tests (`test/requests.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Submit vacation request | POST | `/api/v1/employee/requests` | 201 |
| Submit request exceeding balance | POST | `/api/v1/employee/requests` | 422 |
| Submit request on holiday | POST | `/api/v1/employee/requests` | 422 |
| Admin approve request | PUT | `/api/v1/admin/requests/:id/approve` | 200 |
| Admin reject request with reason | PUT | `/api/v1/admin/requests/:id/reject` | 200 |
| Employee cancel pending request | PUT | `/api/v1/employee/requests/:id/cancel` | 200 |
| Employee cancel non-pending request | PUT | `/api/v1/employee/requests/:id/cancel` | 400 |
| Get leave balance | GET | `/api/v1/employee/balance` | 200 |

### Asset Tests (`test/assets.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| List assets with filters | GET | `/api/v1/admin/assets` | 200 |
| Create asset | POST | `/api/v1/admin/assets` | 201 |
| Create asset duplicate serial number | POST | `/api/v1/admin/assets` | 422 |
| Assign asset to employee | POST | `/api/v1/admin/assets/:id/assign` | 200 |
| Assign already-assigned asset | POST | `/api/v1/admin/assets/:id/assign` | 400 |
| Return asset | POST | `/api/v1/admin/assets/:id/return` | 200 |
| Delete available asset | DELETE | `/api/v1/admin/assets/:id` | 200 |
| Delete assigned asset rejected | DELETE | `/api/v1/admin/assets/:id` | 400 |
| Employee view own assets | GET | `/api/v1/employee/assets` | 200 |

### Document Tests (`test/documents.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Create folder | POST | `/api/v1/admin/folders` | 201 |
| Create nested folder | POST | `/api/v1/admin/folders` | 201 |
| Delete empty folder | DELETE | `/api/v1/admin/folders/:id` | 200 |
| Delete non-empty folder rejected | DELETE | `/api/v1/admin/folders/:id` | 400 |
| Upload document | POST | `/api/v1/admin/documents` | 201 |
| Upload oversized file | POST | `/api/v1/admin/documents` | 422 |
| Soft delete document | DELETE | `/api/v1/admin/documents/:id` | 200 |
| Restore document | POST | `/api/v1/admin/documents/:id/restore` | 200 |
| Employee view own documents | GET | `/api/v1/employee/documents` | 200 |
| Employee download document | GET | `/api/v1/employee/documents/:id/download` | 200 |

### Holiday Tests (`test/holidays.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Create holiday | POST | `/api/v1/admin/holidays` | 201 |
| List holidays by year | GET | `/api/v1/admin/holidays?year=2025` | 200 |
| Update holiday | PUT | `/api/v1/admin/holidays/:id` | 200 |
| Delete holiday | DELETE | `/api/v1/admin/holidays/:id` | 200 |
| Employee view upcoming holidays | GET | `/api/v1/employee/holidays` | 200 |

### Medical Insurance Tests (`test/medical-records.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Create medical record | POST | `/api/v1/admin/medical-records` | 201 |
| Create duplicate for same employee | POST | `/api/v1/admin/medical-records` | 422 |
| Update medical record | PATCH | `/api/v1/admin/medical-records/:id` | 200 |
| Delete medical record | DELETE | `/api/v1/admin/medical-records/:id` | 200 |

### Notification Tests (`test/notifications.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Broadcast to all | POST | `/api/v1/admin/notifications/broadcast` | 201 |
| Broadcast to department | POST | `/api/v1/admin/notifications/broadcast` | 201 |
| Employee list notifications | GET | `/api/v1/employee/notifications` | 200 |
| Employee mark as read | PATCH | `/api/v1/employee/notifications/:id/read` | 200 |
| Employee mark all as read | PATCH | `/api/v1/employee/notifications/read-all` | 200 |
| Employee unread count | GET | `/api/v1/employee/notifications/unread-count` | 200 |

### Analytics Tests (`test/analytics.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Admin overview stats | GET | `/api/v1/admin/analytics/overview` | 200, all fields present |
| Overview with no data | GET | `/api/v1/admin/analytics/overview` | 200, zero/empty defaults |
| Employee dashboard summary | GET | `/api/v1/employee/dashboard` | 200, all fields present |

### Settings Tests (`test/settings.e2e-spec.ts`)

| Test | Method | Path | Expected |
|---|---|---|---|
| Get all settings | GET | `/api/v1/admin/settings` | 200, all keys present |
| Update settings | PUT | `/api/v1/admin/settings` | 200 |
| Upload light logo | POST | `/api/v1/admin/settings/logo` | 200 |
| Delete logo | DELETE | `/api/v1/admin/settings/logo/light` | 200 |

---

---

## i18n Testing Strategy

### Per-Module Arabic Response Assertion

Every module's integration test suite MUST include at least one test that sends `Accept-Language: ar` and asserts the response `body.message` matches the Arabic translation from `apps/api/src/i18n/ar/<namespace>.json`. The same test (or a paired sibling) must assert the English string when `Accept-Language: en` is sent.

**Pattern (applied to every module's canonical "success" and "not found" paths):**

```ts
import * as fs from 'fs';

it('returns Arabic message for GET /admin/employees when Accept-Language: ar', async () => {
  const arTranslations = JSON.parse(
    fs.readFileSync('apps/api/src/i18n/ar/employee.json', 'utf-8'),
  );
  const { cookies } = await loginAsAdmin(app);

  const res = await request(app.getHttpServer())
    .get('/api/v1/admin/employees')
    .set('Cookie', cookies)
    .set('Accept-Language', 'ar')
    .expect(200);

  expect(res.body.message).toBe(arTranslations['retrieved']); // key: 'employee.retrieved'
});

it('returns English message for GET /admin/employees when Accept-Language: en', async () => {
  const enTranslations = JSON.parse(
    fs.readFileSync('apps/api/src/i18n/en/employee.json', 'utf-8'),
  );
  const { cookies } = await loginAsAdmin(app);

  const res = await request(app.getHttpServer())
    .get('/api/v1/admin/employees')
    .set('Cookie', cookies)
    .set('Accept-Language', 'en')
    .expect(200);

  expect(res.body.message).toBe(enTranslations['retrieved']);
});
```

**Minimum coverage required** — at least one success + one error path in Arabic for these high-traffic flows (others encouraged):

| Module | Success key | Error key |
|---|---|---|
| auth | `auth.login_success` | `auth.invalid_credentials` |
| employee | `employee.retrieved` | `employee.not_found` |
| leave | `leave.request_submitted` | `leave.not_found` |
| document | `document.retrieved` | `document.not_found` |
| department | `department.retrieved` | `department.not_found` |
| position | `position.retrieved` | `position.not_found` |
| attendance | `attendance.retrieved` | `attendance.not_found` |
| asset | `asset.retrieved` | `asset.not_found` |
| holiday | `holiday.retrieved` | `holiday.not_found` |
| notification | `notification.retrieved` | `notification.not_found` |
| setting | `setting.retrieved` | `setting.not_found` |
| analytics | `analytics.overview_retrieved` | — |

**Validation error messages in Arabic** — at least one test per module must send a malformed request with `Accept-Language: ar` and assert both:
1. HTTP 422
2. `res.body.message` is the Arabic translation of the validation failure key from `apps/api/src/i18n/ar/validation.json`

### i18n Key Parity Test (`apps/api/src/i18n/i18n-parity.spec.ts`)

A standalone Jest spec (not an E2E test — runs in unit test mode) that reads all `en/*.json` and `ar/*.json` files under `apps/api/src/i18n/` and asserts exact key-set equality. Missing or extra keys cause the test to fail with a descriptive message.

```ts
// apps/api/src/i18n/i18n-parity.spec.ts
import * as fs from 'fs';
import * as path from 'path';

const I18N_DIR = path.resolve(__dirname);

function getKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const full = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'object' && v !== null
      ? getKeys(v as Record<string, unknown>, full)
      : [full];
  });
}

describe('i18n key parity (en vs ar)', () => {
  const namespaces = fs
    .readdirSync(path.join(I18N_DIR, 'en'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''));

  test.each(namespaces)('namespace "%s" has identical keys in en and ar', (ns) => {
    const enPath = path.join(I18N_DIR, 'en', `${ns}.json`);
    const arPath = path.join(I18N_DIR, 'ar', `${ns}.json`);

    expect(fs.existsSync(arPath)).toBe(true); // ar file must exist

    const enKeys = getKeys(JSON.parse(fs.readFileSync(enPath, 'utf-8'))).sort();
    const arKeys = getKeys(JSON.parse(fs.readFileSync(arPath, 'utf-8'))).sort();

    const missingInAr = enKeys.filter((k) => !arKeys.includes(k));
    const extraInAr = arKeys.filter((k) => !enKeys.includes(k));

    if (missingInAr.length > 0) {
      throw new Error(`MISSING in ar/${ns}.json: [${missingInAr.join(', ')}]`);
    }
    if (extraInAr.length > 0) {
      throw new Error(`EXTRA in ar/${ns}.json (not in en): [${extraInAr.join(', ')}]`);
    }

    expect(arKeys).toEqual(enKeys);
  });
});
```

The same pattern is applied for `apps/web/messages/en.json` vs `apps/web/messages/ar.json` in a sibling spec at `apps/web/src/i18n-parity.spec.ts`.

This spec runs as part of `pnpm test` (unit test suite) and blocks CI if any key is missing on either side.

---

## Error Response Shape Contract

All API responses — success and error — must conform to a documented contract. Tests must assert both the HTTP status and the shape of the body, not just one of them.

### Success Shape

```typescript
type SuccessResponse<T> = {
  status: true;
  message: string;   // translated per Accept-Language
  data: T;
  meta?: PaginationMeta; // present only on paginated list responses
};
```

### Error Shape

```typescript
type ErrorResponse = {
  status: false;
  message: string;       // translated per Accept-Language
  errors?: Record<string, string[]>; // ALWAYS present on 422 responses; optional on others
};
```

**Rules enforced in tests:**

1. Every 2xx response must have `status: true` and a `message` string.
2. Every 4xx / 5xx response must have `status: false` and a `message` string.
3. Every 422 response MUST have `errors` as a `Record<string, string[]>` — never omit it.
4. `errors` MUST NOT appear on non-422 error responses (e.g., 401, 403, 404 must NOT have an `errors` field, or it must be `undefined`).

**Test helpers:**

```ts
// test/helpers/shape.helper.ts
export function assertSuccessShape(body: unknown): void {
  expect(body).toMatchObject({ status: true, message: expect.any(String) });
  expect((body as any).data).toBeDefined();
}

export function assertErrorShape(body: unknown, expectErrors = false): void {
  expect(body).toMatchObject({ status: false, message: expect.any(String) });
  if (expectErrors) {
    expect((body as any).errors).toBeDefined();
    expect(typeof (body as any).errors).toBe('object');
  } else {
    expect((body as any).errors).toBeUndefined();
  }
}

// Usage in tests:
// assertSuccessShape(res.body);
// assertErrorShape(res.body, true);  // 422 — errors field required
// assertErrorShape(res.body, false); // 401/403/404 — no errors field
```

Every test file must call `assertSuccessShape` / `assertErrorShape` in addition to `.expect(<status>)`.

---

## Seed Data for Determinism

Test factories use hardcoded UUIDs so test assertions can reference predictable IDs without database round-trips. All hardcoded IDs follow the `xxxxxxxx-0000-0000-0000-00000000000N` pattern to be instantly recognisable as test fixtures.

```ts
// test/helpers/seeds.ts  — canonical test fixture IDs and data
export const SEEDS = {
  admin: {
    id:       'aaaaaaaa-0000-0000-0000-000000000001',
    email:    'admin@test.hrm',
    password: 'TestAdmin@123',
  },
  employee: {
    id:       'eeeeeeee-0000-0000-0000-000000000001',
    email:    'employee@test.hrm',
    password: 'TestEmp@123',
  },
  department: {
    id:   'dddddddd-0000-0000-0000-000000000001',
    name: 'Engineering',
  },
  position: {
    id:    'pppppppp-0000-0000-0000-000000000001',
    title: 'Software Engineer',
  },
  holidayUpcoming: {
    id:   'hhhhhhhh-0000-0000-0000-000000000001',
    name: 'Test Holiday',
    // date set dynamically to tomorrow at seed time
  },
  asset: {
    id:            'aaaaaaaa-1111-0000-0000-000000000001',
    serial_number: 'SN-TEST-0001',
  },
};
```

`seedMinimalData(prisma)` in `cleanup.helper.ts` inserts rows using these IDs. Tests that assert `res.body.data.id` use `SEEDS.<entity>.id` instead of saving from a prior create response. This eliminates order-dependency between test cases.

---

## Security Configuration

### CORS (`main.ts`)

The list of allowed origins is driven entirely by the `ALLOWED_ORIGINS` environment variable — no hardcoded URLs.

```ts
// .env / .env.production
// ALLOWED_ORIGINS=http://localhost:3000,https://app.example.com

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.enableCors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman, server-to-server)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept-Language', 'X-Lang', 'X-Request-ID'],
})
```

`ALLOWED_ORIGINS` is a **required** env var in production. Empty or missing value allows all origins (dev-friendly default — `.env.test` leaves it empty). A non-empty value is treated as a comma-separated allow-list; any origin not in the list is rejected with a CORS error. The E2E test suite verifies both paths: allow-all when empty, and rejection when a non-empty list is set and the request origin is not listed.

### Rate Limiting (NestJS Throttler)

```ts
ThrottlerModule.forRoot([
  { name: 'short', ttl: 60000, limit: 10 },   // 10 requests per minute (general)
  { name: 'auth', ttl: 60000, limit: 5 },       // 5 attempts per minute (login)
])
```

Applied via decorators:
- `@Throttle({ auth: { limit: 5, ttl: 60000 } })` on login, forgot-password, reset-password
- Global `@UseGuards(ThrottlerGuard)` for general rate limiting

### Helmet (HTTP Security Headers)

```ts
app.use(helmet({
  // CSP is set explicitly — the NestJS API serves only JSON, not HTML, so
  // the policy is intentionally restrictive.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc:  ["'none'"],
      objectSrc:  ["'none'"],
      frameAncestors: ["'none'"],  // equivalent to X-Frame-Options: DENY
    },
  },
  crossOriginEmbedderPolicy: false, // not relevant for a JSON API
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: {
    maxAge: 63072000, // 2 years
    includeSubDomains: true,
    preload: true,
  },
}))
```

Headers verified in `test/security.e2e-spec.ts`:

| Header | Expected Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` (via CSP `frame-ancestors 'none'`) |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Permitted-Cross-Domain-Policies` | `none` |
| `X-Download-Options` | `noopen` |
| `X-XSS-Protection` | `0` (modern browsers — disabled in favour of CSP) |

Test:

```ts
it('sets all required security headers', async () => {
  const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['strict-transport-security']).toContain('max-age=');
  expect(res.headers['referrer-policy']).toBeDefined();
});
```

### Input Sanitization

The API uses `ZodValidationPipe` (registered globally in `AppModule`) — NOT NestJS's built-in `ValidationPipe`. Zod schemas in `@hrm/dto` are strict by default: extra fields are stripped via `.strict()` / `.passthrough()` per schema and unexpected types are rejected at the Zod parse boundary.

**XSS defence strategy (descoped from M032):** HTML-tag stripping on individual string fields is not implemented. XSS mitigation is provided by:
- Helmet's `Content-Security-Policy` header (configured in `main.ts`), which prevents inline script execution in the browser even if a payload reaches the DB.
- `X-Content-Type-Options: nosniff` and the absence of `X-XSS-Protection` (disabled in favour of CSP per modern security guidance).

Adding per-field HTML transforms via Zod `.transform()` would require changes across all DTOs in `@hrm/dto` and is deferred to a dedicated security-hardening task outside M032.

### SQL Injection Prevention

- Prisma ORM uses parameterized queries by default
- No raw SQL queries (`$queryRaw`) without parameterized inputs
- Test suite includes SQL injection payloads in search/filter params to verify they are safely handled

---

## Files to Create

```
test/
├── setup.ts                                    # Global setup (migrate test DB, seed)
├── teardown.ts                                 # Global teardown (disconnect, cleanup)
├── jest-setup.ts                               # Per-file setup (app bootstrap)
├── helpers/
│   ├── auth.helper.ts                          # Auth utility functions
│   ├── factory.helper.ts                       # Test data factories
│   ├── cleanup.helper.ts                       # DB truncation and seeding
│   ├── seeds.ts                                # Hardcoded UUIDs and fixture data (SEEDS.*)
│   └── shape.helper.ts                         # assertSuccessShape / assertErrorShape
├── auth.e2e-spec.ts                            # Authentication tests
├── rbac.e2e-spec.ts                            # RBAC permission + guard tests (two sub-suites)
├── employees.e2e-spec.ts                       # Employee CRUD tests
├── attendance.e2e-spec.ts                      # Attendance CRUD tests
├── requests.e2e-spec.ts                        # Leave request tests
├── assets.e2e-spec.ts                          # Asset CRUD tests
├── documents.e2e-spec.ts                       # Document CRUD tests
├── holidays.e2e-spec.ts                        # Holiday CRUD tests
├── medical-records.e2e-spec.ts                 # Medical insurance tests
├── notifications.e2e-spec.ts                   # Notification tests
├── analytics.e2e-spec.ts                       # Analytics tests
├── settings.e2e-spec.ts                        # Settings tests
└── security.e2e-spec.ts                        # Security-specific tests (CORS, headers, rate-limit)

apps/api/src/i18n/i18n-parity.spec.ts          # Key-parity unit test (en vs ar, all namespaces)
apps/web/src/i18n-parity.spec.ts                # Key-parity unit test (web messages/en.json vs ar.json)

.env.test                                       # Test environment variables
jest.e2e.config.ts                              # Jest E2E configuration
```

---

## Implementation Steps

1. Create `.env.test` with test database credentials and JWT secrets
2. Create `jest.e2e.config.ts` with E2E test configuration
3. Create `test/setup.ts` for global setup (run migrations on test DB)
4. Create `test/teardown.ts` for cleanup after all tests
5. Create `test/helpers/seeds.ts` with hardcoded UUIDs (`SEEDS.*`) and fixture data
6. Create `test/helpers/auth.helper.ts` with login and cookie utilities; add `loginAsAdminWithPermissions(app, perms[])`
7. Create `test/helpers/factory.helper.ts` with test data creation functions that accept and use `SEEDS.*` IDs
8. Create `test/helpers/cleanup.helper.ts` with truncation and seed functions
9. Create `test/helpers/shape.helper.ts` with `assertSuccessShape` / `assertErrorShape`
10. Write `auth.e2e-spec.ts` covering all 14 auth scenarios; include en+ar message assertions for login success and invalid-credentials paths
11. Write `rbac.e2e-spec.ts` — (a) one `it()` per `PERMISSIONS.*` constant; (b) `AdminGuard` / `EmployeeGuard` token-type guard tests
12. Write CRUD test files for each module (employees, attendance, requests, assets, documents, holidays, medical, notifications, analytics, settings); each file includes at least one Arabic message assertion and one validation 422 assertion using `assertErrorShape(res.body, true)`
13. Write `security.e2e-spec.ts` with CORS, rate limit, and injection tests; include Helmet header assertions
14. Write `apps/api/src/i18n/i18n-parity.spec.ts` for API key-parity; write `apps/web/src/i18n-parity.spec.ts` for web key-parity
15. Configure CORS in `main.ts` using `ALLOWED_ORIGINS` env var (comma-separated list)
16. Configure Throttler module with auth and general limits
17. Add Helmet middleware with explicit header configuration
18. Configure global ValidationPipe with whitelist and transform
19. Verify all tests pass with `npm run test:e2e` and `npm run test` (unit, including parity specs)

---

## Acceptance Criteria

- [ ] Test database is created and migrations run successfully
- [ ] Test suite bootstraps NestJS app correctly for E2E testing
- [ ] `SEEDS.*` hardcoded UUIDs are used in all factory helpers; no test reads an ID from a prior create response
- [ ] `assertSuccessShape` and `assertErrorShape` are called in every test alongside `.expect(<status>)`
- [ ] Auth helper can log in as admin and employee, extract cookies; `loginAsAdminWithPermissions(app, perms[])` works
- [ ] Factory helper can create all required test entities
- [ ] Cleanup helper truncates tables in correct FK order
- [ ] All 14 auth test cases pass
- [ ] RBAC: one `it()` per `PERMISSIONS.*` constant (allow + deny) — all pass
- [ ] RBAC: `AdminGuard` rejects employee token with 401; `EmployeeGuard` rejects admin token with 401
- [ ] All employee CRUD tests pass (13 cases)
- [ ] All attendance CRUD tests pass (8 cases)
- [ ] All leave request tests pass (8 cases)
- [ ] All asset tests pass (9 cases)
- [ ] All document tests pass (10 cases)
- [ ] All holiday tests pass (5 cases)
- [ ] All medical record tests pass (4 cases)
- [ ] All notification tests pass (6 cases)
- [ ] All analytics tests pass (3 cases)
- [ ] All settings tests pass (4 cases)
- [ ] **Error shape contract:** every 422 test asserts `errors` field is present and is `Record<string, string[]>`; every 401/403/404 test asserts `errors` is absent
- [ ] **i18n round-trip (minimum coverage):** auth, employee, leave, document, department, position, attendance, asset, holiday, notification, setting, analytics — each has at least one `Accept-Language: ar` test asserting the Arabic message string; paired English assertion also present
- [ ] **i18n validation 422 in Arabic:** at least one malformed-request test per module sends `Accept-Language: ar` and asserts `body.message` matches `ar/validation.json`
- [ ] **i18n key parity spec (`apps/api/src/i18n/i18n-parity.spec.ts`):** `pnpm test` includes this spec; fails with `"MISSING in ar: [key]"` when any key is in `en` but not in `ar`; fails with `"EXTRA in ar: [key]"` for the reverse
- [ ] **Web key parity spec (`apps/web/src/i18n-parity.spec.ts`):** same logic for `messages/en.json` vs `messages/ar.json`
- [ ] CORS blocks requests from origins not listed in `ALLOWED_ORIGINS`; `ALLOWED_ORIGINS` env var drives the allow-list with no hardcoded URLs
- [ ] Rate limiting returns 429 after exceeding threshold on auth endpoints
- [ ] Helmet sets all required security headers (verified in `security.e2e-spec.ts`): `X-Content-Type-Options: nosniff`, HSTS, Referrer-Policy, and no `X-Powered-By`
- [ ] `Content-Security-Policy` header is set with at least `frame-ancestors 'none'` and `default-src 'none'`
- [ ] ValidationPipe strips unknown properties and rejects non-whitelisted fields
- [ ] SQL injection payloads in search params do not cause errors or data leaks
- [ ] All tests complete within 5-minute CI timeout
- [ ] Test suite can run independently with `npm run test:e2e`

---

## Log

| Date | Event | Notes |
|---|---|---|
