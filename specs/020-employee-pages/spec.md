# M20 — Employee Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M04
**Required by:** _(none)_

---

## Spec

The employee management pages for the HR Dashboard. HR admins can list, search, filter, create, view, and edit employees. The employee detail page has a tabbed layout showing Profile, Attendance, Requests, Assets, Documents, and Medical information. Bulk import is supported via an Excel/CSV upload dialog. All data comes from the NestJS admin API endpoints built in M04.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`). The backend is NestJS at `/api/v1/`.

---

## Scope (In/Out)

### In scope

- Employee list page with TanStack Table (search by name/ID, filter by department/status/level, sort, server-side pagination)
- Employee create form (React Hook Form + Zod validation, multi-section layout)
- Employee detail page with 6 tabs (Profile, Attendance, Requests, Assets, Documents, Medical)
- Employee edit form (prefilled from existing data, same form component as create)
- Bulk import dialog (Excel/CSV file upload with progress and result summary)
- EmployeeCard header component for detail page
- API client functions for all employee endpoints
- TanStack Query hooks for queries and mutations with cache invalidation
- Translation keys for all employee-related UI text in both `en.json` and `ar.json`

### Out of scope

- Backend API endpoints (built in M04)
- Department/position CRUD pages (part of settings module M27)
- Employee portal self-service profile (M31)
- Org chart visualization (future)
- Employee onboarding/offboarding workflows (future)

---

## Routes

| Route | Page | Description |
|---|---|---|
| `/[locale]/employees` | Employee List | Paginated table with search, filters, sorting |
| `/[locale]/employees/new` | Create Employee | Multi-section form for new employee |
| `/[locale]/employees/[id]` | Employee Detail | Header card + 6-tab content area |
| `/[locale]/employees/[id]/edit` | Edit Employee | Prefilled form for updating employee |

---

## Key Components

### EmployeeTable (`components/dashboard/employees/EmployeeTable.tsx`)

TanStack Table displaying employee list with server-side operations.

**Columns:**
- Avatar (40px circle, initials fallback)
- Name (full name, clickable → navigates to detail)
- Employee ID (`EMP-0001` format)
- Department (name)
- Position (name)
- Status (`StatusBadge`: active/inactive/probation/suspended/terminated)
- Joining Date (formatted via `Intl.DateTimeFormat`)
- Actions (dropdown: View, Edit, Deactivate/Activate, Delete)

**Toolbar:**
- `SearchInput` — debounced search by name or employee ID
- Department filter — `Select` dropdown populated from `/api/v1/admin/departments`
- Status filter — `Select` dropdown (All, Active, Inactive, Probation, Suspended, Terminated)
- Level filter — `Select` dropdown (All, Junior, Mid, Senior, Lead, Manager)
- "Add Employee" button (primary) → navigates to `/employees/new`
- "Import" button (outline) → opens `EmployeeImportDialog`

**Behavior:**
- Server-side pagination via `pageIndex` and `pageSize` query params
- Sortable columns: Name, Department, Joining Date
- Row click navigates to employee detail page
- Empty state shows `EmptyState` component with "No employees found" message

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `Avatar`, `AvatarImage`, `AvatarFallback`

### EmployeeForm (`components/dashboard/employees/EmployeeForm.tsx`)

Multi-section form used for both create and edit flows.

**Props:**
- `defaultValues?: Partial<EmployeeFormData>` — prefill for edit mode
- `onSubmit: (data: EmployeeFormData) => void`
- `isLoading?: boolean` — disables submit button during mutation

**Sections:**
1. **Personal Information:** first_name*, last_name*, email*, phone, national_id, date_of_birth (date picker), gender (select: male/female), marital_status (select: single/married/divorced/widowed)
   - _Edit mode only_: avatar upload field (image file input, circle preview, replaces existing avatar)
2. **Employment Information:** department_id* (searchable select), position_id* (searchable select), level (select: junior/mid/senior/lead/manager), contract_type (select: full_time/part_time/contract/intern), joining_date* (date picker), reporting_to (searchable employee select), social_insurance_number
3. **Contact Information:** personal_email, address (textarea), city, country (select)
4. **Emergency Contact:** emergency_contact_name, emergency_contact_phone, emergency_contact_relation

**Zod Schema Validation:**
- `first_name`: required, min 2 chars
- `last_name`: required, min 2 chars
- `email`: required, valid email format
- `department_id`: required
- `position_id`: required
- `joining_date`: required, valid date
- `phone`: optional, valid phone format when provided
- All other fields: optional with type-appropriate validation

**shadcn/ui used:** `Input`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `Button`, `Label`, `Textarea`, `Calendar`, `Popover`, `PopoverTrigger`, `PopoverContent`, `Card`, `CardHeader`, `CardTitle`, `CardContent`, `Command`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`

### EmployeeCard (`components/dashboard/employees/EmployeeCard.tsx`)

Header card displayed at the top of the employee detail page.

**Props:**
- `employee: Employee` — full employee object

**Display:**
- Avatar (64px, with initials fallback)
- Full name + employee ID badge
- Department and position
- Status badge (active/inactive/probation/suspended/terminated)
- Contact: email, phone
- Joining date
- Action buttons: "Edit" (outline) → navigates to edit page, "Deactivate"/"Activate" (destructive/default) → confirm dialog → optimistic status update (roll back on API error)

**shadcn/ui used:** `Card`, `CardContent`, `Avatar`, `AvatarImage`, `AvatarFallback`, `Badge`, `Button`

### EmployeeDetailTabs (`components/dashboard/employees/EmployeeDetailTabs.tsx`)

Tab navigation below the `EmployeeCard` on the detail page.

**Tabs:**
1. **Profile** — read-only display of all employee fields in a grid layout
2. **Attendance** — embedded `AttendanceTable` filtered to this employee (reuses M21 component)
3. **Requests** — embedded `RequestsTable` filtered to this employee (reuses M22 component)
4. **Assets** — list of assets assigned to this employee (reuses M24 component)
5. **Documents** — list of documents for this employee (reuses M24 component)
6. **Medical** — medical insurance info for this employee (reuses M25 component)

Note: Tabs 2-6 render placeholder content initially. When M21, M22, M24, M25 are implemented, the tab content is replaced with actual embedded components.

**shadcn/ui used:** `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`

### EmployeeImportDialog (`components/dashboard/employees/EmployeeImportDialog.tsx`)

Modal dialog for bulk employee import.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`

**Behavior:**
- File drop zone accepting `.xlsx` and `.csv` files
- "Download Template" button to download a sample Excel template
- Upload progress indicator (progress bar during upload)
- Result summary: success count, error count, list of row-level errors
- On network error or server 500: show error message + "Retry" button — retries with the same file without requiring re-selection
- Close button resets state

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `Button`, `Progress`

### EmployeeFilters (`components/dashboard/employees/EmployeeFilters.tsx`)

Filter bar component wrapping the department, status, and level select dropdowns.

**Props:**
- `filters: EmployeeFilterState`
- `onFilterChange: (filters: EmployeeFilterState) => void`
- `departments: Department[]` — department options
- `isLoading?: boolean`

**shadcn/ui used:** `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`

---

## API Consumption (endpoints used)

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/employees` | `useEmployees` | List with pagination, search (`?search=`), filter (`?department_id=`, `?status=`, `?level=`), sort (`?sort_by=`, `?sort_order=`) |
| `POST` | `/api/v1/admin/employees` | `useCreateEmployee` | Create new employee |
| `GET` | `/api/v1/admin/employees/:id` | `useEmployee` | Get full employee detail |
| `PUT` | `/api/v1/admin/employees/:id` | `useUpdateEmployee` | Update employee |
| `DELETE` | `/api/v1/admin/employees/:id` | `useDeleteEmployee` | Soft-delete employee |
| `POST` | `/api/v1/admin/employees/import` | `useImportEmployees` | Bulk import via Excel/CSV (multipart/form-data) |
| `GET` | `/api/v1/admin/employees/import/template` | Download link | Download import template file |
| `GET` | `/api/v1/admin/departments` | `useDepartments` | List departments for filter/select |
| `GET` | `/api/v1/admin/positions` | `usePositions` | List positions for filter/select |

### Expected API Response Shape

```json
{
  "data": {
    "id": "uuid",
    "employee_id": "EMP-0001",
    "first_name": "Ahmed",
    "last_name": "Hassan",
    "name": "Ahmed Hassan",
    "email": "ahmed@company.com",
    "phone": "+966501234567",
    "department": { "id": "uuid", "name": "Engineering" },
    "position": { "id": "uuid", "name": "Senior Developer" },
    "level": "senior",
    "status": "active",
    "contract_type": "full_time",
    "joining_date": "2024-01-15",
    "reporting_to": { "id": "uuid", "name": "Sara Ali" },
    "avatar_url": "https://...",
    "created_at": "2024-01-15T10:00:00Z"
  },
  "message": "Employee retrieved successfully"
}
```

---

## Hooks (`lib/hooks/dashboard/useEmployees.ts`)

```ts
export function useEmployees(filters: EmployeeFilters) {
  return useQuery({
    queryKey: ['employees', filters],
    queryFn: () => employeesApi.list(filters),
  })
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ['employees', id],
    queryFn: () => employeesApi.get(id),
    enabled: !!id,
  })
}

export function useCreateEmployee() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: employeesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  })
}

export function useUpdateEmployee(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateEmployeePayload) => employeesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] })
      queryClient.invalidateQueries({ queryKey: ['employees', id] })
    },
  })
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: employeesApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  })
}

export function useImportEmployees() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: employeesApi.import,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  })
}
```

---

## Files to Create

```
app/[locale]/(dashboard)/employees/
├── page.tsx                              # Employee list page
├── new/
│   └── page.tsx                          # Create employee page
└── [id]/
    ├── page.tsx                          # Employee detail page (tabbed)
    └── edit/
        └── page.tsx                      # Edit employee page

components/dashboard/employees/
├── EmployeeTable.tsx                     # TanStack Table with search/filter/sort
├── EmployeeForm.tsx                      # React Hook Form for create/edit
├── EmployeeCard.tsx                      # Header card on detail page
├── EmployeeDetailTabs.tsx               # Tab navigation for detail page
├── EmployeeFilters.tsx                   # Filter bar (department, status, level)
└── EmployeeImportDialog.tsx              # Bulk import modal

lib/api/dashboard/employees.ts            # API client functions
lib/hooks/dashboard/useEmployees.ts       # TanStack Query hooks
```

---

## Acceptance Criteria

- [ ] Employee list page loads with server-side paginated data from `/api/v1/admin/employees`
- [ ] Search by name or employee ID filters the list with 300ms debounce
- [ ] Department filter dropdown is populated from `/api/v1/admin/departments`
- [ ] Status filter (All/Active/Inactive/Probation/Suspended/Terminated) narrows results
- [ ] Level filter (All/Junior/Mid/Senior/Lead/Manager) narrows results
- [ ] Sorting by Name, Department, and Joining Date toggles asc/desc correctly
- [ ] Pagination controls navigate between pages and allow page size change (10/20/50)
- [ ] "Add Employee" button navigates to `/employees/new`
- [ ] Create form validates all required fields via Zod and shows inline field errors
- [ ] Department and position selects are searchable (Command/Combobox pattern)
- [ ] Reporting-to field is a searchable employee select
- [ ] Successful create redirects to the new employee's detail page with success toast
- [ ] Employee detail page renders `EmployeeCard` header with avatar, name, ID, status
- [ ] Detail page shows 6 tabs: Profile, Attendance, Requests, Assets, Documents, Medical
- [ ] Profile tab displays all employee fields in a read-only grid layout
- [ ] Edit form is prefilled with existing employee data from API
- [ ] Successful edit shows success toast and refreshes the detail data
- [ ] Delete action shows `ConfirmDialog` with destructive variant before executing
- [ ] Activate/Deactivate applies optimistic update immediately; rolls back with error toast if API fails
- [ ] If departments or positions API fails on form load, an inline error + "Retry" button appears inside that select; rest of form remains usable
- [ ] Bulk import dialog accepts `.xlsx` and `.csv` files only
- [ ] Import shows progress bar during upload and result summary on completion
- [ ] Import dialog shows "Retry" button on network/server failure — retries same file without re-selection
- [ ] "Download Template" button triggers template file download
- [ ] Row click in table navigates to employee detail page
- [ ] Empty state displays when no employees match search/filter criteria
- [ ] All loading states use skeleton loaders (table rows, form fields, detail card) — no spinner overlays
- [ ] Edit form includes avatar upload field; create form does not
- [ ] Avatar upload shows a circle preview and replaces the existing avatar on save
- [ ] All text strings come from `next-intl` translations (en.json and ar.json)
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`/`pl-`/`pr-`)
- [ ] RTL layout works correctly for Arabic locale — table, form, card all mirror
- [ ] Navigating to `/ar/employees` renders all UI text in Arabic (column headers, status labels, action buttons, tab names, form labels, toasts)
- [ ] Mobile responsive at 375px width — table scrolls horizontally, form stacks vertically

---

## Implementation Notes

- Employee IDs are UUIDs from the NestJS backend, not numeric — all route params and API calls use `string` type for IDs.
- The `EmployeeForm` should use `useForm` with `zodResolver` and `mode: 'onBlur'` for validation on field blur.
- If the departments or positions API fails on form load, show an inline error message with a "Retry" button inside that select field — the rest of the form remains interactive.
- Searchable selects (department, position, reporting-to) should use the shadcn `Command` component inside a `Popover` for the combobox pattern.
- The detail page tabs 2-6 (Attendance, Requests, Assets, Documents, Medical) initially render placeholder "Coming soon" content. They are replaced with actual embedded components as M21, M22, M24, M25 are implemented.
- For the import dialog, use `FormData` with the file and send without `Content-Type` header (let the browser set `multipart/form-data` boundary).
- Toast notifications should use a toast library (e.g., `sonner`) — add `pnpm add sonner` and set up the `Toaster` component in the dashboard layout.

---

## Clarifications

### Session 2026-04-30

- Q: What loading UI pattern should be used across list, form, and detail pages? → A: Skeleton loaders (rows in table, field placeholders in form, card placeholder on detail page)
- Q: Does the create/edit form include avatar upload? → A: Edit only — avatar upload appears in the edit form (not create); create form has no avatar field
- Q: On bulk import network/server failure, can the user retry without re-selecting the file? → A: Yes — show a "Retry" button that resubmits the same file; do not reset the dialog
- Q: Should activate/deactivate status change update the UI immediately or wait for API confirmation? → A: Optimistic update — reflect new status immediately, roll back on API error
- Q: When departments/positions API fails to load on create/edit form, what should happen? → A: Inline error with "Retry" button inside the failed select — rest of form remains usable

---

## Log

| Date | Event | Notes |
|---|---|---|
