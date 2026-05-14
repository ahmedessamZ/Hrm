# M04 — Employee API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M03
**Required by:** M06, M07, M10, M11, M12, M13, M15, M20, M31

---

## Spec

Full employee lifecycle API covering both HR Admin CRUD operations and Employee self-service profile management. HR Admins can create, read, update, soft-delete, and bulk-import employees. Employees can view and update limited fields on their own profile and upload an avatar. Employee IDs are auto-generated in `EMP-0001` format (zero-padded, incrementing per system). Email must be globally unique. This is the core people-data module that nearly every other module depends on.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT with guards (JwtAuthGuard, AdminGuard, EmployeeGuard, RolesGuard).

---

## Clarifications

### Session 2026-04-15

- Q: Employee ID format — fixed `EMP-NNNN` or department-prefixed `{DEPT}NNNN`? → A: Fixed `EMP-NNNN` with single global sequence
- Q: Bulk import transaction strategy — all-or-nothing or partial success? → A: Partial success — import valid rows, skip and report failed rows
- Q: Repository layer (`employee.repository.ts`) contradicts CLAUDE.md "no repository layer" convention? → A: Follow CLAUDE.md — no repository, Prisma directly in service
- Q: Welcome email / password setup link — implement email transport or stub? → A: Stub email — log payload, wire real sending later
- Q: Avatar thumbnail generation on upload? → A: Skip thumbnails — store original only, frontend handles display sizing

---

## Scope

### In scope
- Admin: paginated employee list with search, filters, and sorting
- Admin: create employee (auto-generate employee_id in EMP-0001 format)
- Admin: view employee detail (full 29-field resource)
- Admin: update employee (all fields)
- Admin: soft-delete employee (sets deleted_at timestamp)
- Admin: bulk import employees via Excel (.xlsx/.csv)
- Admin: view employee's attendance history
- Admin: view employee's requests
- Employee: view own full profile
- Employee: update limited personal fields (phone, address, emergency_contact_name, emergency_contact_phone, personal_email)
- Employee: upload/replace profile avatar via storage abstraction (files table)

### Out of scope
- Employee onboarding wizard (future)
- Org chart rendering (frontend module)
- Employee offboarding workflow (future)
- Role/permission assignment (handled by M03)
- Multi-tenancy scoping (this is a PaaS, not SaaS)

---

## Database Tables

### `employees` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `employee_id` | VARCHAR(20) | UNIQUE, NOT NULL, auto-generated EMP-0001 |
| `name` | VARCHAR(255) | NOT NULL |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL |
| `password` | VARCHAR(255) | NOT NULL |
| `personal_email` | VARCHAR(255) | NULLABLE |
| `phone` | VARCHAR(50) | NOT NULL |
| `business_phone` | VARCHAR(50) | NULLABLE |
| `date_of_birth` | DATE | NULLABLE |
| `gender` | ENUM(male, female) | NOT NULL |
| `marital_status` | ENUM(single, married, divorced, widowed) | NULLABLE |
| `national_id` | VARCHAR(20) | NULLABLE |
| `address` | TEXT | NULLABLE |
| `emergency_contact_name` | VARCHAR(255) | NULLABLE |
| `emergency_contact_relation` | VARCHAR(100) | NULLABLE |
| `emergency_contact_phone` | VARCHAR(50) | NULLABLE |
| `department_id` | UUID | FK -> departments.id, NOT NULL |
| `position_id` | UUID | FK -> positions.id, NOT NULL |
| `reporting_to` | UUID | FK -> employees.id, NULLABLE |
| `level` | ENUM(internship, entry, junior, mid, senior, lead, manager) | NOT NULL, default entry |
| `contract_type` | ENUM(permanent, fulltime, parttime, freelance, credit_hours, internship) | NOT NULL |
| `company_date_of_joining` | DATE | NOT NULL |
| `status` | ENUM(active, inactive, suspended, terminated) | NOT NULL, default active |
| `social_insurance_status` | ENUM(enrolled, not_enrolled, pending) | NULLABLE |
| `social_insurance_number` | VARCHAR(50) | NULLABLE |
| `avatar_id` | UUID | FK -> files.id, NULLABLE |
| `password_set_at` | TIMESTAMP | NULLABLE (tracks initial password setup) |
| `deleted_at` | TIMESTAMP | NULLABLE (soft delete) |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### Related tables (read only in this module)

| Table | Usage |
|---|---|
| `departments` | JOIN for department info |
| `positions` | JOIN for position info |
| `files` | Avatar storage via storage abstraction |

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/employees` | Paginated list with filters |
| POST | `/api/v1/admin/employees` | Create employee |
| GET | `/api/v1/admin/employees/:id` | View employee detail |
| PUT | `/api/v1/admin/employees/:id` | Update employee |
| DELETE | `/api/v1/admin/employees/:id` | Soft delete employee |
| POST | `/api/v1/admin/employees/import` | Bulk import (Excel) |
| GET | `/api/v1/admin/employees/:id/attendance` | Employee's attendance history |
| GET | `/api/v1/admin/employees/:id/requests` | Employee's leave/attendance requests |

### Employee Endpoints (guards: `EmployeeGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/profile` | View own full profile |
| PUT | `/api/v1/employee/profile` | Update limited personal fields |
| POST | `/api/v1/employee/profile/avatar` | Upload/replace profile avatar |

---

## Query Parameters

### GET `/api/v1/admin/employees`

| Param | Type | Description |
|---|---|---|
| `search` | string | Search by name, email, or employee_id |
| `department_id` | UUID | Filter by department |
| `position_id` | UUID | Filter by position |
| `status` | string | Filter by status (active, inactive, suspended, terminated) |
| `level` | string | Filter by level (junior, mid, senior, lead) |
| `contract_type` | string | Filter by contract type |
| `sort_by` | string | Column to sort (name, email, employee_id, created_at, company_date_of_joining). Default: created_at |
| `sort_order` | string | asc or desc. Default: desc |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/admin/employees/:id/attendance`

| Param | Type | Description |
|---|---|---|
| `month` | string | Filter by month (YYYY-MM) |
| `page` | number | Page number |
| `per_page` | number | Items per page |

### GET `/api/v1/admin/employees/:id/requests`

| Param | Type | Description |
|---|---|---|
| `status` | string | Filter by status (pending, approved, rejected, cancelled) |
| `type` | string | Filter by type (vacation, attendance) |
| `page` | number | Page number |
| `per_page` | number | Items per page |

---

## Resource Shape (JSON examples)

### EmployeeResource (29 fields)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "employee_id": "EMP-0001",
  "name": "Ahmed Essam",
  "email": "ahmed@company.com",
  "personal_email": "ahmed@gmail.com",
  "phone": "+20123456789",
  "business_phone": "+20987654321",
  "date_of_birth": "1990-01-15",
  "gender": "male",
  "marital_status": "married",
  "national_id": "12345678901234",
  "address": "123 Main St, Cairo",
  "emergency_contact_name": "Mohamed Essam",
  "emergency_contact_phone": "+20111222333",
  "department": { "id": "uuid", "name": "Engineering" },
  "position": { "id": "uuid", "name": "Backend Developer" },
  "manager": { "id": "uuid", "name": "Team Lead", "employee_id": "EMP-0002" },
  "level": "senior",
  "contract_type": "full_time",
  "company_date_of_joining": "2023-03-01",
  "status": "active",
  "social_insurance_status": "enrolled",
  "social_insurance_number": "SI-12345",
  "avatar": {
    "id": "uuid",
    "url": "https://storage.example.com/avatars/abc.jpg",
    "original_name": "photo.jpg",
    "mime_type": "image/jpeg",
    "size": 102400
  },
  "created_at": "2023-03-01T00:00:00.000Z",
  "updated_at": "2023-06-15T10:30:00.000Z"
}
```

### EmployeeListResource (slimmed for list view)

```json
{
  "id": "uuid",
  "employee_id": "EMP-0001",
  "name": "Ahmed Essam",
  "email": "ahmed@company.com",
  "phone": "+20123456789",
  "department": { "id": "uuid", "name": "Engineering" },
  "position": { "id": "uuid", "name": "Backend Developer" },
  "level": "senior",
  "status": "active",
  "avatar": { "id": "uuid", "url": "..." },
  "company_date_of_joining": "2023-03-01"
}
```

### Paginated Response (list endpoint)

```json
{
  "status": true,
  "message": "Employees retrieved successfully",
  "data": [ "...EmployeeListResource[]" ],
  "meta": {
    "page": 1,
    "limit": 15,
    "total": 87,
    "totalPages": 6
  }
}
```

### Import Response

```json
{
  "status": true,
  "message": "Import completed",
  "data": {
    "imported": 45,
    "failed": 3,
    "errors": [
      { "row": 12, "field": "email", "message": "Email already exists" },
      { "row": 23, "field": "department_id", "message": "Department not found" },
      { "row": 34, "field": "email", "message": "Invalid email format" }
    ]
  }
}
```

### Avatar Upload Response

```json
{
  "status": true,
  "message": "Avatar uploaded successfully",
  "data": {
    "id": "uuid",
    "url": "https://storage.example.com/avatars/abc.jpg",
    "original_name": "photo.jpg",
    "mime_type": "image/jpeg",
    "size": 102400
  }
}
```

---

## Validation Rules

### Admin Create (CreateEmployeeDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255 |
| `email` | required, isEmail, globally unique in employees table |
| `password` | required, string, minLength: 8 |
| `personal_email` | optional, isEmail |
| `phone` | required, string, maxLength: 50 |
| `business_phone` | optional, string, maxLength: 50 |
| `department_id` | required, isUUID, exists in departments |
| `position_id` | required, isUUID, exists in positions |
| `reporting_to` | optional, isUUID, exists in employees |
| `date_of_birth` | optional, isDate, must be before today |
| `gender` | required, isEnum: male, female |
| `marital_status` | optional, isEnum: single, married, divorced, widowed |
| `national_id` | optional, string, maxLength: 20 |
| `address` | optional, string, maxLength: 500 |
| `emergency_contact_name` | optional, string, maxLength: 255 |
| `emergency_contact_relation` | optional, string, maxLength: 100 |
| `emergency_contact_phone` | optional, string, maxLength: 50 |
| `contract_type` | required, isEnum: permanent, fulltime, parttime, freelance, credit_hours, internship |
| `level` | required, isEnum: internship, entry, junior, mid, senior, lead, manager |
| `company_date_of_joining` | required, isDate |
| `social_insurance_status` | optional, isEnum: enrolled, not_enrolled, pending |
| `social_insurance_number` | optional, string, maxLength: 50 |

### Admin Update (UpdateEmployeeDto)

Same as create but all fields are optional (PartialType).

### Employee Profile Update (UpdateProfileDto)

| Field | Rules |
|---|---|
| `personal_email` | optional, isEmail |
| `phone` | optional, string, maxLength: 50 |
| `address` | optional, string, maxLength: 500 |
| `emergency_contact_name` | optional, string, maxLength: 255 |
| `emergency_contact_phone` | optional, string, maxLength: 50 |

### Employee Avatar Upload

| Field | Rules |
|---|---|
| `file` | required, file upload, mimeType: image/jpeg, image/png, image/webp, maxSize: 2MB |

### Bulk Import

| Field | Rules |
|---|---|
| `file` | required, file upload, mimeType: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, text/csv, maxSize: 10MB |

**Expected CSV/Excel column headers** (first row):

| Column Header | Maps To | Required | Notes |
|---|---|---|---|
| `name` | `name` | Yes | |
| `email` | `email` | Yes | Must be unique |
| `phone` | `phone` | Yes | |
| `department_name` | `department_id` | Yes | Resolved by name lookup; must match existing department |
| `position_name` | `position_id` | Yes | Resolved by name lookup within the matched department |
| `gender` | `gender` | Yes | `male` or `female` |
| `contract_type` | `contract_type` | Yes | Enum value |
| `level` | `level` | Yes | Enum value |
| `company_date_of_joining` | `company_date_of_joining` | Yes | Smart-parsed (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, Excel serial) |
| `personal_email` | `personal_email` | No | |
| `business_phone` | `business_phone` | No | |
| `date_of_birth` | `date_of_birth` | No | Smart-parsed |
| `marital_status` | `marital_status` | No | Enum value |
| `national_id` | `national_id` | No | Read as text to avoid scientific notation |
| `address` | `address` | No | |
| `emergency_contact_name` | `emergency_contact_name` | No | |
| `emergency_contact_relation` | `emergency_contact_relation` | No | |
| `emergency_contact_phone` | `emergency_contact_phone` | No | |
| `social_insurance_status` | `social_insurance_status` | No | Enum value |
| `social_insurance_number` | `social_insurance_number` | No | |

`employee_id` and `password` are **never imported** — they are auto-generated for each row.

---

## Business Rules

1. **Employee ID Generation:** Auto-generate `employee_id` using fixed prefix format: `EMP-NNNN` (e.g., `EMP-0001`, `EMP-0002`). Uses a single global sequence. Query `MAX(employee_id)`, parse the numeric part, increment by 1. Use proper locking to handle concurrency.
2. **Email Uniqueness:** Email must be globally unique across all employees (including soft-deleted). Return 409 Conflict if duplicate.
3. **Soft Delete:** DELETE endpoint sets `deleted_at` timestamp. Soft-deleted employees are excluded from all queries by default. The employee_id and email remain reserved (cannot be reused).
4. **Avatar Upload:** Store via files table (storage abstraction). Delete previous avatar file when replacing. No thumbnail generation — store original only; frontend handles display sizing.
5. **Employee Self-Service:** Employee can ONLY update: personal_email, phone, address, emergency_contact_name, emergency_contact_phone. Any other fields in the request body are silently ignored.
6. **Bulk Import:** Parse Excel/CSV row by row. Validate each row independently. Auto-generate employee_id for each. Smart date parsing: handle scientific notation from Excel, support multiple date formats (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, text months). Smart national ID parsing: handle scientific notation. Auto-generate passwords (12 chars, symbols + uppercase). Log welcome email payload for each imported employee (real email sending deferred). Return summary with imported count, failed count, and per-row errors. Uses **partial success** strategy: import valid rows, skip failed rows and report per-row errors.
7. **Reporting To:** The `reporting_to` field references another employee. Circular references must be prevented (an employee cannot report to themselves or create loops in the reporting chain).
8. **Password:** When creating an employee, password is hashed with bcrypt before storage. Employees can reset password via M02 auth flows.
9. **Password Setup Flow:** When an admin creates an employee, a welcome email payload is logged (stub — real email transport wired later) containing a one-time password setup link (token-based). The `password_set_at` field tracks whether the employee has completed initial password setup. The setup token expires after 72 hours. **Cross-module note:** M04 creates the column as `NULL`; M02's `POST /api/v1/auth/employee/reset-password` sets `password_set_at = NOW()` on first password change.

---

## NestJS Module Structure (file paths)

```
apps/api/src/
├── employee/                            # Admin employee CRUD + import
│   ├── employee.module.ts
│   ├── employee.controller.ts           # 8 admin endpoints (/api/v1/admin/employees)
│   ├── employee.service.ts              # List, create, update, softDelete, stubs
│   ├── employee-id.service.ts           # EMP-NNNN generation with advisory lock
│   ├── employee-import.service.ts       # xlsx/csv parsing + per-row validation
│   ├── serializers/
│   │   ├── employee.serializer.ts       # Full 29-field resource
│   │   ├── employee-list.serializer.ts  # Slim list resource
│   │   └── employee-profile.serializer.ts # Employee self-view
│   ├── interfaces/
│   │   └── employee-query.interface.ts
│   └── tests/
│       ├── employee.service.spec.ts
│       ├── employee-id.service.spec.ts
│       ├── employee-import.service.spec.ts
│       └── employee.e2e-spec.ts
│
├── profile/                             # Employee self-service
│   ├── profile.module.ts
│   ├── profile.controller.ts            # 3 endpoints (/api/v1/employee/profile)
│   ├── profile.service.ts              # View, update whitelist, avatar replace
│   └── tests/
│       ├── profile.service.spec.ts
│       └── profile.e2e-spec.ts
│
├── storage/                             # @Global() storage abstraction
│   ├── storage.module.ts
│   ├── storage.service.ts              # Driver dispatch + file record
│   ├── files.service.ts                # Prisma CRUD for files table
│   ├── drivers/
│   │   ├── storage-driver.interface.ts
│   │   ├── local.driver.ts
│   │   └── s3.driver.ts
│   ├── interfaces/
│   │   └── storage-config.interface.ts
│   ├── constants/
│   │   └── collections.ts
│   └── tests/
│       ├── files.service.spec.ts
│       └── local.driver.spec.ts
│
└── mail/                                # Stub mailer (logs only)
    ├── mail.module.ts
    └── mail.service.ts

packages/
├── dto/src/employee/                    # Shared Zod schemas
│   ├── create-employee.schema.ts
│   ├── update-employee.schema.ts
│   ├── update-profile.schema.ts
│   ├── employee-query.schema.ts
│   ├── import-employees.schema.ts
│   └── index.ts
└── types/src/
    ├── employee.ts                      # EmployeeResource, enums
    └── file.ts                          # FileResource
```

> **Note**: Enums (`Gender`, `MaritalStatus`, etc.) are defined in `prisma/schema.prisma` and mirrored as TypeScript types in `packages/types/src/employee.ts`. Guards, pipes, and interceptors are reused from `src/common/` — no module-local copies.

### Prisma Schema Addition

```
// prisma/schema.prisma (additions)

model Employee {
  id                     String    @id @db.Uuid
  employeeId             String    @unique @map("employee_id") @db.VarChar(20)
  name                   String    @db.VarChar(255)
  email                  String    @unique @db.VarChar(255)
  password               String    @db.VarChar(255)
  personalEmail          String?   @map("personal_email") @db.VarChar(255)
  phone                  String    @db.VarChar(50)
  businessPhone          String?   @map("business_phone") @db.VarChar(50)
  dateOfBirth            DateTime? @map("date_of_birth") @db.Date
  gender                 Gender
  maritalStatus          MaritalStatus? @map("marital_status")
  nationalId             String?   @map("national_id") @db.VarChar(20)
  address                String?   @db.Text
  emergencyContactName   String?   @map("emergency_contact_name") @db.VarChar(255)
  emergencyContactPhone  String?   @map("emergency_contact_phone") @db.VarChar(50)
  departmentId           String    @map("department_id") @db.Uuid
  positionId             String    @map("position_id") @db.Uuid
  reportingTo            String?   @map("reporting_to") @db.Uuid
  level                  EmployeeLevel
  contractType           ContractType @map("contract_type")
  companyDateOfJoining   DateTime  @map("company_date_of_joining") @db.Date
  status                 EmployeeStatus @default(active)
  socialInsuranceStatus  SocialInsuranceStatus? @map("social_insurance_status")
  socialInsuranceNumber  String?   @map("social_insurance_number") @db.VarChar(50)
  avatarId               String?   @map("avatar_id") @db.Uuid
  deletedAt              DateTime? @map("deleted_at")
  createdAt              DateTime  @default(now()) @map("created_at")
  updatedAt              DateTime  @updatedAt @map("updated_at")

  department  Department  @relation(fields: [departmentId], references: [id])
  position    Position    @relation(fields: [positionId], references: [id])
  manager     Employee?   @relation("EmployeeManager", fields: [reportingTo], references: [id])
  directReports Employee[] @relation("EmployeeManager")
  avatar      File?       @relation(fields: [avatarId], references: [id])

  @@map("employees")
}
```

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/employees` returns paginated list with `{ status, message, data, meta }` format
- [ ] Pagination meta includes `page`, `limit`, `total`, `totalPages`
- [ ] Search filter works across name, email, and employee_id fields
- [ ] Filter by `department_id` returns only employees in that department
- [ ] Filter by `status` returns only employees with that status
- [ ] Filter by `level` returns only employees with that level
- [ ] Filter by `contract_type` returns only employees with that contract type
- [ ] Sort by `name`, `email`, `employee_id`, `created_at`, `company_date_of_joining` works correctly
- [ ] `POST /api/v1/admin/employees` creates employee with auto-generated `employee_id` in EMP-0001 format
- [ ] `POST /api/v1/admin/employees` returns 409 for duplicate email
- [ ] `POST /api/v1/admin/employees` hashes password before storage
- [ ] `POST /api/v1/admin/employees` validates department_id and position_id exist
- [ ] `POST /api/v1/admin/employees` prevents self-referencing reporting_to
- [ ] `GET /api/v1/admin/employees/:id` returns full 29-field resource shape
- [ ] `GET /api/v1/admin/employees/:id` returns 404 for non-existent or soft-deleted employee
- [ ] `PUT /api/v1/admin/employees/:id` updates only provided fields (partial update)
- [ ] `PUT /api/v1/admin/employees/:id` returns 409 if email is changed to an existing email
- [ ] `DELETE /api/v1/admin/employees/:id` soft-deletes by setting deleted_at timestamp
- [ ] `DELETE /api/v1/admin/employees/:id` returns 404 for already deleted employee
- [ ] Soft-deleted employees are excluded from list queries by default
- [ ] `POST /api/v1/admin/employees/import` accepts Excel/CSV file and creates employees in bulk
- [ ] Import returns summary with imported count, failed count, and per-row errors
- [ ] Import auto-generates employee_id for each imported employee
- [ ] Import validates each row independently (email uniqueness, required fields, FK existence)
- [ ] `GET /api/v1/admin/employees/:id/attendance` returns employee's attendance records (paginated)
- [ ] `GET /api/v1/admin/employees/:id/requests` returns employee's leave/attendance requests (paginated)
- [ ] `GET /api/v1/employee/profile` returns authenticated employee's full profile
- [ ] `PUT /api/v1/employee/profile` only allows updating: personal_email, phone, address, emergency_contact_name, emergency_contact_phone
- [ ] `PUT /api/v1/employee/profile` silently ignores restricted fields (department_id, position_id, level, status, email, name)
- [ ] `POST /api/v1/employee/profile/avatar` uploads avatar and returns file resource
- [ ] `POST /api/v1/employee/profile/avatar` replaces previous avatar (deletes old file)
- [ ] `POST /api/v1/employee/profile/avatar` validates file type (jpg, png, webp) and size (max 2MB)
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] All endpoints return correct response format `{ status: true/false, message, data }`
- [ ] Employee ID sequence increments correctly across concurrent requests
- [ ] Unit tests cover service layer (create, update, delete, import logic)
- [ ] E2E tests cover all admin endpoints (success, 401, 403, 404, 409, 422)
- [ ] E2E tests cover all employee endpoints (success, 401, 403, field restriction)

---

## Implementation Notes

- Use Prisma's `findMany` with `where: { deletedAt: null }` for all default queries (soft delete filtering).
- For employee_id generation, use a database sequence or `SELECT MAX(employee_id)` with proper locking to handle concurrency.
- Use Zod schemas from `@hrm/dto` with `ZodValidationPipe` for DTO validation.
- Use `@UseInterceptors(FileInterceptor('file'))` from `@nestjs/platform-express` for avatar and import file uploads.
- Store files via the storage abstraction module (files table with url, mime_type, size, etc.).
- The import endpoint should use a transaction: parse all rows first, validate, then bulk insert valid rows.
- Password hashing should use bcrypt via `@nestjs/common` or a dedicated hashing utility.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Enhancement | Added `PATCH /employee/profile/password` change-password endpoint: `ChangePasswordSchema` in `@hrm/dto` (current_password, new_password, new_password_confirmation, min 8 chars); `ProfileService.changePassword()` verifies current password via bcrypt, hashes new one, invalidates all refresh tokens for that employee. i18n keys `profile.password_changed` + `profile.current_password_wrong` added en+ar. |
