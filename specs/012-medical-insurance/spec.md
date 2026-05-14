# M12 — Medical Insurance API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04
**Required by:** M25
**Plan gate:** all

---

## Clarifications

### Session 2026-04-23

- Q: Should `annual_cost` and `monthly_cost` be required or nullable when unknown? → A: Required; zero is a valid "not yet determined" value (matches DB default of 0).
- Q: Should `GET /employee/:employeeId` return 404 if the employee doesn't exist? → A: Yes — return 404 if the employee doesn't exist.
- Q: Should delete be hard or soft? → A: Hard delete — records are permanently removed.
- Q: Should `search` on the list endpoint be exact, starts-with, or contains? → A: Case-insensitive substring match (contains).
- Q: Should updates be blocked on deactivated records? → A: No — updates are allowed regardless of deactivation status.

---

## Spec

Medical insurance records API for HR admins. Allows tracking of employee insurance enrollment status, coverage type, cost breakdowns, and activation/deactivation dates. An employee can have multiple medical records (self + dependents such as spouse, children, parents). Admin-only CRUD module — employees do not have direct API access to medical records. This is a PaaS module — no multi-tenancy, no feature flags, available in all deployments.

---

## Scope

### In scope
- Admin: create medical insurance record for an employee
- Admin: view medical record list with filters and pagination
- Admin: view medical record detail
- Admin: update medical record
- Admin: delete medical record
- Multiple records per employee (self + dependents: spouse, child, parent)
- Insurance status tracking: not_applicable, pending, done
- Insurance relation types: self, spouse, child, parent
- Annual and monthly cost tracking
- Activation and deactivation date management

### Out of scope
- Employee self-service view of insurance records
- Insurance provider management (separate entity)
- Insurance claims tracking
- Document attachments on insurance records
- Bulk import of insurance records
- Insurance renewal reminders/notifications
- Insurance plan templates

---

## Database Tables

### Prisma Schema

```prisma
enum InsuranceStatus {
  not_applicable
  pending
  done
}

enum InsuranceRelation {
  self
  spouse
  child
  parent
}

model MedicalRecord {
  id                  String            @id @db.Uuid
  employee_id         String            @db.Uuid
  insurance_status    InsuranceStatus   @default(not_applicable)
  insurance_relation  InsuranceRelation @default(self)
  insurance_number    String?           @db.VarChar(100)
  annual_cost         Decimal           @default(0) @db.Decimal(12, 2)
  monthly_cost        Decimal           @default(0) @db.Decimal(12, 2)
  activation_date     DateTime?         @db.Date
  deactivation_date   DateTime?         @db.Date
  notes               String?           @db.Text
  created_at          DateTime          @default(now()) @db.Timestamptz
  updated_at          DateTime          @updatedAt @db.Timestamptz

  employee            Employee          @relation(fields: [employee_id], references: [id], onDelete: Cascade)

  @@index([insurance_status])
  @@map("medical_records")
}
```

### Enums

- **InsuranceStatus:** `not_applicable`, `pending`, `done`
- **InsuranceRelation:** `self`, `spouse`, `child`, `parent`

---

## API Endpoints

### Admin Endpoints (guards: `JwtAuthGuard`, `AdminGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/medical-records` | Paginated list with filters |
| POST | `/api/v1/admin/medical-records` | Create medical record |
| GET | `/api/v1/admin/medical-records/:id` | View medical record detail |
| PATCH | `/api/v1/admin/medical-records/:id` | Update medical record |
| DELETE | `/api/v1/admin/medical-records/:id` | Delete medical record |
| GET | `/api/v1/admin/medical-records/employee/:employeeId` | Get all medical records for an employee |

### Admin Query Parameters (GET list)

`?search=ahmed&employee_id=<uuid>&insurance_status=done&insurance_relation=self&sort_by=created_at&sort_order=desc&page=1&limit=15`

- `search` — case-insensitive substring match against employee name (joined)
- `employee_id` — UUID of specific employee
- `insurance_status` — exact match on enum
- `insurance_relation` — exact match on enum
- `sort_by` — one of: `created_at`, `annual_cost`, `monthly_cost`, `activation_date` (default: `created_at`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `page` — page number (default: 1)
- `limit` — items per page (default: 15, max: 100)

---

## Resource Shapes

### MedicalRecordResource

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "employee": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "Ahmed Essam",
    "employee_id": "EMP005"
  },
  "insurance_status": "done",
  "insurance_relation": "self",
  "insurance_number": "INS-2025-00123",
  "annual_cost": 12000.00,
  "monthly_cost": 1000.00,
  "activation_date": "2025-01-01",
  "deactivation_date": null,
  "notes": "Family plan with 2 dependents",
  "created_at": "2025-01-01T00:00:00.000Z",
  "updated_at": "2025-06-15T10:30:00.000Z"
}
```

---

## Validation Rules

### Create Medical Record (`CreateMedicalRecordDto`)

| Field | Rules |
|---|---|
| `employee_id` | required, UUID, must reference existing employee |
| `insurance_status` | required, enum: `not_applicable`, `pending`, `done` |
| `insurance_relation` | required, enum: `self`, `spouse`, `child`, `parent` |
| `insurance_number` | optional, string, maxLength: 100 |
| `annual_cost` | required, number, min: 0, max: 9999999999.99 |
| `monthly_cost` | required, number, min: 0, max: 9999999999.99 |
| `activation_date` | optional, ISO date string |
| `deactivation_date` | optional, ISO date string, must be after or equal to `activation_date` if both provided |
| `notes` | optional, string, maxLength: 2000 |

### Update Medical Record (`UpdateMedicalRecordDto`)

| Field | Rules |
|---|---|
| `insurance_status` | optional, enum: `not_applicable`, `pending`, `done` |
| `insurance_relation` | optional, enum: `self`, `spouse`, `child`, `parent` |
| `insurance_number` | optional, string, maxLength: 100, or null |
| `annual_cost` | optional, number, min: 0 |
| `monthly_cost` | optional, number, min: 0 |
| `activation_date` | optional, ISO date string or null |
| `deactivation_date` | optional, ISO date string or null, must be after or equal to `activation_date` if both provided |
| `notes` | optional, string, maxLength: 2000 |

> `employee_id` cannot be changed after creation. To reassign, delete and re-create.

---

## Business Rules

1. **Multiple records per employee:** An employee can have multiple medical records (e.g., self + spouse + children + parents). There is no unique constraint on `employee_id`.
2. **Date validation:** If both `activation_date` and `deactivation_date` are provided, `deactivation_date` must be on or after `activation_date`.
3. **Employee existence:** The `employee_id` must reference an existing employee. Return 404 if employee not found. The `GET /employee/:employeeId` endpoint also returns 404 if the employee does not exist.
4. **Cascade delete:** When an employee is deleted, their medical record is cascade-deleted via the foreign key constraint.
5. **Hard delete:** `DELETE /medical-records/:id` permanently removes the record from the database. There is no soft delete.
6. **Deactivated records remain editable:** Records with a past `deactivation_date` can still be updated by HR admins (e.g. to correct historical data).
7. **Admin-only:** No employee-facing endpoints. Employees cannot view their own medical records through the API.
8. **Lookup by employee:** The `GET /employee/:employeeId` convenience endpoint returns all medical records for an employee (self + dependents), or 404 if the employee does not exist.

---

## Frontend Pages

> Frontend is covered in M25 (Medical Insurance Pages). This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/medical-record/medical-record.module.ts
src/medical-record/medical-record.service.ts
src/medical-record/medical-record.controller.ts
src/medical-record/dto/create-medical-record.dto.ts
src/medical-record/dto/update-medical-record.dto.ts
src/medical-record/dto/query-medical-record.dto.ts
src/medical-record/entities/medical-record.entity.ts
src/medical-record/medical-record.service.spec.ts
src/medical-record/medical-record.controller.spec.ts
prisma/migrations/XXXXXX_create_medical_records_table/migration.sql
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for all endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard |
| `src/common/dto/pagination.dto.ts` | Base pagination query params |
| `src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` |
| `src/employee/employee.service.ts` | Validate employee existence |
| `prisma/schema.prisma` | Add MedicalRecord model, InsuranceStatus/InsuranceRelation enums |

---

## Implementation Steps

1. Add `InsuranceStatus` and `InsuranceRelation` enums to Prisma schema
2. Add `MedicalRecord` model to Prisma schema with index on `employee_id`
3. Run `prisma migrate dev` to generate migration
4. Create `CreateMedicalRecordDto`, `UpdateMedicalRecordDto`, `QueryMedicalRecordDto` with Zod schemas from @hrm/dto
5. Create `MedicalRecordService` with CRUD and employee lookup methods
6. Implement employee existence check: return 404 if employee not found
7. Implement date cross-validation: deactivation_date >= activation_date
8. Create `MedicalRecordController` (admin) — thin controller, delegates to service
9. Create `MedicalRecordModule` with controller and service registration
10. Register module in `AppModule`
11. Write unit tests for `MedicalRecordService` (CRUD, multiple records per employee, date validation)
12. Write unit tests for all service methods (CRUD, date validation, 404 cases) — e2e tests are deferred to M32 per Constitution Principle V

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/medical-records` returns paginated list with `{ status: true, message, data: { data: [...], meta } }` format
- [ ] Pagination meta includes `page`, `limit`, `total`, `totalPages`
- [ ] Search filter matches against employee name via join
- [ ] Filters work: `employee_id`, `insurance_status`, `insurance_relation`
- [ ] Sorting works: `sort_by` and `sort_order` params
- [ ] `POST /api/v1/admin/medical-records` creates medical record for employee
- [ ] `POST /api/v1/admin/medical-records` allows multiple records per employee (self + dependents)
- [ ] `POST /api/v1/admin/medical-records` returns 404 if `employee_id` references non-existent employee
- [ ] `POST /api/v1/admin/medical-records` returns 422 for invalid enum values
- [ ] `POST /api/v1/admin/medical-records` returns 422 if `deactivation_date` is before `activation_date`
- [ ] `GET /api/v1/admin/medical-records/:id` returns full medical record resource with nested employee
- [ ] `GET /api/v1/admin/medical-records/:id` returns 404 for non-existent record
- [ ] `GET /api/v1/admin/medical-records/employee/:employeeId` returns all records for an employee (self + dependents)
- [ ] `GET /api/v1/admin/medical-records/employee/:employeeId` returns empty array if no records exist for employee
- [ ] `PATCH /api/v1/admin/medical-records/:id` updates only provided fields
- [ ] `PATCH /api/v1/admin/medical-records/:id` cannot change `employee_id`
- [ ] `DELETE /api/v1/admin/medical-records/:id` deletes the record permanently
- [ ] `DELETE /api/v1/admin/medical-records/:id` returns 404 for non-existent record
- [ ] No employee-facing endpoints exist (employee routes return 403)
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] All endpoints have unit tests covering: success, 401, 403, 404, 422 (no 409 — no unique constraint exists; e2e tests deferred to M32)

---

## Log

| Date | Event | Notes |
|---|---|---|
