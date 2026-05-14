# Data Model: M020 — Employee Pages

Frontend-only module. No Prisma migrations. All shapes come from `@hrm/types`.

---

## Types Consumed (from `@hrm/types`)

### `EmployeeListResource`
Used in table rows. Lighter shape returned by `GET /admin/employees`.

| Field | Type | Notes |
|---|---|---|
| `id` | `string` (UUID) | Route param for detail/edit |
| `employee_id` | `string` | Display: `EMP-0001` |
| `name` | `string` | Full name |
| `email` | `string` | |
| `phone` | `string` | |
| `department` | `{ id, name }` | |
| `position` | `{ id, name }` | |
| `level` | `EmployeeLevel` | |
| `status` | `EmployeeStatus` | |
| `avatar` | `{ id, url } \| null` | 40px circle; initials fallback |
| `company_date_of_joining` | `string` (ISO date) | Formatted via `formatDate` |

### `EmployeeResource`
Used on detail page, edit form prefill. Full shape from `GET /admin/employees/:id`.

All fields from `EmployeeListResource` plus:

| Field | Type | Notes |
|---|---|---|
| `personal_email` | `string \| null` | |
| `business_phone` | `string \| null` | |
| `date_of_birth` | `string \| null` | ISO date |
| `gender` | `Gender` | `male \| female` |
| `marital_status` | `MaritalStatus \| null` | `single \| married \| divorced \| widowed` |
| `national_id` | `string \| null` | |
| `address` | `string \| null` | |
| `emergency_contact_name` | `string \| null` | |
| `emergency_contact_relation` | `string \| null` | |
| `emergency_contact_phone` | `string \| null` | |
| `manager` | `{ id, name, employee_id } \| null` | Reporting-to |
| `contract_type` | `ContractType` | |
| `social_insurance_status` | `SocialInsuranceStatus \| null` | |
| `social_insurance_number` | `string \| null` | |
| `avatar` | `FileResource \| null` | Full file resource in detail |

---

## Enums (actual values — use these, not spec examples)

```ts
enum EmployeeStatus   { Active='active', Inactive='inactive', Probation='probation', Suspended='suspended', Terminated='terminated' }
enum EmployeeLevel    { Internship='internship', Entry='entry', Junior='junior', Mid='mid', Senior='senior', Lead='lead', Manager='manager' }
enum ContractType     { Permanent='permanent', Fulltime='fulltime', Parttime='parttime', Freelance='freelance', CreditHours='credit_hours', Internship='internship' }
enum Gender           { Male='male', Female='female' }
enum MaritalStatus    { Single='single', Married='married', Divorced='divorced', Widowed='widowed' }
enum SocialInsuranceStatus { Enrolled='enrolled', NotEnrolled='not_enrolled', Pending='pending' }
```

---

## Form Shape (`EmployeeFormData`)

Local type derived from `CreateEmployeeSchema` / `UpdateEmployeeSchema` from `@hrm/dto`. The form uses `zodResolver(CreateEmployeeSchema)` in create mode and `zodResolver(UpdateEmployeeSchema)` in edit mode.

Key validations (from actual schema — not spec examples):
- `name`: required, min 1 char, max 255
- `email`: required, valid email, max 255
- `password`: required in create (min 8), absent in edit
- `phone`: required in create, optional in edit
- `department_id`: required UUID
- `position_id`: required UUID
- `company_date_of_joining`: required, valid date string
- `gender`: required enum `male | female`
- All other fields: optional with type-appropriate validation

---

## Query State (`EmployeeFilterState`)

```ts
interface EmployeeFilterState {
  search: string;
  department_id: string | undefined;
  status: EmployeeStatus | undefined;
  level: EmployeeLevel | undefined;
  page: number;
  per_page: number;        // 10 | 20 | 50
  sort_by: string;
  sort_order: 'asc' | 'desc';
}
```

Sourced from `EmployeeQuerySchema` in `@hrm/dto`. Query state lives in the list page via `useState`; passed down to `useEmployees` hook and into `DataTable` + `EmployeeFilters`.

---

## API Response Shapes

```ts
// List
ApiResponse<PaginatedResponse<EmployeeListResource>>
// { data: EmployeeListResource[], meta: PaginationMeta }

// Single
ApiResponse<EmployeeResource>

// Create / Update
ApiResponse<EmployeeResource>

// Import
ApiResponse<{ imported: number; failed: number; errors: { row: number; message: string }[] }>
```
