# M25 — Frontend Data Model

All shapes mirror M12 response envelopes. Types come from `@hrm/types/medical-record` with M25-local interfaces only for purely client-side concerns (filter state, computed stats, query keys).

---

## Imported types (from `@hrm/types`)

Verify exact export names at task time; the rough surface from `packages/types/src/medical-record.ts`:

```ts
export type InsuranceStatus = 'not_applicable' | 'pending' | 'done';
export type InsuranceRelation = 'self' | 'spouse' | 'child' | 'parent';

export interface MedicalRecordEmployee {
  id: string;
  name: string;
  employee_id: string;
}

export interface MedicalRecord {
  id: string;
  employee: MedicalRecordEmployee;
  insurance_status: InsuranceStatus;
  insurance_relation: InsuranceRelation;
  insurance_number: string | null;
  annual_cost: number;
  monthly_cost: number;
  activation_date: string | null;   // ISO date (YYYY-MM-DD)
  deactivation_date: string | null; // ISO date
  notes: string | null;
  created_at: string;               // ISO 8601
  updated_at: string;
}

export type MedicalRecordListResponse = PaginatedResponse<MedicalRecord>;
export type MedicalRecordDetailResponse = ApiResponse<MedicalRecord>;
export type MedicalRecordsByEmployeeResponse = ApiResponse<MedicalRecord[]>;

export interface CreateMedicalRecordPayload {
  employee_id: string;
  insurance_status: InsuranceStatus;
  insurance_relation: InsuranceRelation;
  insurance_number?: string;
  annual_cost: number;
  monthly_cost: number;
  activation_date?: string;
  deactivation_date?: string;
  notes?: string;
}

export type UpdateMedicalRecordPayload = Partial<Omit<CreateMedicalRecordPayload, 'employee_id'>>;
```

`PaginatedResponse<T>` and `ApiResponse<T>` come from `@hrm/types` (already used by M20–M24).

---

## Imported schemas (from `@hrm/dto`)

```ts
import {
  CreateMedicalRecordSchema,
  UpdateMedicalRecordSchema,
  MedicalRecordQuerySchema,
} from '@hrm/dto/medical-record';
```

Re-used by `MedicalRecordForm` (RHF `zodResolver`) and the API client query-string builder (`MedicalRecordQuerySchema.parse(...)`).

The cross-field rule `deactivation_date >= activation_date` lives inside `CreateMedicalRecordSchema.refine(...)` and `UpdateMedicalRecordSchema.refine(...)`. Both schemas inherit it from M12's DTO — verify at task time and surface the resulting field error via `setError('deactivation_date', ...)`.

---

## M25-local types

```ts
// apps/web/lib/api/dashboard/medical-records.ts (or co-located in hooks file)

export interface MedicalRecordFilterState {
  search?: string;
  insurance_status?: InsuranceStatus;
  insurance_relation?: InsuranceRelation;
  sort_by?: 'created_at' | 'annual_cost' | 'monthly_cost' | 'activation_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface MedicalRecordStats {
  total: number;
  done: number;
  pending: number;
  notApplicable: number;
  totalAnnualCost: number;
}

// Computed client-side from the unbounded `?limit=100` cache call (see research.md §2).
// Helper lives in `lib/helpers/computeMedicalRecordStats.ts`.
```

---

## Form state

`MedicalRecordForm` uses one of two Zod schemas depending on mode:

```ts
type FormMode = 'create' | 'edit';

const formSchema = mode === 'create'
  ? CreateMedicalRecordSchema
  : UpdateMedicalRecordSchema;

const form = useForm<z.infer<typeof formSchema>>({
  resolver: zodResolver(formSchema),
  defaultValues: mode === 'edit' && record
    ? {
        insurance_status: record.insurance_status,
        insurance_relation: record.insurance_relation,
        insurance_number: record.insurance_number ?? '',
        annual_cost: record.annual_cost,
        monthly_cost: record.monthly_cost,
        activation_date: record.activation_date ?? '',
        deactivation_date: record.deactivation_date ?? '',
        notes: record.notes ?? '',
      }
    : { insurance_status: 'not_applicable', insurance_relation: 'self', annual_cost: 0, monthly_cost: 0 },
});
```

**`employee_id` field** is in the create schema only — disabled (unmounted) in edit mode. The form passes `employee_id` from a separate `EmployeeSelect` controlled outside the schema for create, and never includes it in the update payload.

**Auto-calculate behavior** for `monthly_cost`:

- A side-effect on `annual_cost` change updates `monthly_cost` to `annual / 12` (rounded to 2 decimals) only when the user has not manually edited `monthly_cost` in the current form session (track with a `monthlyTouched` flag).
- The user can override by typing in the monthly field; subsequent annual changes no longer overwrite.

---

## TanStack Query keys

```ts
// apps/web/lib/hooks/dashboard/useMedicalRecords.ts

export const medicalRecordsKeys = {
  all: ['medical-records'] as const,
  lists: () => [...medicalRecordsKeys.all, 'list'] as const,
  list: (filters: MedicalRecordFilterState) => [...medicalRecordsKeys.lists(), filters] as const,
  stats: () => [...medicalRecordsKeys.all, 'stats'] as const,
  details: () => [...medicalRecordsKeys.all, 'detail'] as const,
  detail: (id: string) => [...medicalRecordsKeys.details(), id] as const,
  byEmployee: (employeeId: string) => [...medicalRecordsKeys.all, 'employee', employeeId] as const,
};
```

**Mutation invalidation strategy:**

| Mutation | Invalidate |
|---|---|
| `createMedicalRecord` | `medicalRecordsKeys.all` (lists + stats refresh) |
| `updateMedicalRecord(id)` | `medicalRecordsKeys.lists()`, `medicalRecordsKeys.stats()`, `medicalRecordsKeys.detail(id)`, `medicalRecordsKeys.byEmployee(record.employee.id)` |
| `deleteMedicalRecord` | `medicalRecordsKeys.all` |

---

## URL state ↔ filter mapping

The list page's `searchParams` map 1:1 to `MedicalRecordFilterState`:

```
/medical-insurance?search=ahmed&status=done&relation=self&sort_by=annual_cost&sort_order=desc&page=2
```

Server component reads `searchParams` and seeds the initial query; the client wrapper syncs subsequent state changes back to the URL via `router.replace(...)` from `@/i18n/navigation` (no full reload). Selecting a chip-row chip writes `?status=...`; clearing writes `?status=` removed. This makes the page's filtered state shareable and back-button-friendly.
