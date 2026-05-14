# M07 Quickstart

How to run, verify, and exercise M07 endpoints locally after implementation.

---

## Prerequisites

- Local PostgreSQL running on `:5432` (see CLAUDE.md § Dev Environment).
- `apps/api/.env` populated with `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `TZ` (deployment timezone).
- M04 (Employee), M06 (Attendance/WorkPlan), and M03 (RBAC) tables migrated and seeded.
- At least one admin account, two employees (one with `reportingTo` set to the other), one active work plan with `working_days` covering weekdays.

---

## 1. Apply migration

```bash
cd apps/api
pnpm prisma migrate dev --name m07_leave_and_requests
```

Expected: creates tables `vacation_types`, `attendance_types`, `requests`, `request_approvals`, `request_attachments` and enums `RequestType`, `RequestStatus`, `RequestStage`, `ReviewerType`, `ApprovalStage`, `ApprovalAction`. `File` model gains a reverse relation only (no DB change).

---

## 2. Seed reference data

Add a seeder under `apps/api/prisma/seeders/leave-types.seeder.ts` (or extend the main seeder). Minimal seed:

```ts
await prisma.vacationType.createMany({
  data: [
    {
      name: 'Annual Leave',
      balance: 21,
      maxDaysPerMonth: 7,
      maxDaysPerWeek: 5,
      unlockAfterMonths: 3,
      noticeDays: 3,
      isPaid: true,
      requiresManagerApproval: true,
      requiresHrApproval: true,
    },
    {
      name: 'Sick Leave',
      balance: 10,
      requiresManagerApproval: false,
      requiresHrApproval: true,
    },
    {
      name: 'Unpaid Leave',
      balance: 30,
      unlockAfterMonths: 12,
      isPaid: false,
      requiresManagerApproval: true,
      requiresHrApproval: true,
    },
  ],
});

await prisma.attendanceType.createMany({
  data: [
    {
      name: 'Permission',
      hasLimit: true,
      maxHoursPerMonth: 8,
      maxRequestsPerMonth: 4,
      maxHoursPerRequest: 3,
      requiresApproval: false,
    },
    { name: 'Work From Home', hasLimit: false, requiresApproval: true },
    { name: 'Business Trip', hasLimit: false, requiresApproval: true },
  ],
});
```

Run: `pnpm --filter api db:seed`.

---

## 3. Start API

```bash
pnpm --filter api start:dev
```

API listens on `http://localhost:3000` (or whatever `PORT` is set to).

---

## 4. End-to-end smoke flows

Each flow uses `curl`. Replace `$ADMIN_TOKEN` / `$EMPLOYEE_TOKEN` / `$MANAGER_TOKEN` with tokens obtained from `/api/v1/auth/admin/login` and `/api/v1/auth/employee/login`.

### Flow A — Auto-approved vacation (no approvals required)

Seed a vacation type with both `requires_manager_approval=false` and `requires_hr_approval=false`.

```bash
curl -X POST http://localhost:3000/api/v1/employee/requests \
  -H "Authorization: Bearer $EMPLOYEE_TOKEN" \
  -F type=vacation \
  -F vacation_type_id=<auto-type-uuid> \
  -F reason="Personal day" \
  -F start_date=2026-05-04 \
  -F end_date=2026-05-04
```

**Expect:** 201 with `data.status='approved'`, `data.current_stage=null`, no `approvals[]` entries.

### Flow B — Manager-only approval

Vacation type with `requires_manager_approval=true`, `requires_hr_approval=false`.

```bash
# Employee submits
curl -X POST http://localhost:3000/api/v1/employee/requests ...
# ⇒ 201, status=pending, current_stage=manager_review

# Manager lists
curl http://localhost:3000/api/v1/employee/requests/to-review \
  -H "Authorization: Bearer $MANAGER_TOKEN"
# ⇒ list includes the request

# Manager approves
curl -X PUT http://localhost:3000/api/v1/employee/requests/<id>/approve \
  -H "Authorization: Bearer $MANAGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
# ⇒ status=approved, current_stage=null, approvals[] has one stage=manager/approved row
```

### Flow C — HR-only approval

Vacation type with `requires_manager_approval=false`, `requires_hr_approval=true`.

```bash
# Employee submits → status=pending, current_stage=hr_review
# Manager "to-review" list is empty
# Admin approves
curl -X PUT http://localhost:3000/api/v1/admin/requests/<id>/approve \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{}'
# ⇒ status=approved, approvals[] has one stage=hr/approved row
```

### Flow D — Two-stage approval (manager then HR)

```bash
# Submit → current_stage=manager_review
# Manager approves → current_stage=hr_review (still pending)
# Admin approves → status=approved, approvals[] has TWO rows (manager, hr)
```

### Flow E — Manager rejects

```bash
# Submit → current_stage=manager_review
# Manager rejects
curl -X PUT http://localhost:3000/api/v1/employee/requests/<id>/reject \
  -H "Authorization: Bearer $MANAGER_TOKEN" -H "Content-Type: application/json" \
  -d '{"rejection_reason":"Team coverage conflict"}'
# ⇒ status=rejected, current_stage=null, rejection_reason set
```

### Flow F — Escalation

```bash
# Submit, manager approves → current_stage=hr_review
# Admin escalates to another admin
curl -X PUT http://localhost:3000/api/v1/admin/requests/<id>/escalate \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"escalated_to":"<other-admin-uuid>"}'
# ⇒ status=escalated, escalated_to set, current_stage=hr_review

# Non-escalated_to admin tries to approve → 403
# escalated_to admin approves → 200, status=approved
```

### Flow G — Per-month cap enforcement

With vacation type `max_days_per_month=3`:

```bash
# Submit 3-day vacation in May → succeeds
# Submit another 1-day vacation in May → 422 "Monthly limit exceeded for <name> in 2026-05"
```

### Flow H — Cross-year request

With `balance=21` available for both 2026 and 2027:

```bash
# Submit 2026-12-28 to 2027-01-05 → succeeds (days split by year)
# Balance endpoint for 2026 shows pending days that fall in 2026
# Balance endpoint for 2027 shows pending days that fall in 2027
```

### Flow I — Attachment upload

```bash
curl -X POST http://localhost:3000/api/v1/employee/requests \
  -H "Authorization: Bearer $EMPLOYEE_TOKEN" \
  -F type=vacation \
  -F vacation_type_id=<uuid> \
  -F reason="Doctor note attached" \
  -F start_date=2026-05-10 \
  -F end_date=2026-05-10 \
  -F 'attachments[]=@/path/to/note.pdf'
# ⇒ 201, data.attachments[] has one entry with url

# Attempt 6th file or >5MB or non-PDF/JPEG/PNG → 422
```

### Flow J — Snapshot immutability

```bash
# 1. Submit vacation request with type having requires_hr_approval=true
# 2. Admin edits vacation type: requires_hr_approval=false
# 3. Manager approves → request goes to hr_review (NOT auto-approved, because snapshot says HR still required)
```

---

## 5. Service-level test coverage checklist

These tests MUST exist per Principle V. See `tasks.md` for the breakdown.

- [ ] `ApprovalService.initialStageForSubmission` — all 4 flag combinations × manager_id null/non-null
- [ ] `ApprovalService.managerApprove` — advances to hr or finalizes; rejects at wrong stage
- [ ] `ApprovalService.managerReject` — sets rejected + rejection_reason; requires rejection_reason
- [ ] `ApprovalService.hrApprove` — at hr_review and at escalated; respects escalated_to
- [ ] `ApprovalService.hrReject` — at hr_review and at escalated
- [ ] `ApprovalService.hrEscalate` — 422 on escalate-to-self; 422 on non-hr-stage
- [ ] `ApprovalService.cancel` — employee own, admin any, at pending/escalated/approved (admin only)
- [ ] `BalanceService.calculateForYear` — proration, used, pending, unlocked, unlock gate
- [ ] `BalanceService.daysInYear / daysInMonth / daysInIsoWeek` — correctness across year/month/week boundaries
- [ ] `RequestSubmissionService` — balance check, unlock, notice, overlap, holiday/workplan exclusion, per-month cap, per-week cap
- [ ] `VacationTypeService.delete` — 409 when pending requests reference the type
- [ ] `AttendanceTypeService.delete` — same
- [ ] Manager authorization — dynamic `reportingTo` resolution; inactive caller rejection
- [ ] Team-requests scope — reports reassigned away are excluded

---

## 6. Known gaps (tracked, not blocking)

- **M08 Holidays not shipped yet** — `HolidayLookupService` ships as a no-op in M07; M08 replaces it via module import when it ships.
- **docs/STATUS.md** shows M04 as `not-started` but the Employee model + EmployeeService exist. Non-blocking for M07; a doc-only PR should reconcile this.
