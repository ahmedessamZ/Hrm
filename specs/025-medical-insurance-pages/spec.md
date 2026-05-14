# M25 — Medical Insurance Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M12, M14 (currency code from Settings)
**Required by:** _(none)_

---

## Clarifications

### Session 2026-05-06

- Q: The frontend spec's data model contradicted the M12 backend (different enums, single-vs-multiple records per employee, missing `insurance_number`). Which is canonical? → A: Align M25 to M12 — use enums `not_applicable/pending/done` and `self/spouse/child/parent`, allow multiple records per employee, add `insurance_number` field, `getByEmployee` returns an array, and drop the duplicate-employee guard.
- Q: Should the page follow the V2 design system layout (`dashboard-v2/EmployeesV2.jsx` reference) or use plain DataTable + Dialog patterns? → A: Full V2 alignment — page header with subtitle + Export/Add actions, summary stat-tile row (Total / Done / Pending / Not Applicable / Total Annual Cost), chip-row filter with per-status counts, toolbar-v2 (search + sort segmented + filter + export), table-v2 with employee avatar+name+id cell and status badge, mobile fallback to card grid. Mirror tokens/classes from `dashboard-v2/styles.css` and `v2-extra.css`.
- Q: How should the record detail view be presented (expandable row, side panel, dedicated page, or none)? → A: Drop the separate `MedicalRecordDetail.tsx` component. Row click and the overflow menu's Edit action open the form dialog, which shows all fields and serves as the detail view. Mirrors EmployeesV2 (no detail component there either).
- Q: What currency should the cost columns/inputs display, and where is it configured? → A: Currency code lives in M14 (Settings & Branding), per-deployment. Frontend reads it from the settings query and formats with `Intl.NumberFormat(locale, { style: 'currency', currency: code })` so en/ar locales render numerals and grouping correctly. If M14 doesn't yet expose a currency field, plan adds it as a prerequisite. M25 therefore depends on M14 in addition to M19 and M12.
- Q: How is access to medical insurance pages gated (medical PHI is sensitive)? → A: `AdminGuard` only — any authenticated admin can view and manage medical records. Matches M12 backend (which also uses only `AdminGuard`). No new permission flag, no role gate, no audit log for v1. Sidebar entry exposed to all admins. Documented explicitly so future compliance work (HIPAA-like restrictions, granular RBAC, audit trail) can layer on intentionally without re-discovering the v1 assumption.

---

## Spec

The medical insurance management page for the HR Dashboard. HR admins can view, search, filter, create, edit, and delete medical insurance records for employees. An employee can have multiple medical records (self plus dependents — spouse, child, parent), each tracking insurance status, coverage type, optional insurance number, cost breakdown, and activation/deactivation dates. All data comes from the V1 admin API endpoints built in M12 (Medical Insurance). This is a PaaS module -- no upgrade prompts, no plan gating, all features available.

---

## Scope

### In scope
- Medical record list page with TanStack Table (search, filter by status/relation, sort, pagination)
- MedicalRecordForm dialog for create and edit operations
- Employee select with search for associating records
- Insurance status badges (done, pending, not_applicable)
- Insurance relation display (self, spouse, child, parent)
- Optional insurance number display (free text, up to 100 chars)
- Cost breakdown display (annual and monthly)
- Date range tracking (activation and deactivation dates)
- API client functions for medical insurance endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all medical insurance UI text
- V2 design system layout (page header + stat tiles + chip-row filter + toolbar-v2 + table-v2 + mobile card fallback) mirroring `dashboard-v2/EmployeesV2.jsx`
- Currency formatting (annual cost, monthly cost, total annual cost stat) using the company currency code read from M14 settings, rendered with `Intl.NumberFormat(locale, { style: 'currency', currency: code })`

### Out of scope
- Backend API endpoints (built in M12)
- Employee self-service view of insurance records
- Insurance provider management
- Insurance claims tracking
- Document attachments on insurance records
- Bulk import of insurance records
- Export CSV wiring — the V2 page header renders an "Export CSV" button per the design system, but its click handler is non-functional in v1. A canonical export pattern (server-driven, paginated, locale-aware) is deferred until at least one other dashboard page (e.g. M20 Employees) ships export and a shared helper is extracted.

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes API from M12._

---

## API Endpoints (Consumed)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/medical-records` | Paginated list with filters |
| POST | `/api/v1/admin/medical-records` | Create medical record |
| GET | `/api/v1/admin/medical-records/:id` | View medical record detail |
| PATCH | `/api/v1/admin/medical-records/:id` | Update medical record |
| DELETE | `/api/v1/admin/medical-records/:id` | Delete medical record |
| GET | `/api/v1/admin/medical-records/employee/:employeeId` | Get medical record by employee |
| GET | `/api/v1/admin/employees` | List employees (for select dropdown) |

---

## Resource Shape (Expected from API)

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
  "notes": "Primary policy holder",
  "created_at": "2025-01-01T00:00:00.000Z",
  "updated_at": "2025-06-15T10:30:00.000Z"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Medical Insurance | `app/[locale]/(dashboard)/medical-insurance/page.tsx` | `MedicalInsurancePageHeader`, `MedicalRecordStats`, `MedicalRecordFilterChips`, `MedicalRecordTable`, `MedicalRecordForm` |

---

## Access Control

- Page route and all actions are gated by `AdminGuard` on the backend (M12). No additional permission flag, no role check, no audit log for v1.
- Sidebar entry (added in M19 nav) is visible to every admin regardless of role.
- Future compliance work (granular RBAC, HIPAA-style restrictions, access audit trail) is explicitly out of scope here and would require coordinated updates to M03 (RBAC), M12 (backend), and this module.

---

## Page Layout (V2 Design System)

The page follows the V2 design system pattern from `dashboard-v2/EmployeesV2.jsx`. All tokens and class names mirror `dashboard-v2/styles.css`, `v2-extra.css`, and `colors_and_type.css`. Use logical CSS properties throughout.

Top-to-bottom composition:

1. **Page header** (`.page-header`) — title "Medical Insurance", subtitle "{count} records · {employees} employees covered", actions: `Export CSV` (secondary, icon `download`, **rendered but non-functional in v1 — see Out of scope**) + `Add Record` (primary, icon `plus`).
2. **Summary stat tiles** (`.emp-stats` grid of `.emp-stat-card`) — five tiles:
   - **Total Records** (icon `users`, brand-accented) — count of all medical records.
   - **Done** (icon `check`, success sub-tone) — count where `insurance_status = "done"` with `% of total` sub-line.
   - **Pending** (icon `clock`, warn sub-tone) — count where `insurance_status = "pending"`.
   - **Not Applicable** (icon `slash`) — count where `insurance_status = "not_applicable"`.
   - **Total Annual Cost** (icon `wallet`) — sum of `annual_cost`, currency-formatted; sub-line shows monthly equivalent.
3. **Chip-row filter** (`.chip-row`) — status chips with counts: `All` / `Done` / `Pending` / `Not Applicable`. Selecting a chip sets the `insurance_status` filter; `All` clears it.
4. **Toolbar** (`.toolbar-v2` inside a `Card padding="p-0"`):
   - `.toolbar-search` — debounced employee-name search with `search` icon.
   - `.toolbar-tools` — sort segmented control (`Created` / `Annual Cost` / `Monthly Cost` / `Activation`), `Filters` button (opens relation filter dropdown), `Export` button.
5. **Table view** (`.table-wrap` → `.data-table-v2`) — desktop-only. Columns: Employee (`.cell-emp`: avatar + name + employee_id sub-line), Relation (label or subtle badge), Status (`Badge` colored per status), Insurance Number, Annual Cost, Monthly Cost, Activation Date, action menu (`moreH` icon).
6. **Mobile fallback** — at viewport < 760 px (or inside the design-system phone-frame), `.table-wrap` is hidden and a card grid renders one card per record showing employee avatar + name, status badge, relation, costs, and activation date.
7. **Table footer** (`.table-footer`) — pagination via shared `Pagination` component, plus a `Showing N–M of T` caption.

---

## Component Specifications

### MedicalRecordTable.tsx (`components/dashboard/medical-insurance/MedicalRecordTable.tsx`)
- TanStack Table with columns: Employee Name, Employee ID, Status, Relation, Insurance Number, Annual Cost, Monthly Cost, Activation Date, Actions
- Search by employee name (debounced via `SearchInput`)
- Filter by: insurance_status (select: not_applicable/pending/done), insurance_relation (select: self/spouse/child/parent)
- Sortable columns: created_at, annual_cost, monthly_cost, activation_date
- Status badges: Done (green), Pending (yellow), Not Applicable (gray)
- Relation labels: Self, Spouse, Child, Parent
- Multiple records per employee are valid — each renders as its own row, distinguished by the Relation column
- Cost columns formatted via `Intl.NumberFormat(locale, { style: 'currency', currency: code })` where `code` comes from M14 settings (`useCompanySettings()` or equivalent) and `locale` follows the active `next-intl` locale
- Actions per row: Edit (opens form dialog), Delete (confirmation dialog)
- Toolbar: search input, filter dropdowns, "Add Record" button
- Pagination via shared `Pagination` component
- Row click opens edit dialog for that record

### MedicalRecordForm.tsx (`components/dashboard/medical-insurance/MedicalRecordForm.tsx`)
- Dialog-based form (not a separate page) using shadcn `Dialog`
- React Hook Form with Zod schema validation
- Fields:
  - employee_id: searchable employee select (disabled on edit, required on create). Multiple records per employee are allowed (one per relation), so no duplicate-employee block.
  - insurance_status: select (not_applicable, pending, done)
  - insurance_relation: select (self, spouse, child, parent)
  - insurance_number: optional text input, maxLength 100
  - annual_cost: number input with currency formatting
  - monthly_cost: number input with currency formatting (auto-calculated from annual / 12 with manual override)
  - activation_date: date picker (optional)
  - deactivation_date: date picker (optional). Cross-field rule: must be on or after `activation_date` when both are provided.
  - notes: textarea (optional, maxLength 2000)
- Auto-calculate monthly_cost when annual_cost changes (user can override)
- Used for both create (empty) and edit (prefilled) flows
- Submit triggers `useCreateMedicalRecord` or `useUpdateMedicalRecord` mutation
- On success: closes dialog, invalidates queries, shows success toast

---

## API Client (`lib/api/dashboard/medical-insurance.ts`)

```ts
import { apiFetch } from '../client'

export const medicalRecordsApi = {
  list: (params?: MedicalRecordFilters) =>
    apiFetch<PaginatedResponse<MedicalRecord>>(`/admin/medical-records?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<MedicalRecord>>(`/admin/medical-records/${id}`),

  getByEmployee: (employeeId: string) =>
    apiFetch<DataResponse<MedicalRecord[]>>(`/admin/medical-records/employee/${employeeId}`),

  create: (data: CreateMedicalRecordPayload) =>
    apiFetch<DataResponse<MedicalRecord>>('/admin/medical-records', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateMedicalRecordPayload) =>
    apiFetch<DataResponse<MedicalRecord>>(`/admin/medical-records/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch(`/admin/medical-records/${id}`, { method: 'DELETE' }),
}
```

---

## Hooks (`lib/hooks/dashboard/useMedicalRecords.ts`)

```ts
export function useMedicalRecords(filters?: MedicalRecordFilters) {
  return useQuery({
    queryKey: ['medical-records', filters],
    queryFn: () => medicalRecordsApi.list(filters),
  })
}

export function useMedicalRecord(id: string) {
  return useQuery({
    queryKey: ['medical-records', id],
    queryFn: () => medicalRecordsApi.get(id),
    enabled: !!id,
  })
}

export function useMedicalRecordsByEmployee(employeeId: string) {
  return useQuery({
    queryKey: ['medical-records', 'employee', employeeId],
    queryFn: () => medicalRecordsApi.getByEmployee(employeeId),
    enabled: !!employeeId,
  })
}

export function useCreateMedicalRecord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: medicalRecordsApi.create,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['medical-records'] }),
  })
}

export function useUpdateMedicalRecord(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateMedicalRecordPayload) =>
      medicalRecordsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medical-records'] })
      queryClient.invalidateQueries({ queryKey: ['medical-records', id] })
    },
  })
}

export function useDeleteMedicalRecord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: medicalRecordsApi.delete,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['medical-records'] }),
  })
}
```

---

## Translation Keys

```json
{
  "medicalInsurance": {
    "title": "Medical Insurance",
    "add": "Add Record",
    "search": "Search by employee name...",
    "noRecords": "No medical records found",
    "columns": {
      "employee": "Employee",
      "employeeId": "Employee ID",
      "status": "Status",
      "relation": "Relation",
      "insuranceNumber": "Insurance Number",
      "annualCost": "Annual Cost",
      "monthlyCost": "Monthly Cost",
      "activationDate": "Activation Date",
      "actions": "Actions"
    },
    "filters": {
      "status": "Status",
      "relation": "Relation",
      "allStatuses": "All Statuses",
      "allRelations": "All Relations"
    },
    "status": {
      "not_applicable": "Not Applicable",
      "pending": "Pending",
      "done": "Done"
    },
    "relation": {
      "self": "Self",
      "spouse": "Spouse",
      "child": "Child",
      "parent": "Parent"
    },
    "form": {
      "createTitle": "Add Medical Record",
      "editTitle": "Edit Medical Record",
      "employee": "Employee",
      "selectEmployee": "Select Employee",
      "insuranceStatus": "Insurance Status",
      "insuranceRelation": "Relation Type",
      "insuranceNumber": "Insurance Number",
      "insuranceNumberPlaceholder": "e.g. INS-2025-00123",
      "annualCost": "Annual Cost",
      "monthlyCost": "Monthly Cost",
      "autoCalculated": "Auto-calculated from annual cost",
      "activationDate": "Activation Date",
      "deactivationDate": "Deactivation Date",
      "deactivationBeforeActivation": "Deactivation date must be on or after the activation date",
      "notes": "Notes",
      "notesPlaceholder": "Additional notes about the insurance record..."
    },
    "delete": {
      "title": "Delete Medical Record",
      "message": "Delete this {relation} medical record for {employee}? This cannot be undone.",
      "confirm": "Delete"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/(dashboard)/medical-insurance/
└── page.tsx                                    # Medical insurance list page

components/dashboard/medical-insurance/
├── MedicalRecordTable.tsx                      # TanStack Table with search/filter
└── MedicalRecordForm.tsx                       # Dialog form for create/edit (also serves as detail view)

lib/api/dashboard/medical-insurance.ts          # API client functions
lib/hooks/dashboard/useMedicalRecords.ts        # TanStack Query hooks
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/shared/DataTable.tsx` | Base table wrapper for `MedicalRecordTable` |
| `components/shared/Pagination.tsx` | Pagination controls |
| `components/shared/SearchInput.tsx` | Debounced search in toolbar |
| `components/shared/StatusBadge.tsx` | Insurance status badges |
| `components/shared/ConfirmDialog.tsx` | Delete confirmation |
| `components/ui/Dialog.tsx` | Dialog wrapper for form |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `MedicalRecord` type |
| M14 settings query / `useCompanySettings()` hook | Source of company currency code; read once and pass to `Intl.NumberFormat` for cost rendering. If currency field is missing in M14, plan adds it as a prerequisite. |
| `dashboard-v2/EmployeesV2.jsx` (design system) | Canonical V2 list page composition reference — mirror layout, class names, and token usage |
| `dashboard-v2/styles.css`, `v2-extra.css` (design system) | Source for V2 layout classes (`.page-header`, `.emp-stats`, `.emp-stat-card`, `.chip-row`, `.toolbar-v2`, `.data-table-v2`, `.cell-emp`, `.table-footer`) |
| `colors_and_type.css` (design system) | Design tokens (colors, typography, radii, shadows, spacing) |

---

## Implementation Steps

1. Create `lib/api/dashboard/medical-insurance.ts` with all API client functions
2. Create `lib/hooks/dashboard/useMedicalRecords.ts` with query and mutation hooks
3. Build `MedicalRecordTable.tsx` with TanStack Table, columns, search, filters, sort, and V2 styling (`.data-table-v2`, `.cell-emp`)
4. Build `MedicalRecordForm.tsx` dialog with React Hook Form + Zod + auto-calculate monthly cost + cross-field date validation
5. Build the page-level V2 composition (page header, stat tiles, chip-row filter, toolbar-v2) composing the table + form dialog
6. Wire currency formatting via `useCompanySettings()` and `Intl.NumberFormat`
7. Add all translation keys to `messages/en.json` and `messages/ar.json`
8. Verify cross-field date validation (deactivation_date >= activation_date) and that multiple records per employee can be created
9. Verify RTL layout, logical CSS properties, mobile card fallback at <760px, and responsive behavior

---

## Acceptance Criteria

- [ ] Medical record list loads with pagination and displays correct data
- [ ] Search by employee name filters the list with debounce
- [ ] Filter by insurance status and relation type works correctly
- [ ] Sorting by created_at, annual_cost, monthly_cost, activation_date works
- [ ] "Add Record" opens the create dialog form
- [ ] Create form validates all required fields and shows inline Zod errors
- [ ] Multiple medical records per employee can be created (e.g. self + spouse + child) and render as separate rows distinguished by the Relation column
- [ ] Monthly cost auto-calculates from annual cost with manual override
- [ ] Form blocks submission when deactivation_date is before activation_date
- [ ] Insurance number field renders, persists, and accepts up to 100 characters
- [ ] Successful create closes dialog, shows toast, and refreshes table
- [ ] Edit dialog is prefilled with existing record data
- [ ] Employee select is disabled in edit mode
- [ ] Successful edit updates the table row
- [ ] Delete shows confirmation dialog with employee name and relation before executing
- [ ] Status badges display correct colors (done=green, pending=yellow, not_applicable=gray)
- [ ] Cost columns and the Total Annual Cost stat tile are formatted via `Intl.NumberFormat` using the currency code from M14 settings and the active locale (en/ar)
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works correctly with proper text alignment
- [ ] Mobile responsive at 375px width (table collapses to card grid per V2 mobile pattern)
- [ ] Page composition matches V2 design system: page header + 5 stat tiles + chip-row filter + toolbar-v2 + table-v2 + mobile card fallback
- [ ] Stat tiles show live counts (Total, Done, Pending, Not Applicable, Total Annual Cost) and update when records change
- [ ] Chip-row status filter reflects selected chip and shows per-status counts

---

## Log

| Date | Event | Notes |
|---|---|---|
