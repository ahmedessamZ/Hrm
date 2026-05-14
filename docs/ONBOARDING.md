# Developer Onboarding Guide

## From Laravel/PHP → NestJS + Next.js

This guide is written for someone who knows Laravel well and is learning the Node.js stack for the first time. Every concept is explained by comparing it to its Laravel equivalent.

---

> **🌐 Before you write your first line of code, internalize this:** the HRM platform is bilingual — English AND Arabic, both required, both first-class. Arabic is RTL. This isn't an afterthought you bolt on later — Constitution Principle VI makes it NON-NEGOTIABLE.
>
> When you create a new endpoint:
> 1. Pick a translation key (e.g. `employee.created`).
> 2. Add it to `apps/api/src/i18n/en/<module>.json` AND `apps/api/src/i18n/ar/<module>.json`. Same key in both files.
> 3. Return `{ messageKey: 'employee.created', data: ... }` from your controller. Never hardcode English. The interceptor translates based on the user's `Accept-Language` header.
>
> When you create a new page:
> 1. Add the keys to `apps/web/messages/en.json` AND `apps/web/messages/ar.json`. Same key set.
> 2. Use `useTranslations()` everywhere — never hardcoded JSX strings.
> 3. Use logical CSS only (`ms-`, `me-`, `ps-`, `pe-`). Never `ml-`, `mr-`, `pl-`, `pr-` — they break RTL.
>
> If you forget Arabic, your PR will fail review and `/speckit-analyze` will flag it CRITICAL.

---

## Step 1 — Install the Tools

Before writing a single line of code, install these on your machine:

### Node.js (the runtime — like PHP but for JS)

```bash
# Install via nvm (recommended — lets you switch Node versions)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc

nvm install 20        # Install Node.js 20 (LTS)
nvm use 20            # Use it
node -v               # Should print v20.x.x
```

### pnpm (the package manager — like Composer)

```bash
npm install -g pnpm
pnpm -v               # Should print 9.x.x
```

### Docker (for PostgreSQL + Redis in dev)

```bash
# Ubuntu
sudo apt install docker.io docker-compose -y
sudo usermod -aG docker $USER   # Run docker without sudo (re-login after)
```

### TypeScript (globally — optional but helpful for the CLI)

```bash
pnpm add -g typescript ts-node
tsc -v
```

---

## Step 2 — Understand TypeScript (2–3 days)

TypeScript is JavaScript with types. Since the entire project is TypeScript strict mode, you need this first.

### The 20% that covers 80% of what you'll write:

```typescript
// Basic types
const name: string = "Bassem";
const age: number = 30;
const active: boolean = true;

// Arrays
const ids: string[] = ["uuid-1", "uuid-2"];

// Objects / interfaces (like PHP typed arrays)
interface Employee {
  id: string;
  name: string;
  email: string;
  departmentId: string | null; // nullable
}

// Optional fields (? means can be undefined)
interface CreateEmployeeDto {
  name: string;
  email: string;
  phone?: string; // optional
}

// Enums (like PHP enums)
enum EmployeeStatus {
  Active = "active",
  Inactive = "inactive",
  Terminated = "terminated",
}

// Functions with typed params + return
function formatName(first: string, last: string): string {
  return `${first} ${last}`;
}

// Async functions (like PHP async — all DB calls are async here)
async function findEmployee(id: string): Promise<Employee> {
  // await = like waiting for a promise to resolve
  const employee = await db.employee.findUnique({ where: { id } });
  return employee;
}

// Generics (like PHP generics)
function paginate<T>(items: T[], page: number, perPage: number): T[] {
  return items.slice((page - 1) * perPage, page * perPage);
}
```

### Key differences from PHP:

| PHP                                      | TypeScript                                    |
| ---------------------------------------- | --------------------------------------------- |
| `array`                                  | `string[]`, `number[]`, `Record<string, any>` |
| `?string` (nullable)                     | `string \| null`                              |
| `mixed`                                  | `any` (avoid it)                              |
| `void`                                   | `void`                                        |
| `static fn() =>`                         | `() =>` (arrow function)                      |
| `class Foo { public function bar() {} }` | `class Foo { bar() {} }`                      |

### Resource:

- **TypeScript in 5 minutes**: https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes.html
- **TypeScript Handbook** (read: Basic Types, Interfaces, Functions, Classes, Enums, Generics)

---

## Step 3 — Understand NestJS (the backend — like Laravel)

NestJS is a framework for building Node.js APIs. It is the closest thing to Laravel in the Node.js world. Decorators replace annotations/attributes.

### Laravel → NestJS Mental Map

| Laravel Concept               | NestJS Equivalent                       |
| ----------------------------- | --------------------------------------- |
| `routes/api.php`              | Controller decorators (`@Get`, `@Post`) |
| Controller                    | Controller (`@Controller`)              |
| Form Request                  | DTO class with validation decorators    |
| Service class                 | Service (`@Injectable`)                 |
| Eloquent model                | Prisma model                            |
| `AppServiceProvider`          | Module (`@Module`)                      |
| Middleware                    | Guard / Interceptor / Middleware        |
| `$request->user()`            | `@CurrentUser()` decorator              |
| `Gate::authorize()`           | `@UseGuards(RolesGuard)` + `@Roles()`   |
| `php artisan make:controller` | `nest g controller`                     |
| `.env`                        | `.env` + `ConfigModule`                 |
| `DB::transaction()`           | `prisma.$transaction()`                 |
| `dd()`                        | `console.log()`                         |

### What a NestJS module looks like:

```typescript
// employee.module.ts — like a Laravel ServiceProvider for one feature
@Module({
  imports: [PrismaModule],
  controllers: [EmployeeController],
  providers: [EmployeeService],
})
export class EmployeeModule {}
```

```typescript
// employee.controller.ts — like a Laravel Controller
@Controller("admin/employees") // base route: /api/v1/admin/employees
@UseGuards(AdminGuard, PermissionsGuard) // JwtAuthGuard is APP_GUARD, runs by default
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @Get() // GET /api/v1/admin/employees
  findAll(@Query() query: PaginationDto) {
    return this.employeeService.findAll(query);
  }

  @Get(":id") // GET /api/v1/admin/employees/:id
  findOne(@Param("id") id: string) {
    return this.employeeService.findOne(id);
  }

  @Post() // POST /api/v1/admin/employees
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeeService.create(dto);
  }

  @Patch(":id") // PATCH /api/v1/admin/employees/:id
  update(@Param("id") id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employeeService.update(id, dto);
  }

  @Delete(":id") // DELETE /api/v1/admin/employees/:id
  remove(@Param("id") id: string) {
    return this.employeeService.remove(id);
  }
}
```

```typescript
// employee.service.ts — like a Laravel Service class
@Injectable()
export class EmployeeService {
  constructor(private prisma: PrismaService) {} // like constructor injection in Laravel

  async findAll(query: PaginationDto) {
    const { page = 1, perPage = 15 } = query;

    const [data, total] = await Promise.all([
      // like DB::query() but async
      this.prisma.employee.findMany({
        skip: (page - 1) * perPage,
        take: perPage,
        where: { deletedAt: null },
        include: { department: true, position: true },
      }),
      this.prisma.employee.count({ where: { deletedAt: null } }),
    ]);

    return {
      data,
      meta: { page, perPage, total, lastPage: Math.ceil(total / perPage) },
    };
  }

  async findOne(id: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) throw new NotFoundException("Employee not found"); // like abort(404)
    return employee;
  }

  async create(dto: CreateEmployeeDto) {
    return this.prisma.employee.create({ data: dto });
  }
}
```

### Resource:

- **NestJS Docs — First Steps**: https://docs.nestjs.com/first-steps
- Read these sections in order: Overview → Controllers → Providers → Modules → Middleware → Guards → Interceptors → Pipes → Exception Filters

---

## Step 4 — Understand Prisma (the ORM — like Eloquent)

Prisma is the database ORM. You define your schema in one file (`schema.prisma`) and Prisma generates a fully-typed client.

### Laravel Eloquent → Prisma Mental Map

| Eloquent                                     | Prisma                                                        |
| -------------------------------------------- | ------------------------------------------------------------- |
| `Migration` file                             | `prisma/schema.prisma` (schema is the migration source)       |
| `php artisan migrate`                        | `pnpm db:migrate`                                             |
| `Employee::find($id)`                        | `prisma.employee.findUnique({ where: { id } })`               |
| `Employee::where('status', 'active')->get()` | `prisma.employee.findMany({ where: { status: 'active' } })`   |
| `Employee::create([...])`                    | `prisma.employee.create({ data: { ... } })`                   |
| `$employee->update([...])`                   | `prisma.employee.update({ where: { id }, data: { ... } })`    |
| `$employee->delete()`                        | `prisma.employee.delete({ where: { id } })`                   |
| `Employee::with('department')->get()`        | `prisma.employee.findMany({ include: { department: true } })` |
| `DB::transaction(fn)`                        | `prisma.$transaction(async (tx) => { ... })`                  |
| `Employee::count()`                          | `prisma.employee.count()`                                     |

### What a Prisma schema looks like:

```prisma
// prisma/schema.prisma

model Employee {
  id         String    @id @db.Uuid
  employeeId String    @unique @map("employee_id")
  name       String
  email      String    @unique
  status     String    @default("active")
  deletedAt  DateTime? @map("deleted_at")   // soft delete
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")

  department Department? @relation(fields: [departmentId], references: [id])
  departmentId String?   @map("department_id") @db.Uuid

  @@map("employees")   // table name in the database
}
```

> **Note**: `id String @id @db.Uuid` has no `@default(...)`. IDs are injected at insert time by `IdGeneratorService` (UUID by default; ULID under `ID_STRATEGY=ulid`). See `docs/database.md` § Primary keys.

### Key Prisma commands:

```bash
pnpm db:migrate       # Create + apply migration from schema changes (like php artisan migrate)
pnpm db:seed          # Run seed files (like php artisan db:seed)
pnpm db:studio        # Open Prisma Studio — visual DB browser (like phpMyAdmin)
```

### Resource:

- **Prisma Quickstart**: https://www.prisma.io/docs/getting-started/quickstart
- Read: Schema, Migrations, CRUD, Relations, Transactions

---

## Step 5 — Understand Next.js App Router (the frontend — like Blade but React)

Next.js is a React framework. Think of it as the frontend half of the project — it replaces Blade views but with full interactivity.

### Laravel Blade → Next.js Mental Map

| Laravel/Blade                               | Next.js                                             |
| ------------------------------------------- | --------------------------------------------------- |
| `resources/views/employees/index.blade.php` | `app/[locale]/(dashboard)/employees/page.tsx`       |
| `@extends('layout')`                        | `layout.tsx` wraps child pages automatically        |
| Route `GET /employees` → Controller → View  | File `app/employees/page.tsx` IS the route          |
| `{{ $employee->name }}`                     | `{employee.name}`                                   |
| `@if`, `@foreach`                           | `{condition && <div/>}`, `{items.map(i => <div/>)}` |
| `@csrf` + form                              | React Hook Form with Zod validation                 |
| `$errors`                                   | `form.formState.errors`                             |
| `redirect()->back()->with('success', ...)`  | Toast notification via `sonner`                     |
| `axios.get()` in Blade                      | `fetch()` or TanStack Query                         |

### App Router file conventions:

```
app/
├── [locale]/
│   ├── layout.tsx          ← Root layout (wraps everything)
│   ├── (dashboard)/
│   │   ├── layout.tsx      ← Dashboard shell (sidebar + nav)
│   │   ├── employees/
│   │   │   ├── page.tsx    ← GET /employees  (list page)
│   │   │   ├── [id]/
│   │   │   │   └── page.tsx ← GET /employees/123 (detail page)
│   │   │   └── create/
│   │   │       └── page.tsx ← GET /employees/create
```

### Server vs Client Components (the most important Next.js concept):

```typescript
// Server Component (default) — runs on server, like a Laravel controller
// Can fetch data directly. Cannot use useState, onClick, useEffect.
// app/(dashboard)/employees/page.tsx
export default async function EmployeesPage() {
  const employees = await fetch('/api/v1/admin/employees').then(r => r.json());
  return <EmployeeList employees={employees} />;
}

// Client Component — runs in browser. Use for forms, buttons, modals.
// Must add 'use client' at the top.
'use client';
import { useState } from 'react';

export function DeleteButton({ id }: { id: string }) {
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    setLoading(true);
    await fetch(`/api/v1/admin/employees/${id}`, { method: 'DELETE' });
    setLoading(false);
  }

  return <button onClick={handleDelete}>{loading ? 'Deleting...' : 'Delete'}</button>;
}
```

**Rule of thumb:**

- Pages that just display data → Server Component
- Anything with buttons, forms, modals, real-time updates → `'use client'`

### Resource:

- **Next.js Learn (official course)**: https://nextjs.org/learn — do the whole thing (2–3 hours)
- Focus on: App Router, Server Components, Client Components, Data Fetching, Forms

---

## Step 6 — Understand pnpm Workspaces + Turborepo (the monorepo)

This project uses a monorepo — one git repo with multiple apps and packages.

```
hrm/
├── apps/
│   ├── api/      ← NestJS backend
│   └── web/      ← Next.js frontend
└── packages/
    ├── types/    ← Shared TypeScript types (@hrm/types)
    ├── dto/      ← Shared Zod schemas (@hrm/dto)
    └── config/   ← Shared ESLint/TSConfig (@hrm/config)
```

### Common commands:

```bash
# Run from the ROOT of the repo

pnpm dev                    # Start all apps in dev mode (Turborepo handles parallelism)
pnpm --filter api dev       # Start only the NestJS API
pnpm --filter web dev       # Start only the Next.js frontend
pnpm --filter api test      # Run tests only in the API
pnpm build                  # Build everything

# In apps/api specifically:
pnpm db:migrate             # Run Prisma migrations
pnpm db:seed                # Seed the database
pnpm db:studio              # Open Prisma Studio
```

### How shared packages work:

```typescript
// In apps/api/src/employee/employee.service.ts
import { EmployeeStatus } from "@hrm/types"; // from packages/types

// In apps/web/app/employees/page.tsx
import { Employee } from "@hrm/types"; // same type, same package
```

---

## Step 7 — Your Learning Order (Before Starting M01)

Follow this exact sequence. Each step should take 1–2 days:

| Day | Topic                  | Resource                                    |
| --- | ---------------------- | ------------------------------------------- |
| 1–2 | TypeScript basics      | TypeScript Handbook (Basic Types → Classes) |
| 3–4 | NestJS fundamentals    | NestJS Docs (Controllers → Guards)          |
| 5   | Prisma basics          | Prisma Quickstart + CRUD docs               |
| 6–7 | Next.js App Router     | Next.js Learn official course               |
| 8   | pnpm + Turborepo       | Skim the docs, run example commands         |
| 9   | Read ALL specs 001–003 | `specs/001`, `specs/002`, `specs/003`       |
| 10  | Start M01              | Run `/speckit-implement`                    |

---

## Quick Reference — Things That Will Confuse You at First

### 1. `async/await` everywhere

Every database call in Node.js is asynchronous. You must `await` it:

```typescript
// WRONG — this returns a Promise object, not the data
const employee = this.prisma.employee.findUnique({ where: { id } });

// CORRECT
const employee = await this.prisma.employee.findUnique({ where: { id } });
```

### 2. No `echo` or `var_dump` — use `console.log`

```typescript
console.log("Debug:", employee);
console.error("Error:", error);
```

### 3. Decorators (`@`) are how NestJS wires everything

```typescript
@Controller('employees')   // This class handles /employees routes
@Get(':id')                // This method handles GET /employees/:id
@UseGuards(JwtAuthGuard)   // Apply this guard to this method
@Body()                    // Extract request body
@Param('id')               // Extract URL parameter
```

### 4. `undefined` vs `null`

TypeScript has both. Prisma returns `null` for missing relations. Optional fields are `undefined`.

```typescript
const x: string | null = null; // exists, has no value
const y: string | undefined = undefined; // doesn't exist at all
```

### 5. Destructuring (very common in JS/TS)

```typescript
// Instead of:
const page = query.page;
const perPage = query.perPage;

// You write:
const { page, perPage } = query;

// With defaults:
const { page = 1, perPage = 15 } = query;
```

### 6. Arrow functions

```typescript
// These are equivalent:
function add(a: number, b: number): number {
  return a + b;
}
const add = (a: number, b: number): number => a + b;

// Common in array operations:
const names = employees.map((e) => e.name);
const active = employees.filter((e) => e.status === "active");
```

---

## Environment Setup Checklist

Before running the project:

- [ ] Node.js 20 installed (`node -v`)
- [ ] pnpm installed (`pnpm -v`)
- [ ] Docker running (`docker ps`)
- [ ] `.env` file created from `.env.example`
- [ ] `pnpm install` run from repo root
- [ ] `docker-compose up -d` to start PostgreSQL + Redis
- [ ] `pnpm db:migrate` to run migrations
- [ ] `pnpm db:seed` to seed default roles/permissions
- [ ] `pnpm dev` to start all apps

---

## Useful VS Code Extensions

Install these before starting:

| Extension                                                        | Why                                     |
| ---------------------------------------------------------------- | --------------------------------------- |
| **Prisma** (Prisma.prisma)                                       | Schema syntax highlighting + formatting |
| **ESLint** (dbaeumer.vscode-eslint)                              | Linting errors inline                   |
| **Prettier** (esbenp.prettier-vscode)                            | Auto-format on save                     |
| **TypeScript Error Translator** (mattpocock.ts-error-translator) | Makes TS errors readable                |
| **REST Client** (humao.rest-client)                              | Test API endpoints without Postman      |
| **Thunder Client** (rangav.vscode-thunder-client)                | Postman inside VS Code                  |
