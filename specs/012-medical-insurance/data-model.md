# Data Model: M12 — Medical Insurance API

---

## Enums

### InsuranceStatus
| Value | Meaning |
|---|---|
| `not_applicable` | Insurance not applicable for this record |
| `pending` | Insurance applied for, awaiting activation |
| `done` | Insurance is active and enrolled |

### InsuranceRelation
| Value | Meaning |
|---|---|
| `self` | Record covers the employee themselves |
| `spouse` | Record covers the employee's spouse |
| `child` | Record covers a child dependent |
| `parent` | Record covers a parent dependent |

---

## Entity: MedicalRecord

### Fields

| Column | Prisma Field | Type | Constraints |
|---|---|---|---|
| `id` | `id` | `String` (UUID) | PK, id injected by IdGeneratorService |
| `employee_id` | `employeeId` | `String` (UUID) | FK → `employees.id`, CASCADE |
| `insurance_status` | `insuranceStatus` | `InsuranceStatus` | default: `not_applicable` |
| `insurance_relation` | `insuranceRelation` | `InsuranceRelation` | default: `self` |
| `insurance_number` | `insuranceNumber` | `String?` | max 100 chars, nullable |
| `annual_cost` | `annualCost` | `Decimal` | `@db.Decimal(12,2)`, default: 0, min: 0 |
| `monthly_cost` | `monthlyCost` | `Decimal` | `@db.Decimal(12,2)`, default: 0, min: 0 |
| `activation_date` | `activationDate` | `DateTime?` | `@db.Date`, nullable |
| `deactivation_date` | `deactivationDate` | `DateTime?` | `@db.Date`, nullable, must be ≥ activation_date |
| `notes` | `notes` | `String?` | `@db.Text`, max 2000 chars, nullable |
| `created_at` | `createdAt` | `DateTime` | `@default(now()) @db.Timestamptz` |
| `updated_at` | `updatedAt` | `DateTime` | `@updatedAt @db.Timestamptz` |

### Indexes
- `@@index([insuranceStatus])` — list filter by status
- `@@index([employeeId])` — lookup by employee (recommended addition beyond spec)

### Relations
- `employee Employee` → `Employee.medicalRecords MedicalRecord[]` (1:N)

### Invariants
- No unique constraint on `(employeeId)` — multiple records per employee are valid.
- No `deleted_at` — hard delete only.
- `deactivationDate` must be ≥ `activationDate` when both are provided (enforced at Zod + service layer).
- `employee_id` is immutable after creation.

---

## Prisma Schema Addition

```prisma
// ── M12: Medical Insurance ────────────────────────────────────────────────────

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
  id                 String            @id @db.Uuid
  employeeId         String            @map("employee_id") @db.Uuid
  insuranceStatus    InsuranceStatus   @default(not_applicable) @map("insurance_status")
  insuranceRelation  InsuranceRelation @default(self) @map("insurance_relation")
  insuranceNumber    String?           @map("insurance_number") @db.VarChar(100)
  annualCost         Decimal           @default(0) @map("annual_cost") @db.Decimal(12, 2)
  monthlyCost        Decimal           @default(0) @map("monthly_cost") @db.Decimal(12, 2)
  activationDate     DateTime?         @map("activation_date") @db.Date
  deactivationDate   DateTime?         @map("deactivation_date") @db.Date
  notes              String?           @db.Text
  createdAt          DateTime          @default(now()) @map("created_at") @db.Timestamptz
  updatedAt          DateTime          @updatedAt @map("updated_at") @db.Timestamptz

  employee           Employee          @relation(fields: [employeeId], references: [id], onDelete: Cascade)

  @@index([insuranceStatus])
  @@index([employeeId])
  @@map("medical_records")
}
```

> Note: The spec uses `snake_case` field names directly in Prisma. The codebase convention (seen in M09, M10) uses camelCase Prisma fields with `@map("snake_case")`. The schema above follows the codebase convention.

---

## Employee Model Addition

Add to `Employee` model relations block:

```prisma
medicalRecords MedicalRecord[]
```
