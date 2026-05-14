# Data Model — M030 Portal Requests & Balance

## Types (frontend only — no new DB tables)

### RequestListItem (in `lib/api/portal/leaves.ts`)

Used by both list and detail queries. Detail endpoint returns extra fields via `RequestDetailItem`.

```ts
export interface RequestListItem {
  id: string;
  type: 'vacation' | 'attendance';
  vacation_type_id: string | null;
  attendance_type_id: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'escalated';
  current_stage: string | null;
  reason: string;
  start_date: string | null;
  end_date: string | null;
  request_date: string | null;
  total_days: number | null;
  hours: number | null;
  created_at: string;
}
```

### RequestDetailItem (extend in `lib/api/portal/leaves.ts`)

```ts
export interface RequestDetailItem extends RequestListItem {
  vacation_type_name: string | null;
  attendance_type_name: string | null;
  start_time: string | null;
  end_time: string | null;
  rejection_reason: string | null;
  reviewed_by: string | null;     // reviewer name
  reviewed_at: string | null;     // ISO timestamp
  attachment_url: string | null;
}
```

### BalanceResource (in `lib/api/portal/leaves.ts`)

```ts
export interface BalanceResource {
  vacation_type_id: string;
  vacation_type_name: string;
  year: number;
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}
```

### From `@hrm/types`

```ts
// VacationTypeResource
interface VacationTypeResource {
  id: string;
  name: string;
  balance: number;
  is_paid: boolean;
  notice_days: number;
  unlock_after_months: number;
  max_days_per_month: number | null;
  max_days_per_week: number | null;
  requires_manager_approval: boolean;
  requires_hr_approval: boolean;
}

// AttendanceTypeUsageResource extends AttendanceTypeResource
interface AttendanceTypeUsageResource {
  id: string;
  name: string;
  has_limit: boolean;
  max_hours_per_month: number | null;
  max_requests_per_month: number | null;
  max_hours_per_request: number | null;
  requires_approval: boolean;
  monthly_requests_used: number;  // from usage embedded in list endpoint
  monthly_hours_used: number;     // from usage embedded in list endpoint
}
```

## Form Schema (in `RequestWizard.tsx`)

```ts
const WizardSchema = z.object({
  requestType: z.enum(['vacation', 'attendance']),
  vacationTypeId: z.string().optional(),
  attendanceTypeId: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  requestDate: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  reason: z.string().min(10).max(1000),
});
```

## Request Payload to API

### Vacation request
```ts
{
  type: 'vacation',
  vacation_type_id: string,
  start_date: string,   // YYYY-MM-DD
  end_date: string,     // YYYY-MM-DD
  reason: string,
  // attachments as FormData field (File[])
}
```

### Attendance request
```ts
{
  type: 'attendance',
  attendance_type_id: string,
  request_date: string,  // YYYY-MM-DD
  start_time: string,    // HH:mm
  end_time: string,      // HH:mm
  reason: string,
  // attachments as FormData field (File[])
}
```
