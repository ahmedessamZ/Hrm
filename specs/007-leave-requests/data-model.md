# Phase 1 Data Model — M07 Leave & Request API

**Date:** 2026-04-20
**Spec:** [spec.md](./spec.md)
**Research:** [research.md](./research.md)

This document is the authoritative Prisma schema addition for M07. It supersedes any code fragments in `spec.md` where the two differ.

---

## New Enums

```prisma
enum RequestType {
  vacation
  attendance
}

enum RequestStatus {
  pending
  approved
  rejected
  cancelled
  escalated
}

enum RequestStage {
  manager_review
  hr_review
}

enum ReviewerType {
  admin
  employee
}

enum ApprovalStage {
  manager
  hr
}

enum ApprovalAction {
  approved
  rejected
  escalated
}
```

---

## New Models

### `Request` (table `requests`)

```prisma
model Request {
  id                              String         @id @db.Uuid
  employeeId                      String         @map("employee_id") @db.Uuid
  type                            RequestType
  vacationTypeId                  String?        @map("vacation_type_id") @db.Uuid
  attendanceTypeId                String?        @map("attendance_type_id") @db.Uuid
  status                          RequestStatus  @default(pending)
  currentStage                    RequestStage?  @map("current_stage")
  workflowRequiresManagerApproval Boolean        @map("workflow_requires_manager_approval")
  workflowRequiresHrApproval      Boolean        @map("workflow_requires_hr_approval")
  reason                          String         @db.Text
  rejectionReason                 String?        @map("rejection_reason") @db.Text
  startDate                       DateTime?      @map("start_date") @db.Date
  endDate                         DateTime?      @map("end_date") @db.Date
  requestDate                     DateTime?      @map("request_date") @db.Date
  startTime                       DateTime?      @map("start_time") @db.Time()
  endTime                         DateTime?      @map("end_time") @db.Time()
  totalDays                       Decimal?       @map("total_days") @db.Decimal(4, 1)
  hours                           Decimal?       @db.Decimal(5, 2)
  adminNotes                      String?        @map("admin_notes") @db.Text
  reviewerType                    ReviewerType?  @map("reviewer_type")
  reviewedBy                      String?        @map("reviewed_by") @db.Uuid
  reviewedAt                      DateTime?      @map("reviewed_at")
  escalatedTo                     String?        @map("escalated_to") @db.Uuid
  createdAt                       DateTime       @default(now()) @map("created_at")
  updatedAt                       DateTime       @updatedAt @map("updated_at")

  employee       Employee            @relation(fields: [employeeId], references: [id], onDelete: Restrict)
  vacationType   VacationType?       @relation(fields: [vacationTypeId], references: [id], onDelete: Restrict)
  attendanceType AttendanceType?     @relation(fields: [attendanceTypeId], references: [id], onDelete: Restrict)
  escalatedAdmin Admin?              @relation("RequestEscalated", fields: [escalatedTo], references: [id], onDelete: SetNull)
  approvals      RequestApproval[]
  attachments    RequestAttachment[]

  @@index([employeeId, status])
  @@index([status, currentStage])
  @@index([vacationTypeId])
  @@index([attendanceTypeId])
  @@map("requests")
}
```

**Field-level invariants (enforced in service layer, not DB):**
- If `type='vacation'`: `vacationTypeId` NOT NULL, `attendanceTypeId` NULL, `startDate`+`endDate` NOT NULL, `requestDate`+`startTime`+`endTime` NULL.
- If `type='attendance'`: `attendanceTypeId` NOT NULL, `vacationTypeId` NULL, `requestDate`+`startTime`+`endTime` NOT NULL, `startDate`+`endDate` NULL.
- If `type='attendance'`: `workflowRequiresManagerApproval` MUST be `false`.
- `currentStage` is non-null only while `status='pending'`.
- `reviewerType='admin'` ⇒ `reviewedBy` references `Admin.id`.
- `reviewerType='employee'` ⇒ `reviewedBy` references `Employee.id`.
- `escalatedTo` is non-null only if `status='escalated'` or the request has been historically escalated and resolved.

---

### `VacationType` (table `vacation_types`)

```prisma
model VacationType {
  id                       String   @id @db.Uuid
  name                     String   @unique @db.VarChar(255)
  balance                  Int
  maxDaysPerMonth          Int?     @map("max_days_per_month")
  maxDaysPerWeek           Int?     @map("max_days_per_week")
  unlockAfterMonths        Int      @default(0) @map("unlock_after_months")
  noticeDays               Int      @default(0) @map("notice_days")
  isPaid                   Boolean  @default(true) @map("is_paid")
  requiresManagerApproval  Boolean  @default(false) @map("requires_manager_approval")
  requiresHrApproval       Boolean  @default(true)  @map("requires_hr_approval")
  isActive                 Boolean  @default(true)  @map("is_active")
  createdAt                DateTime @default(now()) @map("created_at")
  updatedAt                DateTime @updatedAt @map("updated_at")

  requests Request[]

  @@map("vacation_types")
}
```

**DTO-layer validation (not DB constraints):**
- `maxDaysPerMonth <= balance` when both non-null.
- `maxDaysPerWeek <= maxDaysPerMonth` when both non-null.
- `maxDaysPerWeek <= 7`.
- At least one of `requiresManagerApproval` / `requiresHrApproval` MAY be true (both false allowed = auto-approve).

---

### `AttendanceType` (table `attendance_types`)

```prisma
model AttendanceType {
  id                   String   @id @db.Uuid
  name                 String   @unique @db.VarChar(255)
  description          String?  @db.Text
  hasLimit             Boolean  @default(false) @map("has_limit")
  maxHoursPerMonth     Int?     @map("max_hours_per_month")
  maxRequestsPerMonth  Int?     @map("max_requests_per_month")
  maxHoursPerRequest   Decimal? @map("max_hours_per_request") @db.Decimal(5, 2)
  requiresApproval     Boolean  @default(false) @map("requires_approval")
  isActive             Boolean  @default(true) @map("is_active")
  createdAt            DateTime @default(now()) @map("created_at")
  updatedAt            DateTime @updatedAt @map("updated_at")

  requests Request[]

  @@map("attendance_types")
}
```

**DTO-layer validation:**
- If `hasLimit=true`, at least one of the limit fields (`maxHoursPerMonth`, `maxRequestsPerMonth`, `maxHoursPerRequest`) should be set (service rejects otherwise with 422).

---

### `RequestApproval` (table `request_approvals`)

```prisma
model RequestApproval {
  id              String         @id @db.Uuid
  requestId       String         @map("request_id") @db.Uuid
  stage           ApprovalStage
  action          ApprovalAction
  reviewerType    ReviewerType   @map("reviewer_type")
  reviewerId      String         @map("reviewer_id") @db.Uuid
  notes           String?        @db.Text
  rejectionReason String?        @map("rejection_reason") @db.Text
  escalatedTo     String?        @map("escalated_to") @db.Uuid
  createdAt       DateTime       @default(now()) @map("created_at")

  request Request @relation(fields: [requestId], references: [id], onDelete: Cascade)

  @@index([requestId])
  @@index([reviewerType, reviewerId])
  @@map("request_approvals")
}
```

**Service-layer invariants:**
- `stage='manager'` ⇒ `reviewerType='employee'`.
- `stage='hr'` ⇒ `reviewerType='admin'`.
- `action='escalated'` ⇒ `stage='hr'` AND `escalatedTo` NOT NULL.
- `action='rejected'` ⇒ `rejectionReason` NOT NULL.

---

### `RequestAttachment` (table `request_attachments`)

Decision 2 (research.md) — junction table owned by M07 instead of extending the global `File` model.

```prisma
model RequestAttachment {
  id         String   @id @db.Uuid
  requestId  String   @map("request_id") @db.Uuid
  fileId     String   @map("file_id") @db.Uuid
  createdAt  DateTime @default(now()) @map("created_at")

  request Request @relation(fields: [requestId], references: [id], onDelete: Cascade)
  file    File    @relation(fields: [fileId], references: [id], onDelete: Restrict)

  @@index([requestId])
  @@unique([requestId, fileId])
  @@map("request_attachments")
}
```

**Storage layer:** uploads go through the existing `StorageService.upload(buffer, mime, 'request_attachments', originalName)`; the resulting `file.id` is inserted into `request_attachments`.

**Cross-module edit required:** the existing `File` model (owned by M04's storage integration) needs a reverse relation `requestAttachments RequestAttachment[]` added. This is the ONE permitted cross-module edit per Principle III, scoped narrowly in `plan.md > Files to Modify`.

---

## State Machine — Request Lifecycle

```
                     ┌────────────────┐
                     │  On submission │
                     └───────┬────────┘
                             │ (snapshot captures workflow flags)
                             │
          ┌──────────────────┼──────────────────┐
          ▼                  ▼                  ▼
  manager_review       hr_review         approved (auto)
  status=pending       status=pending    (no stage, no approvals row)
          │                  │
          │ manager.approve  │
          ▼                  │
   (writes approval row)     │
          │                  │
   wf_requires_hr ?          │
          │                  │
      ┌───┴────┐             │
      ▼        ▼             ▼
   hr_review  approved    hr.approve → approved
   status=    status=     (writes approval row)
   pending    approved
                            hr.reject → rejected
                            (writes approval row)
                            hr.escalate → escalated
                            (writes approval row)
                              │
                              │ only escalated_to admin can act
                              ▼
                         escalated_to.approve → approved
                         escalated_to.reject → rejected
                         (any admin).cancel → cancelled
                         (any user owning req).cancel → cancelled

  manager.reject (from manager_review) → rejected
  employee.cancel (from any pending/escalated) → cancelled
  admin.cancel (from any pending/escalated/approved) → cancelled
```

---

## Index Strategy Rationale

| Index | Reason |
|---|---|
| `requests(employee_id, status)` | Employee self-service list, filtered by status. Most common query. |
| `requests(status, current_stage)` | Admin filter by stage; manager's "to-review" list. |
| `requests(vacation_type_id)` | Cap aggregation queries scan by vacation type. |
| `requests(attendance_type_id)` | Monthly attendance limit aggregation. |
| `request_approvals(request_id)` | Loading approval history for a request detail. |
| `request_approvals(reviewer_type, reviewer_id)` | "Requests I've reviewed" queries (future-facing). |
| `request_attachments(request_id)` | Loading attachments for a request detail. |
| `request_attachments(request_id, file_id) UNIQUE` | Prevent duplicate linkage. |

---

## Migration Notes

Single migration named `20260420_m07_leave_and_requests` containing:
1. Create enums in order: `RequestType`, `RequestStatus`, `RequestStage`, `ReviewerType`, `ApprovalStage`, `ApprovalAction`.
2. Create `vacation_types`, `attendance_types` (referenced by `requests`).
3. Create `requests` (FKs to `vacation_types`, `attendance_types`, `employees`, `admins`).
4. Create `request_approvals`, `request_attachments`.
5. All indexes.

No data-migration logic required (greenfield).

No changes to existing tables beyond the single reverse-relation on `File` (Prisma-only; no SQL change).
