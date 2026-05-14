# HRM Platform — Architecture

> **🌐 BILINGUAL PLATFORM — `en` AND `ar` ARE BOTH FIRST-CLASS.**
>
> This platform ships in English and Arabic from day one. Arabic is **not** a translation afterthought — a meaningful share of deployments serve Arabic-primary users. Every layer of the architecture below participates in i18n:
>
> - The **API** translates response messages server-side via `nestjs-i18n` based on `Accept-Language`. Controllers and services emit `messageKey`, never literal English. (See "Internationalization (en + ar)" below.)
> - The **frontend** uses `next-intl`, ships matching `messages/en.json` and `messages/ar.json`, sets `<html dir>` from the locale, and forwards `Accept-Language` on every API request.
> - The **CI** enforces key parity — a missing Arabic key fails the build.
> - The **constitution** (Principle VI, NON-NEGOTIABLE) governs all of the above. Hardcoded English text in user-facing code is a CRITICAL `/speckit-analyze` finding.
>
> If you're adding a new module, the bilingual requirement is binding from the very first commit. Skim "Internationalization (en + ar)" below before starting.

## System Overview

```
┌─────────────────────────────────────────────────────────┐
│                      Client Layer                        │
│  ┌─────────────────────┐  ┌──────────────────────────┐  │
│  │   HR Dashboard       │  │   Employee Portal         │  │
│  │   (Next.js 15)       │  │   (Next.js 15)            │  │
│  │   Desktop-first      │  │   Mobile-first            │  │
│  │   Route: /dashboard  │  │   Route: /portal           │  │
│  └─────────┬───────────┘  └─────────────┬────────────┘  │
│            │    httpOnly cookies          │               │
│            └──────────┬──────────────────┘               │
└───────────────────────┼──────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│                    API Layer (NestJS)                     │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────────┐ │
│  │ Auth     │  │ Guards   │  │ Feature Modules         │ │
│  │ JWT +    │  │ Admin    │  │ Employee, Department,   │ │
│  │ Refresh  │  │ Employee │  │ Attendance, Leave,      │ │
│  │          │  │ Roles    │  │ Holiday, Recruitment,   │ │
│  │          │  │          │  │ Asset, Document, etc.   │ │
│  └──────────┘  └──────────┘  └────────────────────────┘ │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────────┐ │
│  │ Response │  │ Exception│  │ Storage (Local/S3)     │ │
│  │ Intercep.│  │ Filter   │  │                        │ │
│  └──────────┘  └──────────┘  └────────────────────────┘ │
│                        │                                 │
│                   Prisma ORM                             │
└────────────────────────┼─────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                   PostgreSQL Database                     │
│  Single database per deployment (no multi-tenancy)       │
└─────────────────────────────────────────────────────────┘
```

---

## Deployment Model

Each client gets an **isolated deployment**:
- Own PostgreSQL database
- Own container/server
- Own environment variables (company name, logo, colors, JWT secret, S3 credentials)
- No shared infrastructure between clients

A future separate project will manage client provisioning, subscriptions, and access control.

---

## Backend Architecture (NestJS)

### Request Flow

```
HTTP Request
  → ZodValidationPipe (per-route, from @hrm/dto)
  → JWT Auth Guard (extracts user from cookie or Bearer header)
  → Role Guard (checks @Roles() decorator)
  → Controller (thin — delegates to service)
  → Service (business logic, Prisma queries, transactions)
  → Prisma Client (SQL generation + execution)
  → Response Interceptor (wraps in { status, message, data })
  → HTTP Response
```

### Exception Flow

```
Service throws → Exception Filter catches → Maps to HTTP status → Error response
```

### Module Architecture

Every feature module lives at the **top level** of `apps/api/src/<feature>/`. There is no `src/modules/` wrapper — historically some newer modules sat under `modules/`, but the 2026-04-28 consistency refactor flattened everything. Submodule folders (`controllers/`, `services/`, `interfaces/`, `serializers/`, `entities/`) are created on demand: plural `controllers/` / `services/` only when the count exceeds 2; `interfaces/` and `serializers/` only when the module actually needs them.

```
apps/api/src/
├── main.ts                    # Bootstrap, global prefix `/api/v1`, interceptors/filters
├── app.module.ts              # Root module, imports all feature modules
├── config/                    # Env validation (Zod) + ConfigModule wrapper
├── common/                    # Cross-cutting (see breakdown below)
├── prisma/                    # PrismaService (injectable, global)
├── storage/                   # File upload abstraction (local/S3)
├── mail/                      # SMTP transporter (M02 password reset, M09 recruitment)
├── health/                    # /api/v1/health probe
├── auth/                      # M02: admin/employee login, refresh, logout
├── rbac/                      # M03: roles, permissions, seeding (Global module)
├── employee/                  # M04: employee CRUD + import
├── profile/                   # M04: employee self-service profile + avatar
├── department/                # M05: departments
├── position/                  # M05: positions
├── attendance/                # M06: check-in/out + monthly stats
├── work-plan/                 # M06: shift schedules + assignments
├── leave/                     # M07: requests, vacation types, attendance types, balances
├── holiday/                   # M08: company holidays (admin + employee views)
├── recruitment/               # M09: jobs, applications, pipeline, public careers
├── asset/                     # M10: asset lifecycle
├── document/                  # M11: folders + documents
├── medical-record/            # M12: medical insurance records
├── notification/              # M13: in-app + FCM push + device tokens
├── setting/                   # M14: company settings, branding, encrypted Jira creds
├── analytics/                 # M15: admin overview + employee dashboard
├── qr-code/                   # M16: QR code check-in
└── jira/                      # M17: Jira tasks (admin test-connection, employee tasks)
```

**`src/common/` breakdown:**

```
common/
├── guards/         # jwt-auth (APP_GUARD), admin, employee, roles, permissions
├── interceptors/   # response (envelope), logging
├── filters/        # http-exception (global error shape)
├── decorators/     # @CurrentUser, @Roles, @Permissions, @Public
├── pipes/          # zod-validation (per-route)
├── id/             # IdGeneratorService + IdModule (Global) + generate-id helper
├── time/           # TimeService (dayjs + TZ)
└── utils/          # encryption (AES-256-GCM)
```

### Service Pattern

```typescript
@Injectable()
export class EmployeeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,   // injected for any service that creates rows
  ) {}

  async findAll(query: PaginationDto) {
    const [data, total] = await Promise.all([
      this.prisma.employee.findMany({
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        where: { deleted_at: null },
        include: { department: true, position: true },
      }),
      this.prisma.employee.count({ where: { deleted_at: null } }),
    ]);
    return { data, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }

  async create(dto: CreateEmployeeDto) {
    return this.prisma.employee.create({
      data: { id: this.idGen.generate(), ...payload },   // explicit id, every time
    });
  }
}
```

### Identity (primary keys)

Each deployment chooses its PK strategy via the `ID_STRATEGY` env var:

- `uuid` (default) — `crypto.randomUUID()` v4. Globally unique, opaque.
- `ulid` — 26-char Crockford base32. Globally unique **and** time-sortable, which makes index range scans cheaper.

The Prisma schema declares all PKs as `String @id @db.Uuid` — there is **no `@default(uuid())`**. Generation happens in app code via `IdGeneratorService` (in `src/common/id/`, registered as a `@Global()` module). Every `prisma.X.create()` / `createMany()` / `upsert()` body must pass `id: this.idGen.generate()` explicitly. The seed script (`prisma/seed.ts`) bypasses Nest DI and calls `generateId(strategy)` from `src/common/id/generate-id.ts` directly.

Existing rows are unaffected if a deployment switches `ID_STRATEGY` mid-life — only newly inserted rows use the new format. Both formats fit the existing `@db.Uuid` column.

### Internationalization (en + ar)

The API is bilingual end-to-end. `nestjs-i18n` is registered globally; translation files live at `apps/api/src/i18n/{en,ar}/<namespace>.json` (one namespace per feature module + `common` + `validation`).

Locale resolution order (first match wins):

1. `?lang=ar` query parameter
2. `x-lang: ar` header
3. `Accept-Language: ar` header
4. Fallback: `en`

Controllers and services emit translation **keys**, never literal text:

```typescript
return { messageKey: 'employee.created', data: serializeEmployee(employee) };
throw new ConflictException({ messageKey: 'employee.email_exists' });
```

The global `ResponseInterceptor` and `HttpExceptionFilter` look up the active `I18nContext` for the request and resolve the key to the user's locale before the response leaves the server. `messageArgs` (a `Record<string, unknown>`) supports interpolation: e.g. `{ messageKey: 'leave.insufficient_balance', messageArgs: { requested: 5, available: 3 } }` resolves to "Insufficient balance: requested 5, available 3" or its Arabic equivalent.

`ZodValidationPipe` translates each issue automatically: it maps Zod's issue codes (`invalid_string.email`, `too_small`, `invalid_enum_value`, etc.) to keys in `validation.json`. Schemas can opt into an explicit key by writing `{ message: 'i18n:validation.passwords_dont_match' }`.

Translation files are bundled into `dist/` via `nest-cli.json` `assets` config. To add a new module, create matching `en/<module>.json` and `ar/<module>.json` files with the same key set; the loader watches them in dev.

The frontend (Next.js + `next-intl`) sends the user's selected locale on every API call via `Accept-Language`, so admin/employee toasts and banners are localized end-to-end. Static UI strings live in the frontend's own `messages/{en,ar}.json`; dynamic API messages flow through this server-side i18n layer.

---

## Authentication Architecture

### Token Strategy

```
Login → Issue access token (15 min) + refresh token (7 days)
        ↓
        Set as httpOnly cookies (web)
        Also return in response body (mobile)
        ↓
Request → Read token from cookie OR Authorization header
          ↓
          Verify JWT → Extract user type + user ID
          ↓
          Load user from admins or employees table
```

### Dual Context

| Context | Login Endpoint | Cookie | DB Table | Guard |
|---------|---------------|--------|----------|-------|
| Admin | `/api/v1/auth/admin/login` | `hrm_access_token` | `admins` | `AdminGuard` |
| Employee | `/api/v1/auth/employee/login` | `hrm_access_token` | `employees` | `EmployeeGuard` |

Both contexts use the same cookie names but the JWT payload contains `{ sub: userId, type: 'admin' | 'employee' }` to differentiate.

### Refresh Flow

```
1. Client sends request → Access token expired (401)
2. Client calls POST /api/v1/auth/refresh (refresh token in cookie)
3. Server validates refresh token against DB
4. Server issues new access token + new refresh token (rotation)
5. Server revokes old refresh token in DB
6. Response sets new cookies
```

---

## Frontend Architecture (Next.js)

### App Router Structure

```
app/[locale]/
├── (auth)/                    # HR admin auth (unauthenticated)
│   └── login/page.tsx
├── (dashboard)/               # HR admin pages (authenticated)
│   ├── layout.tsx             # Sidebar + top nav shell
│   ├── page.tsx               # Dashboard home
│   ├── employees/
│   ├── departments/
│   ├── attendance/
│   ├── leave-requests/
│   ├── holidays/
│   ├── recruitment/
│   ├── assets/
│   ├── documents/
│   ├── medical-insurance/
│   ├── notifications/
│   ├── settings/
│   └── analytics/
└── portal/
    ├── (auth)/                # Employee auth (unauthenticated)
    │   └── login/page.tsx
    └── (portal)/              # Employee pages (authenticated)
        ├── layout.tsx         # Bottom nav shell (mobile-first)
        ├── page.tsx           # Portal home
        ├── requests/
        ├── profile/
        ├── documents/
        └── assets/
```

### Data Fetching Pattern

```typescript
// Server Component — initial data fetch
async function EmployeesPage() {
  const employees = await apiClient.get('/api/v1/admin/employees');
  return <EmployeeList initialData={employees} />;
}

// Client Component — TanStack Query for interactivity
function EmployeeList({ initialData }) {
  const { data } = useQuery({
    queryKey: ['employees', filters],
    queryFn: () => fetchEmployees(filters),
    initialData,
  });
  // ...
}
```

### API Client

```typescript
// Base client forwards httpOnly cookies automatically
const apiClient = {
  baseURL: process.env.NEXT_PUBLIC_API_URL, // e.g., http://localhost:3001
  credentials: 'include', // sends cookies cross-origin
};
```

---

## Shared Packages

### `packages/types`

TypeScript interfaces mirroring API response shapes:

```typescript
// packages/types/src/employee.ts
export interface Employee {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  department: Department | null;
  position: Position | null;
  status: EmployeeStatus;
  // ...
}

export type EmployeeStatus = 'active' | 'inactive' | 'terminated' | 'on_leave';
```

### `packages/dto`

Shared Zod schemas for validation (used by both API and web):

```typescript
// packages/dto/src/employee.ts
export const createEmployeeSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email(),
  department_id: z.string().uuid().optional(),
  // ...
});
```

### `packages/config`

Shared tooling configuration:
- ESLint config (base + NestJS rules + Next.js rules)
- TypeScript config (base + node + browser variants)
- Prettier config

---

## File Storage Architecture

```
┌─────────────────────────┐
│     StorageModule        │
│  ┌───────────────────┐  │
│  │  StorageService    │  │
│  │  (IStorageDriver)  │  │
│  └─────────┬─────────┘  │
│            │             │
│  ┌─────────┴─────────┐  │
│  │                    │  │
│  ▼                    ▼  │
│ LocalDriver      S3Driver │
│ (uploads/)    (any S3-   │
│              compatible)  │
└─────────────────────────┘
```

Config-driven: `STORAGE_DRIVER=local|s3` in `.env`

The `files` database table stores metadata for all uploads:
- `id`, `original_name`, `path`, `mime_type`, `size`, `disk`
- `entity_type`, `entity_id` — explicit foreign key references (not polymorphic)
- `collection` — categorizes files (e.g., `avatar`, `document`, `logo`)

---

## RBAC Architecture

### Custom Implementation (no Spatie)

```
roles              → id, name, display_name, description, is_default
permissions        → id, key, display_name, group
role_permissions   → role_id, permission_id
admin_roles        → admin_id, role_id
employee_roles     → employee_id, role_id
```

### Default Roles (seeded on deployment)

| Role | Target | Description |
|------|--------|-------------|
| HR Manager | Admin | Full access to all HR features |
| HR Staff | Admin | Limited HR operations |
| Recruiter | Admin | Recruitment module only |
| Department Manager | Employee | Approve team requests |
| Team Lead | Employee | View team attendance |
| Employee | Employee | Self-service only |

### Guard Flow

```
Request → JwtAuthGuard (verify token, load user)
        → RolesGuard (check @Roles() decorator against user's roles)
        → Controller method
```

Permission checks happen in services when granular control is needed beyond role-level.
