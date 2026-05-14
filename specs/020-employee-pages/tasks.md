# Tasks: M020 — Employee Pages

**Branch**: `feat/m020-employee-pages`
**Spec**: `specs/020-employee-pages/spec.md`
**Plan**: `specs/020-employee-pages/plan.md`
**Data Model**: `specs/020-employee-pages/data-model.md`

**Tests**: Not requested — frontend UI module, no service-layer tests required.

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Parallelizable (different files, no blocking dependency)
- **[Story]**: User story label (US1–US5)
- File paths are absolute from monorepo root

---

## User Stories

| ID | Story | Priority |
|---|---|---|
| US1 | Browse, search, filter, sort, paginate, delete, and deactivate employees | P1 |
| US2 | Create a new employee | P2 |
| US3 | View employee detail (tabbed layout) | P3 |
| US4 | Edit an employee (with avatar upload) | P4 |
| US5 | Bulk import employees from Excel/CSV | P5 |

---

## Phase 1: Setup

**Purpose**: Install missing dependency and add i18n namespace to both language files.

- [ ] T001 Add shadcn `progress` component by running `pnpm dlx shadcn add progress` in `apps/web/` — creates `apps/web/components/ui/progress.tsx`
- [ ] T002 Add `employees` namespace to `apps/web/messages/en.json` with the full key set below:
  ```json
  "employees": {
    "title": "Employees",
    "subtitle": "Manage your organization's employees",
    "add_employee": "Add Employee",
    "import": "Import",
    "search_placeholder": "Search by name or employee ID...",
    "filter_all_departments": "All Departments",
    "filter_all_statuses": "All Statuses",
    "filter_all_levels": "All Levels",
    "no_employees": "No employees found",
    "columns": {
      "employee_id": "Employee ID",
      "name": "Name",
      "department": "Department",
      "position": "Position",
      "status": "Status",
      "joining_date": "Joining Date",
      "actions": "Actions"
    },
    "actions": {
      "view": "View",
      "edit": "Edit",
      "activate": "Activate",
      "deactivate": "Deactivate",
      "delete": "Delete",
      "more": "More actions"
    },
    "status": {
      "active": "Active",
      "inactive": "Inactive",
      "probation": "Probation",
      "suspended": "Suspended",
      "terminated": "Terminated"
    },
    "level": {
      "internship": "Internship",
      "entry": "Entry",
      "junior": "Junior",
      "mid": "Mid",
      "senior": "Senior",
      "lead": "Lead",
      "manager": "Manager"
    },
    "contract_type": {
      "permanent": "Permanent",
      "fulltime": "Full-time",
      "parttime": "Part-time",
      "freelance": "Freelance",
      "credit_hours": "Credit Hours",
      "internship": "Internship"
    },
    "gender": { "male": "Male", "female": "Female" },
    "marital_status": {
      "single": "Single",
      "married": "Married",
      "divorced": "Divorced",
      "widowed": "Widowed"
    },
    "social_insurance_status": {
      "enrolled": "Enrolled",
      "not_enrolled": "Not Enrolled",
      "pending": "Pending"
    },
    "create": {
      "title": "Add New Employee",
      "subtitle": "Fill in the employee information",
      "submit": "Create Employee",
      "success": "Employee created successfully",
      "error": "Failed to create employee"
    },
    "edit": {
      "title": "Edit Employee",
      "subtitle": "Update the employee information",
      "submit": "Save Changes",
      "success": "Employee updated successfully",
      "error": "Failed to update employee"
    },
    "delete": {
      "confirm_title": "Delete Employee",
      "confirm_description": "Are you sure you want to delete this employee? This action cannot be undone.",
      "success": "Employee deleted",
      "error": "Failed to delete employee"
    },
    "deactivate": {
      "confirm_title": "Deactivate Employee",
      "confirm_description": "This employee will no longer be able to log in.",
      "success": "Employee deactivated",
      "error": "Failed to deactivate employee"
    },
    "activate": {
      "confirm_title": "Activate Employee",
      "confirm_description": "This employee will be able to log in again.",
      "success": "Employee activated",
      "error": "Failed to activate employee"
    },
    "avatar": {
      "upload": "Upload Photo",
      "change": "Change Photo",
      "uploading": "Uploading...",
      "error": "Failed to upload photo"
    },
    "form": {
      "sections": {
        "personal": "Personal Information",
        "employment": "Employment Information",
        "contact": "Contact Information",
        "emergency": "Emergency Contact"
      },
      "fields": {
        "name": "Full Name",
        "email": "Work Email",
        "password": "Password",
        "phone": "Phone Number",
        "personal_email": "Personal Email",
        "business_phone": "Business Phone",
        "national_id": "National ID",
        "date_of_birth": "Date of Birth",
        "gender": "Gender",
        "marital_status": "Marital Status",
        "department": "Department",
        "position": "Position",
        "level": "Level",
        "contract_type": "Contract Type",
        "joining_date": "Joining Date",
        "reporting_to": "Reporting To",
        "social_insurance_status": "Social Insurance Status",
        "social_insurance_number": "Social Insurance Number",
        "address": "Address",
        "emergency_contact_name": "Contact Name",
        "emergency_contact_phone": "Contact Phone",
        "emergency_contact_relation": "Relationship"
      },
      "placeholders": {
        "select_department": "Select department...",
        "select_position": "Select position...",
        "select_employee": "Select employee...",
        "search": "Search...",
        "no_results": "No results found",
        "loading": "Loading...",
        "error_retry": "Failed to load. Retry"
      }
    },
    "detail": {
      "employee_id": "Employee ID",
      "department": "Department",
      "position": "Position",
      "joining_date": "Joining Date",
      "tabs": {
        "profile": "Profile",
        "attendance": "Attendance",
        "requests": "Requests",
        "assets": "Assets",
        "documents": "Documents",
        "medical": "Medical"
      },
      "coming_soon": "Coming soon"
    },
    "import_dialog": {
      "title": "Import Employees",
      "description": "Upload an Excel or CSV file to bulk import employees.",
      "drop_zone": "Drop file here or click to browse",
      "accepted_formats": "Accepted: .xlsx, .csv",
      "download_template": "Download Template",
      "upload": "Upload",
      "retry": "Retry",
      "uploading": "Uploading...",
      "success": "{count} employees imported successfully",
      "failed": "{count} rows failed",
      "errors_title": "Import Errors",
      "row": "Row {row}",
      "done": "Done"
    }
  }
  ```

- [ ] T003 [P] Add matching `employees` namespace to `apps/web/messages/ar.json` with the same key set, fully translated to Arabic:
  ```json
  "employees": {
    "title": "الموظفون",
    "subtitle": "إدارة موظفي المؤسسة",
    "add_employee": "إضافة موظف",
    "import": "استيراد",
    "search_placeholder": "البحث بالاسم أو رقم الموظف...",
    "filter_all_departments": "جميع الأقسام",
    "filter_all_statuses": "جميع الحالات",
    "filter_all_levels": "جميع المستويات",
    "no_employees": "لا يوجد موظفون",
    "columns": {
      "employee_id": "رقم الموظف",
      "name": "الاسم",
      "department": "القسم",
      "position": "المنصب",
      "status": "الحالة",
      "joining_date": "تاريخ الانضمام",
      "actions": "الإجراءات"
    },
    "actions": {
      "view": "عرض",
      "edit": "تعديل",
      "activate": "تفعيل",
      "deactivate": "إيقاف",
      "delete": "حذف",
      "more": "المزيد من الإجراءات"
    },
    "status": {
      "active": "نشط",
      "inactive": "غير نشط",
      "probation": "قيد التجربة",
      "suspended": "موقوف",
      "terminated": "منتهي"
    },
    "level": {
      "internship": "تدريب",
      "entry": "مبتدئ",
      "junior": "مساعد",
      "mid": "متوسط",
      "senior": "أول",
      "lead": "قائد",
      "manager": "مدير"
    },
    "contract_type": {
      "permanent": "دائم",
      "fulltime": "دوام كامل",
      "parttime": "دوام جزئي",
      "freelance": "مستقل",
      "credit_hours": "ساعات معتمدة",
      "internship": "تدريب"
    },
    "gender": { "male": "ذكر", "female": "أنثى" },
    "marital_status": {
      "single": "أعزب",
      "married": "متزوج",
      "divorced": "مطلق",
      "widowed": "أرمل"
    },
    "social_insurance_status": {
      "enrolled": "مسجل",
      "not_enrolled": "غير مسجل",
      "pending": "قيد الانتظار"
    },
    "create": {
      "title": "إضافة موظف جديد",
      "subtitle": "أدخل بيانات الموظف",
      "submit": "إنشاء الموظف",
      "success": "تم إنشاء الموظف بنجاح",
      "error": "فشل إنشاء الموظف"
    },
    "edit": {
      "title": "تعديل الموظف",
      "subtitle": "تحديث بيانات الموظف",
      "submit": "حفظ التغييرات",
      "success": "تم تحديث الموظف بنجاح",
      "error": "فشل تحديث الموظف"
    },
    "delete": {
      "confirm_title": "حذف الموظف",
      "confirm_description": "هل أنت متأكد من حذف هذا الموظف؟ لا يمكن التراجع عن هذا الإجراء.",
      "success": "تم حذف الموظف",
      "error": "فشل حذف الموظف"
    },
    "deactivate": {
      "confirm_title": "إيقاف الموظف",
      "confirm_description": "لن يتمكن هذا الموظف من تسجيل الدخول بعد الآن.",
      "success": "تم إيقاف الموظف",
      "error": "فشل إيقاف الموظف"
    },
    "activate": {
      "confirm_title": "تفعيل الموظف",
      "confirm_description": "سيتمكن هذا الموظف من تسجيل الدخول مجدداً.",
      "success": "تم تفعيل الموظف",
      "error": "فشل تفعيل الموظف"
    },
    "avatar": {
      "upload": "رفع صورة",
      "change": "تغيير الصورة",
      "uploading": "جار الرفع...",
      "error": "فشل رفع الصورة"
    },
    "form": {
      "sections": {
        "personal": "المعلومات الشخصية",
        "employment": "معلومات التوظيف",
        "contact": "معلومات الاتصال",
        "emergency": "جهة الاتصال الطارئة"
      },
      "fields": {
        "name": "الاسم الكامل",
        "email": "البريد الإلكتروني للعمل",
        "password": "كلمة المرور",
        "phone": "رقم الهاتف",
        "personal_email": "البريد الإلكتروني الشخصي",
        "business_phone": "هاتف العمل",
        "national_id": "رقم الهوية الوطنية",
        "date_of_birth": "تاريخ الميلاد",
        "gender": "الجنس",
        "marital_status": "الحالة الاجتماعية",
        "department": "القسم",
        "position": "المنصب",
        "level": "المستوى",
        "contract_type": "نوع العقد",
        "joining_date": "تاريخ الانضمام",
        "reporting_to": "يرفع تقريره إلى",
        "social_insurance_status": "حالة التأمين الاجتماعي",
        "social_insurance_number": "رقم التأمين الاجتماعي",
        "address": "العنوان",
        "emergency_contact_name": "اسم جهة الاتصال",
        "emergency_contact_phone": "هاتف جهة الاتصال",
        "emergency_contact_relation": "صلة القرابة"
      },
      "placeholders": {
        "select_department": "اختر القسم...",
        "select_position": "اختر المنصب...",
        "select_employee": "اختر الموظف...",
        "search": "بحث...",
        "no_results": "لا توجد نتائج",
        "loading": "جار التحميل...",
        "error_retry": "فشل التحميل. إعادة المحاولة"
      }
    },
    "detail": {
      "employee_id": "رقم الموظف",
      "department": "القسم",
      "position": "المنصب",
      "joining_date": "تاريخ الانضمام",
      "tabs": {
        "profile": "الملف الشخصي",
        "attendance": "الحضور",
        "requests": "الطلبات",
        "assets": "الأصول",
        "documents": "المستندات",
        "medical": "الطبي"
      },
      "coming_soon": "قريباً"
    },
    "import_dialog": {
      "title": "استيراد الموظفين",
      "description": "ارفع ملف Excel أو CSV لاستيراد الموظفين بشكل جماعي.",
      "drop_zone": "أفلت الملف هنا أو اضغط للتصفح",
      "accepted_formats": "الصيغ المقبولة: .xlsx، .csv",
      "download_template": "تحميل النموذج",
      "upload": "رفع",
      "retry": "إعادة المحاولة",
      "uploading": "جار الرفع...",
      "success": "تم استيراد {count} موظف بنجاح",
      "failed": "فشل {count} صف",
      "errors_title": "أخطاء الاستيراد",
      "row": "الصف {row}",
      "done": "تم"
    }
  }
  ```

**Checkpoint**: `progress.tsx` installed, both message files updated with identical key sets.

---

## Phase 2: Foundational — API Client & Hooks

**Purpose**: All API functions and TanStack Query hooks. Every user story depends on these.

**⚠️ CRITICAL**: No user story work can begin until T004 and T005 are complete.

- [ ] T004 Create `apps/web/lib/api/dashboard/employees.ts` with these exported functions (use `apiFetch` from `@/lib/api/client`, use `URLSearchParams` for query params, unwrap `ApiResponse` envelope at this layer):
  - `listEmployees(filters: EmployeeQueryDto): Promise<PaginatedResponse<EmployeeListResource>>`
  - `getEmployee(id: string): Promise<EmployeeResource>`
  - `createEmployee(data: CreateEmployeeDto): Promise<EmployeeResource>`
  - `updateEmployee(id: string, data: UpdateEmployeeDto): Promise<EmployeeResource>`
  - `deleteEmployee(id: string): Promise<void>`
  - `uploadAvatar(id: string, file: File): Promise<EmployeeResource>` — multipart/form-data, omit `Content-Type` header
  - `importEmployees(file: File): Promise<{ imported: number; failed: number; errors: { row: number; message: string }[] }>` — multipart/form-data
  - `downloadImportTemplate(): string` — returns the URL string (`${API_BASE}/admin/employees/import/template`) for an `<a href>` download
  - `listDepartments(): Promise<{ id: string; name: string }[]>`
  - `listPositions(): Promise<{ id: string; name: string }[]>`
  - `listEmployeesSelect(): Promise<{ id: string; name: string; employee_id: string }[]>` — calls `GET /admin/employees?per_page=200` and returns the minimal shape for the reporting-to select

- [ ] T005 Create `apps/web/lib/hooks/dashboard/useEmployees.ts` with these hooks (import from `@tanstack/react-query`, import API functions from `@/lib/api/dashboard/employees`, import types from `@hrm/types` and `@hrm/dto`, use `useUIStore` from `@/stores/ui` for toasts — never import `toast` from `sonner` directly):
  - `useEmployees(filters)` — `queryKey: ['employees', filters]`
  - `useEmployee(id)` — `queryKey: ['employees', id]`, `enabled: !!id`
  - `useDepartments()` — `queryKey: ['departments']`, `staleTime: 5 * 60 * 1000`
  - `usePositions()` — `queryKey: ['positions']`, `staleTime: 5 * 60 * 1000`
  - `useEmployeesSelect()` — `queryKey: ['employees-select']`, `staleTime: 2 * 60 * 1000`
  - `useCreateEmployee()` — `onSuccess`: invalidate `['employees']`, push success toast
  - `useUpdateEmployee(id)` — `onMutate` for optimistic status update (snapshot + cancel + update cache), `onError` rollback, `onSettled` invalidate `['employees', id]` and `['employees']`
  - `useDeleteEmployee()` — `onSuccess`: invalidate `['employees']`, push success toast
  - `useUploadAvatar(id)` — `onSuccess`: invalidate `['employees', id]`, push success toast
  - `useImportEmployees()` — `onSuccess`: invalidate `['employees']`

**Checkpoint**: API layer complete — all user story hooks available.

---

## Phase 3: US1 — Employee List (P1) 🎯 MVP

**Goal**: HR Admin can browse all employees in a searchable, filterable, sortable, paginated table. Can also delete or deactivate any employee from the table row actions.

**Independent Test**: Navigate to `/en/employees`. Table renders with skeleton rows while loading. After load, employees appear with correct columns. Searching by name filters results. Department/status/level dropdowns narrow results. Clicking column headers toggles sort. Pagination controls work. Row action dropdown shows View/Edit/Deactivate/Delete. Delete shows `ConfirmDialog`. Deactivate shows `ConfirmDialog` with optimistic status update.

- [ ] T006 [P] [US1] Create `apps/web/components/dashboard/employees/EmployeeFilters.tsx` — `'use client'` component; props: `filters: { department_id?: string; status?: EmployeeStatus; level?: EmployeeLevel }`, `onFilterChange`, `departments: { id: string; name: string }[]`, `isDepartmentsLoading?: boolean`, `isDepartmentsError?: boolean`, `onDepartmentsRetry?: () => void`; renders three `Select` dropdowns (department from prop, status from `EmployeeStatus` enum, level from `EmployeeLevel` enum); all labels from `useTranslations('employees')`; all Tailwind classes use logical properties only; department select shows inline error + retry link when `isDepartmentsError` is true

- [ ] T007 [P] [US1] Create `apps/web/components/dashboard/employees/EmployeeImportDialog.tsx` — `'use client'` component; props: `open: boolean`, `onOpenChange: (open: boolean) => void`; internal state: `file: File | null`, `status: 'idle' | 'uploading' | 'success' | 'error'`, `result`; renders `Dialog` with: (1) file drop zone (`<input type="file" accept=".xlsx,.csv">` styled as a drop target, shows file name after selection), (2) "Download Template" `<a>` using `downloadImportTemplate()` URL, (3) `Progress` component (from `components/ui/progress.tsx`) shown during upload, (4) result summary (success count + failed count + scrollable error list per row), (5) footer: "Upload" button calls `useImportEmployees`, on API error sets `status='error'` and keeps `file` in state; "Retry" button (shown on error) resubmits same file; "Done"/"Cancel" button resets state; all strings from `useTranslations('employees').import_dialog`; close resets all state

- [ ] T008 [US1] Create `apps/web/components/dashboard/employees/EmployeeTable.tsx` — `'use client'` component; uses `DataTable` from `@/components/shared/DataTable`, `SearchInput` from `@/components/shared/SearchInput`, `Pagination` from `@/components/shared/Pagination`, `StatusBadge` from `@/components/shared/StatusBadge`, `ConfirmDialog` from `@/components/shared/ConfirmDialog`, `EmployeeFilters`, `EmployeeImportDialog`; state: `filters` (search, department_id, status, level, page, per_page=10, sort_by, sort_order), `importOpen`, `deleteTarget: string | null`, `deactivateTarget: string | null`; data from `useEmployees(filters)`, `useDepartments()`, `useDeleteEmployee()`, `useUpdateEmployee(id)`;  columns: Avatar (40px `Avatar` with initials fallback), Name, Employee ID, Department, Position, Status (`StatusBadge`), Joining Date (`formatDate`), Actions (`DropdownMenu` with View/Edit/Deactivate|Activate/Delete); each `TableRow` gets `onClick={() => router.push(`/employees/${row.original.id}`)}` and `className="cursor-pointer"` — the entire row is clickable; the Actions column cell must call `e.stopPropagation()` on its trigger to prevent row navigation firing when the dropdown opens; toolbar: `SearchInput` (300ms debounce already built-in), `EmployeeFilters`, "Add Employee" `Button` → `Link` to `/employees/new`, "Import" `Button` → `setImportOpen(true)`; `ConfirmDialog` for delete (destructive variant); `ConfirmDialog` for deactivate/activate; delete mutation calls `useDeleteEmployee`; deactivate/activate calls `useUpdateEmployee` with optimistic update (handled in hook's `onMutate`); all labels from `useTranslations('employees')`; logical CSS only

- [ ] T009 [US1] Create `apps/web/app/[locale]/(dashboard)/employees/page.tsx` — server component; imports `getTranslations` and `getLocale` from `next-intl/server`; exports `metadata` with translated title; renders `<EmployeeTable />` wrapped in a `<div>` with page heading (`<h1>` using `t('employees.title')`); `EmployeeTable` is `'use client'` so page stays server-side

**Checkpoint**: Navigate to `/en/employees` and verify the full list experience end-to-end including delete and deactivate flows.

---

## Phase 4: US2 — Create Employee (P2)

**Goal**: HR Admin can create a new employee via a validated multi-section form.

**Independent Test**: Click "Add Employee" on the list page. Multi-section form renders with 4 sections. Required field validation fires on blur. Department and position selects are searchable comboboxes. Joining date uses a date picker. Submit calls `POST /admin/employees`. On success, toast appears and browser navigates to the new employee's detail page. If API returns 422, field errors are shown inline.

- [ ] T010 [US2] Create `apps/web/components/dashboard/employees/EmployeeForm.tsx` — `'use client'` component; props: `defaultValues?: Partial<EmployeeFormData>` (when provided, form is in edit mode), `onSubmit: (data: EmployeeFormData) => void`, `isLoading?: boolean`; uses `useForm` with `zodResolver(CreateEmployeeSchema)` in create mode or `zodResolver(UpdateEmployeeSchema)` in edit mode (detect by `!!defaultValues`), `mode: 'onBlur'`; section 1 — Personal Information: `name`* (Input), `email`* (Input), `password`* (Input type=password, create mode only), `phone`* (Input), `personal_email` (Input), `business_phone` (Input), `national_id` (Input), `date_of_birth` (Calendar+Popover date picker), `gender`* (Select with `employees.gender` keys), `marital_status` (Select with `employees.marital_status` keys); **edit mode only**: avatar upload input (circle preview, `<input type="file" accept="image/*">`); section 2 — Employment Information: `department_id`* (Command+Popover combobox from `useDepartments()`, inline error+retry if `isDepartmentsError`), `position_id`* (Command+Popover combobox from `usePositions()`, inline error+retry if `isPositionsError`), `level` (Select with `employees.level` keys), `contract_type` (Select with `employees.contract_type` keys), `company_date_of_joining`* (Calendar+Popover date picker), `reporting_to` (Command+Popover combobox from `useEmployeesSelect()`), `social_insurance_status` (Select), `social_insurance_number` (Input); section 3 — Contact Information: `address` (Textarea), `emergency_contact_name` (Input), `emergency_contact_phone` (Input), `emergency_contact_relation` (Input); section 4 — Emergency Contact (already included above); each section is a `Card` with `CardHeader` + `CardContent`; field errors shown below each input; submit button uses `isLoading` prop; all labels from `useTranslations('employees').form`; logical CSS only; `EmployeeFormData` type exported from this file as `z.infer<typeof CreateEmployeeSchema>`

- [ ] T011 [US2] Create `apps/web/app/[locale]/(dashboard)/employees/new/page.tsx` — server component for metadata; renders a `'use client'` wrapper child or exports a client component inline; uses `useCreateEmployee()` mutation, `useRouter()` from `@/i18n/navigation`; on submit: calls `createEmployee`, on success navigates to `/employees/{newId}` and shows success toast via `useUIStore.getState().pushToast`; on 422 error maps `ApiError.errors` to RHF `setError` per field; renders `<EmployeeForm>` with `isLoading={mutation.isPending}`

**Checkpoint**: Full create flow works end-to-end — validation, API call, 422 field errors, success redirect.

---

## Phase 5: US3 — Employee Detail Page (P3)

**Goal**: HR Admin can view the full employee profile in a tabbed layout. Can activate or deactivate the employee from the header card.

**Independent Test**: Click an employee row. Detail page shows `EmployeeCard` with avatar (or initials), name, employee ID badge, department, position, status, email, phone, joining date. "Edit" button navigates to edit page. "Deactivate" shows confirm dialog; on confirm, status badge updates immediately (optimistic). Tabs render: Profile tab shows all employee fields in a read-only grid; other 5 tabs show "Coming soon".

- [ ] T012 [P] [US3] Create `apps/web/components/dashboard/employees/EmployeeCard.tsx` — `'use client'` component; props: `employee: EmployeeResource`; renders `Card` with: 64px `Avatar` (avatar.url if present, initials fallback), full name + `Badge` showing `employee_id`, department name, position name, `StatusBadge` for status, email and phone as clickable `mailto:`/`tel:` links, joining date via `formatDate`; action buttons: "Edit" (`Button` variant outline) → `Link` to `/employees/{id}/edit`, "Deactivate"/"Activate" (`Button` variant destructive/default) → opens `ConfirmDialog`; on confirm calls `useUpdateEmployee(id)` with `{ status: 'inactive' | 'active' }` — optimistic update already handled in the hook; shows loading state on the action button during mutation; skeleton variant: when `employee` is undefined render `Skeleton` placeholders matching the card shape; all strings from `useTranslations('employees')`; logical CSS only

- [ ] T013 [P] [US3] Create `apps/web/components/dashboard/employees/EmployeeDetailTabs.tsx` — `'use client'` component; props: `employee: EmployeeResource`, `locale: string`; uses `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` from shadcn; 6 tabs: Profile, Attendance, Requests, Assets, Documents, Medical; Profile tab content: read-only grid (2 columns on desktop, 1 on mobile) displaying all `EmployeeResource` fields — each field is a `<dt>` label / `<dd>` value pair; format dates via `formatDate(value, locale)`, enum values via translation keys; Attendance/Requests/Assets/Documents/Medical tabs: each renders a `<p>` with `t('employees.detail.coming_soon')`; tab labels from `useTranslations('employees').detail.tabs`; logical CSS only

- [ ] T014 [US3] Create `apps/web/app/[locale]/(dashboard)/employees/[id]/page.tsx` — server component; params: `{ locale: string; id: string }`; fetches employee via `apiFetch<ApiResponse<EmployeeResource>>(\`/admin/employees/${id}\`, {}, locale)` — if API returns 404 call `notFound()`; exports `generateMetadata` with employee name; renders `<EmployeeCard employee={employee} />` then `<EmployeeDetailTabs employee={employee} locale={locale} />`; both components are `'use client'` so page stays server

**Checkpoint**: Navigate to any employee detail page. Card, status, tabs, and profile grid all render correctly.

---

## Phase 6: US4 — Edit Employee (P4)

**Goal**: HR Admin can edit all employee fields and optionally upload a new avatar photo.

**Independent Test**: Click "Edit" on detail page or table. Form is prefilled with existing employee data. Avatar upload field is present (edit mode). Change any field and save. Success toast and redirect back to detail page. Avatar upload sends `POST /admin/employees/:id/avatar` with the file. 422 errors map to inline field errors.

- [ ] T015 [US4] Create `apps/web/app/[locale]/(dashboard)/employees/[id]/edit/page.tsx` — server component; fetches employee via `apiFetch` (404 → `notFound()`); passes employee data as `defaultValues` to `<EmployeeForm>`; client wrapper handles: `useUpdateEmployee(id)` for field changes, `useUploadAvatar(id)` for avatar file (called first if a new avatar was selected, then the main update); `EmployeeForm.onSubmit` receives `{ formData, avatarFile?: File }`; on success: push success toast, navigate to `/employees/{id}`; on 422: map errors to `setError`; renders `<EmployeeForm defaultValues={...} onSubmit={...} isLoading={...} />`

**Checkpoint**: Edit form prefills correctly, avatar upload works, field validation works, success redirects to detail page.

---

## Phase 7: US5 — Bulk Import (P5)

**Goal**: HR Admin can upload an Excel or CSV file to add multiple employees at once, with a progress indicator, result summary, and retry on network failure.

**Independent Test**: Click "Import" on the list page. Dialog opens. Drop or select a `.xlsx` file. Progress bar appears during upload. On success, result summary shows import count. On network failure, "Retry" button appears (same file, no re-selection). "Download Template" link downloads the template file.

> **Note**: `EmployeeImportDialog` was already created in T007 (Phase 3) so the import dialog is available. This phase validates it works end-to-end with a real file.

- [ ] T016 [US5] Verify `EmployeeImportDialog` created in T007 is fully wired: (1) "Import" button in `EmployeeTable` sets `importOpen=true` — confirm state is connected; (2) `useImportEmployees()` hook is called on upload; (3) on success, `['employees']` query is invalidated so the table refreshes; (4) on network error (`status >= 500` or `TypeError`), dialog shows "Retry" button that resubmits the same `File` object from state without resetting; (5) result summary displays `imported` count, `failed` count, and a scrollable list of `{ row, message }` errors; (6) "Download Template" `<a>` uses `downloadImportTemplate()` URL with `download` attribute. If any of (1)–(6) is missing, fix it in `EmployeeImportDialog.tsx` and `EmployeeTable.tsx`.

**Checkpoint**: Full import flow works — upload, progress, success summary, error summary, retry, template download.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T017 RTL + i18n acceptance check — manually navigate to `http://localhost:3000/ar/employees` and verify: (1) layout mirrors RTL (table columns, form labels, card buttons all right-aligned); (2) all text is Arabic (no hardcoded English strings visible); (3) `<html dir="rtl">` is set; (4) no `ml-`/`mr-`/`pl-`/`pr-` classes in any of the new files (run `grep -r "ml-\|mr-\|pl-\|pr-" apps/web/components/dashboard/employees/`); (5) status badges, enum labels, and date formats render correctly in Arabic; fix any issues found

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundational)**: Depends on Phase 1
- **Phase 3 (US1)**: Depends on Phase 2 — T006 and T007 can run in parallel; T008 depends on T006+T007; T009 depends on T008
- **Phase 4 (US2)**: Depends on Phase 2 — T010 depends on Phase 2 hooks; T011 depends on T010
- **Phase 5 (US3)**: Depends on Phase 2 — T012 and T013 can run in parallel; T014 depends on T012+T013
- **Phase 6 (US4)**: Depends on T010 (EmployeeForm must exist in edit-capable form)
- **Phase 7 (US5)**: Depends on T007 (EmployeeImportDialog created) + T008 (wired to table)
- **Phase 8 (Polish)**: Depends on all phases complete

### Parallel Opportunities

```
# Phase 1 — T002 and T003 can run in parallel (different files)
# Phase 3 — T006 and T007 can run in parallel (different components)
# Phase 5 — T012 and T013 can run in parallel (different components)
# Phase 3+4+5 — US1, US2, and US3 can start in parallel once Phase 2 is done
```

---

## Implementation Strategy

### MVP (US1 only — 9 tasks)

1. T001–T003 (Setup)
2. T004–T005 (Foundational)
3. T006–T009 (US1 — list page)
4. **Validate**: list, search, filter, sort, delete, deactivate all work

### Full Delivery Order

1. Setup (T001–T003)
2. Foundational (T004–T005)
3. US1 — List (T006–T009) — MVP ✅
4. US2 — Create (T010–T011)
5. US3 — Detail (T012–T014)
6. US4 — Edit (T015)
7. US5 — Import validation (T016)
8. Polish (T017)

---

## Notes

- Never import `toast` from `sonner` directly — always use `useUIStore.getState().pushToast()`
- Always import `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` — never from `next/link` or `next/navigation`
- All Tailwind classes must use logical properties: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-` (never `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`)
- All enum values in forms and filters must match `@hrm/types` exactly: status = `active/inactive/suspended/terminated`, joining date field = `company_date_of_joining`
- `DataTable` already handles skeleton loading via `isLoading` prop — do not render separate spinners
- Combobox pattern (department, position, reporting-to selects) = `Command` inside `Popover` — use shadcn `command.tsx` and `popover.tsx` which are already installed
