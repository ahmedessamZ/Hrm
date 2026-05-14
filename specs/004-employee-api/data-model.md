# Data Model: M04 — Employee API

---

## Overview

Four tables created or modified by this module:

1. **`employees`** — M02 stub extended from 6 → 29 columns (employee profile).
2. **`files`** — new shared infrastructure (blob metadata), owned by M04.
3. **`departments`** — **stub** (5 cols); M05 extends with description + hierarchy.
4. **`positions`** — **stub** (5 cols); M05 extends with description.

Plus six new enums and one self-relation.

```
files ◄──── employees ──── departments ──── positions
                │                              │
                └── reports_to (self-ref) ─────┘
```

> **Ownership note**: The Employee model's `department_id` and `position_id` FKs make `departments` and `positions` a hard prerequisite of M04. Because M05 is on a parallel track (see `docs/STATUS.md` § 3-Engineer Parallel Tracks), M04 creates minimal stubs now and M05 extends them with `description` + `parent_id` + hierarchy queries. This mirrors how M02 stubbed `Admin` / `Employee`. See `plan.md` § Complexity Tracking and `research.md` § 1.

---

## Enums (new)

```prisma
enum Gender {
  male
  female
}

enum MaritalStatus {
  single
  married
  divorced
  widowed
}

enum ContractType {
  permanent
  fulltime
  parttime
  freelance
  credit_hours
  internship
}

enum EmployeeLevel {
  internship
  entry
  junior
  mid
  senior
  lead
  manager
}

enum EmployeeStatus {
  active
  inactive
  suspended
  terminated
}

enum SocialInsuranceStatus {
  enrolled
  not_enrolled
  pending
}
```

---

## Models

### `Employee` → `employees` — extends M02 stub

**M02 stub (currently in schema.prisma)**:
```prisma
model Employee {
  id         String   @id @db.Uuid
  employeeId String   @unique @map("employee_id")
  email      String   @unique
  password   String
  name       String
  status     String   @default("active")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  employeeRoles EmployeeRole[]

  @@map("employees")
}
```

**M04 full model**:

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID, id injected by IdGeneratorService |
| `employeeId` | `String` | `employee_id` | Unique, `VARCHAR(20)` — `EMP-NNNN` (fixed prefix, global sequence) |
| `name` | `String` | `name` | `VARCHAR(255)`, NOT NULL |
| `email` | `String` | `email` | Unique, `VARCHAR(255)`, NOT NULL |
| `password` | `String` | `password` | `VARCHAR(255)`, bcrypt hash |
| `personalEmail` | `String?` | `personal_email` | `VARCHAR(255)`, nullable |
| `phone` | `String` | `phone` | `VARCHAR(50)`, NOT NULL |
| `businessPhone` | `String?` | `business_phone` | `VARCHAR(50)`, nullable |
| `dateOfBirth` | `DateTime?` | `date_of_birth` | `DATE`, nullable |
| `gender` | `Gender` | `gender` | enum, NOT NULL |
| `maritalStatus` | `MaritalStatus?` | `marital_status` | enum, nullable |
| `nationalId` | `String?` | `national_id` | `VARCHAR(20)`, nullable |
| `address` | `String?` | `address` | `TEXT`, nullable |
| `emergencyContactName` | `String?` | `emergency_contact_name` | `VARCHAR(255)`, nullable |
| `emergencyContactRelation` | `String?` | `emergency_contact_relation` | `VARCHAR(100)`, nullable |
| `emergencyContactPhone` | `String?` | `emergency_contact_phone` | `VARCHAR(50)`, nullable |
| `departmentId` | `String` | `department_id` | UUID, FK → `departments.id`, NOT NULL, `onDelete: Restrict` |
| `positionId` | `String` | `position_id` | UUID, FK → `positions.id`, NOT NULL, `onDelete: Restrict` |
| `reportingTo` | `String?` | `reporting_to` | UUID, FK → `employees.id`, nullable, `onDelete: SetNull` |
| `level` | `EmployeeLevel` | `level` | enum, NOT NULL, `@default(entry)` |
| `contractType` | `ContractType` | `contract_type` | enum, NOT NULL |
| `companyDateOfJoining` | `DateTime` | `company_date_of_joining` | `DATE`, NOT NULL |
| `status` | `EmployeeStatus` | `status` | enum, NOT NULL, `@default(active)` |
| `socialInsuranceStatus` | `SocialInsuranceStatus?` | `social_insurance_status` | enum, nullable |
| `socialInsuranceNumber` | `String?` | `social_insurance_number` | `VARCHAR(50)`, nullable |
| `avatarId` | `String?` | `avatar_id` | UUID, FK → `files.id`, nullable, `onDelete: SetNull` |
| `passwordSetAt` | `DateTime?` | `password_set_at` | timestamp, nullable |
| `deletedAt` | `DateTime?` | `deleted_at` | timestamp, nullable (soft delete) |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Relations**:
- `department Department @relation(fields: [departmentId], references: [id])`
- `position Position @relation(fields: [positionId], references: [id])`
- `manager Employee? @relation("EmployeeManager", fields: [reportingTo], references: [id])`
- `directReports Employee[] @relation("EmployeeManager")`
- `avatar File? @relation(fields: [avatarId], references: [id])`
- `employeeRoles EmployeeRole[]` (preserved from M03)

**Indexes** (beyond unique):
- `@@index([departmentId])` — filter by department
- `@@index([positionId])` — filter by position
- `@@index([status])` — filter by status
- `@@index([deletedAt])` — partial-scan-friendly for soft-delete filter
- `@@index([companyDateOfJoining])` — sort support

---

### `File` → `files` — new

Shared storage-abstraction metadata table. Rows are immutable; file replacement is delete + create.

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `originalName` | `String` | `original_name` | `VARCHAR(255)`, NOT NULL |
| `mimeType` | `String` | `mime_type` | `VARCHAR(100)`, NOT NULL |
| `size` | `Int` | `size` | bytes, NOT NULL |
| `disk` | `String` | `disk` | `VARCHAR(50)`, NOT NULL (`'local'` or S3 bucket name) |
| `path` | `String` | `path` | `VARCHAR(500)`, NOT NULL (driver-relative path) |
| `collection` | `String` | `collection` | `VARCHAR(50)`, NOT NULL (`'avatars'` / `'documents'` / `'logos'` / `'assets'` / `'imports'`) |
| `metadata` | `Json?` | `metadata` | `JSONB`, nullable — reserved for future use (e.g., image dimensions, processing info) |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Indexes**:
- `@@index([collection])` — query by collection for audits
- `@@index([disk, path])` — lookup by storage location

**Relations**:
- No `@relation` back to `Employee` in the `File` model — the FK is one-directional (`Employee.avatarId → File.id`). This avoids polluting `File` with every future domain relation (M10 assets, M11 documents, etc.).

---

### `Department` → `departments` — **stub** (M04); extended by M05

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `name` | `String` | `name` | Unique, `VARCHAR(255)`, NOT NULL |
| `isActive` | `Boolean` | `is_active` | `@default(true)` |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Relations**:
- `employees Employee[]`
- `positions Position[]`

**Columns M05 will add** (documented for reference; not created by M04):
- `description String? @db.Text`
- `parentId String? @map("parent_id") @db.Uuid`
- `parent Department? @relation("DepartmentHierarchy", fields: [parentId], references: [id])`
- `children Department[] @relation("DepartmentHierarchy")`

---

### `Position` → `positions` — **stub** (M04); extended by M05

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `name` | `String` | `name` | `VARCHAR(255)`, NOT NULL |
| `departmentId` | `String` | `department_id` | UUID, FK → `departments.id`, NOT NULL, `onDelete: Restrict` |
| `isActive` | `Boolean` | `is_active` | `@default(true)` |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Constraints**:
- `@@unique([name, departmentId])` — position name unique within a department

**Relations**:
- `department Department @relation(fields: [departmentId], references: [id])`
- `employees Employee[]`

**Columns M05 will add** (documented for reference; not created by M04):
- `description String? @db.Text`

---

## Changes to Existing Models

### `Admin` (M02 stub)

No changes. Admins do not have avatars or department assignments in M04 scope. (If needed in the future, avatar addition would be an ALTER TABLE by a settings/profile module.)

### `Employee` (M02 stub)

Fully replaced by the M04 model above. Migration uses `ALTER TABLE` with `ADD COLUMN` statements (generated by `prisma migrate dev`); existing rows (if any — unlikely since M02 only creates admin/employee stubs for login) get default values where defaults are declared. If any existing rows lack required new fields (`phone`, `department_id`, `position_id`, `gender`, `contract_type`, `company_date_of_joining`), the migration will fail — the team should run `prisma migrate reset` in dev before applying M04.

---

## Entity-Relationship Diagram

```
┌─────────────────┐     ┌────────────────┐     ┌─────────────────┐
│   departments   │─────│    positions   │     │     files       │
│  (stub, M04)    │1..* │  (stub, M04)   │     │     (M04)       │
│                 │     │                │     │                 │
│ id              │     │ id             │     │ id              │
│ name (unique)   │     │ name           │     │ original_name   │
│ is_active       │     │ department_id  │     │ mime_type       │
│ [M05 adds:      │     │ is_active      │     │ size            │
│   description,  │     │ [M05 adds:     │     │ disk            │
│   parent_id]    │     │   description] │     │ path            │
└────────┬────────┘     └────────┬───────┘     │ collection      │
         │                       │             │ metadata (json) │
         │1..*          1..*     │             └────────▲────────┘
         │                       │                      │
         │                       │                 avatar_id (nullable)
         │                       │                      │
         └──────── employees ────┘                      │
                  ┌───────────────────────────────────┐│
                  │ id                                ││
                  │ employee_id (unique)              ││
                  │ email (unique)                    ││
                  │ password (bcrypt)                 ││
                  │ name, phone, personal_email       ││
                  │ department_id ─────────────────┐  ││
                  │ position_id ───────────────┐   │  ││
                  │ reporting_to (self-FK) ─┐  │   │  ││
                  │ level, contract_type    │  │   │  ││
                  │ status, deleted_at      │  │   │  ││
                  │ avatar_id ──────────────┼──┼───┼──┘│
                  │ password_set_at         │  │   │   │
                  │ …22 more columns…       │  │   │   │
                  └─────────────────────────┼──┼───┼───┘
                                            │  │   │
                              ┌─────────────┘  │   │
                              │   (self-ref)   │   │
                              └────────────────┘   │
                                                   │
                      back-relation from M03:      │
                      employee_roles               │
                      (existing M03 table, unchanged)
```

---

## Migration Plan

**Migration name**: `m04_employee_and_storage`

**Order of operations** (single Prisma migration):

1. `CREATE TABLE departments` (stub columns)
2. `CREATE TABLE positions` (stub columns) — FK to departments
3. `CREATE TABLE files` — standalone
4. `ALTER TABLE employees`:
   - `ADD COLUMN` all new fields
   - `ALTER COLUMN password` → remains NOT NULL
   - `ALTER COLUMN status` → change type from `TEXT` to `employee_status` enum (cast existing rows)
   - `ADD CONSTRAINT` FKs for `department_id`, `position_id`, `reporting_to`, `avatar_id`
   - `ADD INDEX` for filter/sort columns
5. `CREATE TYPE` for all 6 new enums
6. `CREATE INDEX` on `files(collection)` and `files(disk, path)`

Prisma generates the above automatically from the updated `schema.prisma`. The engineer runs:
```bash
cd apps/api
pnpm prisma migrate dev --name m04_employee_and_storage
```

**Rollback**: Standard `prisma migrate resolve --rolled-back`; dropping the new tables and columns is non-lossy in dev (M02 seeded only login users; no employee data present yet).

**Post-migration regeneration**: `pnpm prisma generate` is triggered automatically by `migrate dev` — downstream TypeScript gets new types.

---

## State Transitions

### `Employee.status` transitions

```
       ┌─────────────────────────────────────┐
       │                                     ▼
   active ─── suspend ──► suspended ── reinstate ──► active
       │                                     ▲
       │                                     │
       ├── terminate ──► terminated ◄────────┤ (no transition out — terminal)
       │                      │
       └── deactivate ──► inactive ── reactivate ──► active
                              │
                              └──► terminated (terminate while inactive)
```

**Note**: M04 API exposes `PUT /admin/employees/:id` which accepts a new `status` value; enforcement of the transition graph is soft (any client-supplied enum value is accepted). Terminal-state protection is future work (M32 or a dedicated lifecycle module).

### `Employee` soft-delete

```
active/inactive/suspended/terminated
   │
   ├── DELETE request (admin)
   │
   ▼
deleted_at = NOW()         ← soft-deleted
   │
   └── (no restore endpoint in M04 — future feature)
```

---

## Validation constraints summary

| Field | Zod validation | DB constraint |
|-------|---------------|--------------|
| `email` | `.email().max(255)` | `UNIQUE` |
| `employee_id` | n/a (generated) | `UNIQUE`, regex `/^EMP-\d{4}$/` enforced in service |
| `password` | `.min(8).max(255)` | not checked at DB level (hashed before insert) |
| `phone` | `.max(50)` | NOT NULL |
| `department_id` | `.uuid()` + FK existence check | FK enforced |
| `position_id` | `.uuid()` + FK existence check | FK enforced |
| `reporting_to` | `.uuid()` + cycle check | FK + cycle check at service layer |
| avatar upload | mime ∈ {jpeg, png, webp}, size ≤ 2MB | Multer-enforced |
| import upload | mime ∈ {xlsx, csv}, size ≤ 10MB | Multer-enforced |
