# M23 — Recruitment Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M09
**Required by:** _(none)_

---

## Spec

The recruitment module pages for the HR Dashboard. HR admins can manage job openings with categories, view applicants, and track applications through a Kanban-style pipeline with drag-and-drop stage transitions. The jobs page shows a filterable table of open positions with status badges and applicant counts. Each job detail page displays a Kanban board where application cards can be dragged between configurable pipeline stages. Application detail pages show applicant information, custom question answers, internal notes timeline, and stage change history.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags, NO plan gates. All recruitment features are available to all users — there is NO upgrade prompt. Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`). The backend is NestJS at `/api/v1/`.

---

## Scope (In/Out)

### In scope

- Jobs list page with TanStack Table (search, filter by status/department/category, sort, pagination)
- Job create form with sections: Basic Info, Description, Settings, Custom Questions (dynamic field array)
- Job edit form (prefilled, same component as create)
- Job detail page showing job info header and application Kanban board
- Application Kanban board with drag-and-drop between pipeline stages via `@dnd-kit/core`
- Application detail page with applicant info, stage progress bar, answers, notes timeline, stage history
- Job categories management (dialog-based CRUD)
- Pipeline stages management (reorderable list)
- API client functions for all recruitment endpoints
- TanStack Query hooks for all queries and mutations

### Out of scope

- Backend API endpoints (built in M09)
- Public-facing careers page / applicant-facing application form (future)
- Email template editor per stage (backend handles email dispatch)
- Interview scheduling integration (future)
- AI-powered resume screening (future)

---

## Routes

| Route | Page | Description |
|---|---|---|
| `/[locale]/recruitment/jobs` | Jobs List | Filterable table of job openings |
| `/[locale]/recruitment/jobs/new` | Create Job | Multi-section form with custom questions |
| `/[locale]/recruitment/jobs/[id]` | Job Detail | Job info header + application Kanban board |
| `/[locale]/recruitment/jobs/[id]/edit` | Edit Job | Prefilled job form |
| `/[locale]/recruitment/applications/[id]` | Application Detail | Applicant info, answers, notes, history |

---

## Key Components

### JobsTable (`components/dashboard/recruitment/JobsTable.tsx`)

TanStack Table displaying job openings.

**Columns:**
- Title (clickable → navigates to job detail)
- Category (job category name)
- Department (name)
- Work Type (`Badge`: `full_time` / `part_time` / `contract` / `internship`) + Work Mode (`remote` / `onsite` / `hybrid`)
- Experience Level (`entry` / `junior` / `mid` / `senior` / `lead`)
- Status (`StatusBadge`: open=green, closed=gray, draft=amber)
- Applications Count (number, clickable → navigates to job detail Kanban)
- Date Range (start_date — end_date)
- Actions (dropdown: View, Edit, Close/Reopen, Delete)

**Toolbar:**
- `SearchInput` — search by job title
- Status filter — `Select` (All, Open, Closed, Draft)
- Department filter — `Select` populated from departments API
- Category filter — `Select` populated from job categories API
- "Create Job" button (primary) → navigates to `/recruitment/jobs/new`
- "Manage Categories" button (outline) → opens `JobCategoryDialog`
- "Manage Stages" button (outline) → opens `PipelineStagesDialog`

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `Badge`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`

### JobForm (`components/dashboard/recruitment/JobForm.tsx`)

Multi-section form for creating and editing job openings.

**Props:**
- `defaultValues?: Partial<JobFormData>` — prefill for edit mode
- `onSubmit: (data: JobFormData) => void`
- `isLoading?: boolean`

**Sections:**

1. **Basic Information:**
   - Title (text input, required, min 3 chars, max 200 chars)
   - Category (select from job categories, required)
   - Department (searchable select, required)
   - Position (searchable select, required)
   - Work Type (select: `full_time` / `part_time` / `contract` / `internship`, required)
   - Work Mode (select: `remote` / `onsite` / `hybrid`, optional — maps to `work_mode` field)
   - Experience Level (select: `entry` / `junior` / `mid` / `senior` / `lead`, required)

2. **Description:**
   - Short Description (textarea, required, max 500 chars, shown in job listings)
   - Full Description (`long_description` field, textarea with markdown support, optional)
   - Requirements (textarea, optional)
   - Benefits (textarea, optional)

3. **Settings:**
   - Start Date (date picker, required)
   - End Date (date picker, optional, must be after start date when provided)
   - Status (select: draft / open, default: draft)

4. **Custom Questions:**
   - Custom questions are standalone CRUD entities managed via the `CustomQuestionDialog` (separate from the job form). The job form attaches existing questions by referencing their IDs via `custom_question_ids: uuid[]`.
   - A multi-select combobox lets the admin pick from existing custom questions to attach to the job.
   - A "Manage Questions" button opens `CustomQuestionDialog` to create/edit/delete questions independently.
   - The combobox shows selected questions in order; the admin can remove them individually.

**shadcn/ui used:** `Input`, `Textarea`, `Label`, `Button`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `Calendar`, `Popover`, `PopoverTrigger`, `PopoverContent`, `Card`, `CardHeader`, `CardTitle`, `CardContent`, `Command`, `CommandInput`, `CommandList`, `CommandItem`, `Separator`

### JobDetail (`components/dashboard/recruitment/JobDetail.tsx`)

Header section on the job detail page displaying job information.

**Props:**
- `job: Job` — full job object

**Display:**
- Title + status badge
- Category, Department, Position
- Work type badge, experience level
- Date range (start — end)
- Applications count
- Short description
- Action buttons: "Edit" → edit page, "Close Job" / "Reopen Job" → confirm dialog, "Delete" → confirm dialog

**shadcn/ui used:** `Card`, `CardContent`, `CardHeader`, `CardTitle`, `Badge`, `Button`, `Separator`

### ApplicationKanban (`components/dashboard/recruitment/ApplicationKanban.tsx`)

Kanban board with pipeline stage columns and draggable application cards.

**Props:**
- `jobId: string` — the job to show applications for
- `stages: PipelineStage[]` — ordered list of pipeline stages
- `applications: JobApplication[]` — all applications for this job

**Behavior:**
- Columns rendered from left to right in stage order (reversed for RTL)
- Each column header: stage name + application count badge
- Applications displayed as `ApplicationCard` components within their stage column
- Drag-and-drop via `@dnd-kit/core`:
  - `DndContext` wraps the board with `closestCenter` collision detection
  - Each column is a `useDroppable({ id: stage.id })` drop target
  - Each card is a `useDraggable({ id: application.id, data: { stageId } })` draggable
  - On `onDragEnd`: if `over.id !== active.data.current.stageId`, call `useUpdateApplicationStage` mutation
  - `DragOverlay` renders a semi-transparent copy of the dragged card for visual feedback
- Horizontal scroll on overflow (especially on mobile)
- Loading state: skeleton columns

**shadcn/ui used:** `Card`, `CardContent`, `CardHeader`, `Badge`, `ScrollArea`

### ApplicationCard (`components/dashboard/recruitment/ApplicationCard.tsx`)

Card displayed inside Kanban columns representing a single applicant.

**Props:**
- `application: JobApplication` — the application data
- `isDragging?: boolean` — visual feedback during drag

**Display:**
- Applicant name (bold)
- Applied date (relative, e.g., "3 days ago")
- Email (truncated)
- Notes count badge (if > 0)
- Drag handle indicator
- Click → navigates to `/recruitment/applications/[id]`

**shadcn/ui used:** `Card`, `CardContent`, `Badge`

### ApplicationDetail (`components/dashboard/recruitment/ApplicationDetail.tsx`)

Full detail view for a single application.

**Props:**
- `application: JobApplication` — full application with answers, notes, history

**Sections:**

1. **Header:**
   - Applicant name, email, phone
   - LinkedIn URL (external link icon)
   - CV download button (if `cv` exists — use `cv.url`, not a flat `cv_url` string)
   - Current stage badge

2. **Stage Progress Bar:**
   - Horizontal progress indicator showing all pipeline stages
   - Current stage highlighted, completed stages filled, future stages empty
   - Display only — stage movement is handled by the Action Bar buttons

3. **Custom Question Answers:**
   - List of question-answer pairs from the application
   - Each pair: question text (label) + answer text (value)

4. **Internal Notes Timeline:**
   - Chronological list of notes: `admin.name`, timestamp, `note` text
   - "Add Note" form at the bottom: textarea + submit button
   - Notes are internal (not visible to applicant)

5. **Stage History:**
   - **Not available** — the backend does not expose stage change history in the application serializer. This section is omitted for now. Do not render a placeholder.

**Action Bar:**
- "Move to Next Stage" button → confirms and advances
- "Reject" button → moves to rejected stage with optional notes
- "Add Note" button → scrolls to/focuses the notes form

**shadcn/ui used:** `Card`, `CardContent`, `CardHeader`, `CardTitle`, `Badge`, `Button`, `Textarea`, `Label`, `Separator`, `Avatar`, `AvatarFallback`, `Tooltip`, `TooltipTrigger`, `TooltipContent`, `ScrollArea`

### JobCategoryDialog (`components/dashboard/recruitment/JobCategoryDialog.tsx`)

Dialog for managing job categories (e.g., Engineering, Design, Marketing).

**Behavior:**
- List of existing categories with edit/delete actions
- "Add Category" form at the bottom: name input + submit
- Edit inline or via sub-form
- Delete with `ConfirmDialog`

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `Input`, `Button`, `Label`

### PipelineStagesDialog (`components/dashboard/recruitment/PipelineStagesDialog.tsx`)

Dialog for managing and reordering pipeline stages.

**Behavior:**
- Ordered list of stages with drag handles for reordering (via `@dnd-kit/sortable`)
- Each stage: name (editable), optional email template indicator
- "Add Stage" form at the bottom: name input + submit
- Default stages (seeded): Applied, Phone Screen, Interview, Technical Test, Offer, Hired, Rejected
- Reorder saves the new order to the API

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `Input`, `Button`, `Label`

---

## API Consumption (endpoints used)

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/recruitment/jobs` | `useJobs` | List with pagination, search (`?search=`), filter (`?status=`, `?department_id=`, `?category_id=`), sort |
| `POST` | `/api/v1/admin/recruitment/jobs` | `useCreateJob` | Create job opening |
| `GET` | `/api/v1/admin/recruitment/jobs/:id` | `useJob` | Get job detail |
| `PUT` | `/api/v1/admin/recruitment/jobs/:id` | `useUpdateJob` | Update job opening (also used for close/reopen via `{ status: 'closed' \| 'open' }`) |
| `DELETE` | `/api/v1/admin/recruitment/jobs/:id` | `useDeleteJob` | Delete job opening |
| `GET` | `/api/v1/admin/recruitment/jobs/:id/applications` | `useJobApplications` | List applications for a job |
| `GET` | `/api/v1/admin/recruitment/applications/:id` | `useApplication` | Get full application detail (answers, notes) |
| `PUT` | `/api/v1/admin/recruitment/applications/:id/stage` | `useUpdateApplicationStage` | Move application to a different stage |
| `POST` | `/api/v1/admin/recruitment/applications/:id/notes` | `useAddApplicationNote` | Add internal note to application |
| `GET` | `/api/v1/admin/recruitment/categories` | `useCategories` | List job categories |
| `POST` | `/api/v1/admin/recruitment/categories` | `useCreateCategory` | Create job category |
| `PUT` | `/api/v1/admin/recruitment/categories/:id` | `useUpdateCategory` | Update job category |
| `DELETE` | `/api/v1/admin/recruitment/categories/:id` | `useDeleteCategory` | Delete job category |
| `GET` | `/api/v1/admin/recruitment/stages` | `useStages` | List pipeline stages (ordered) |
| `POST` | `/api/v1/admin/recruitment/stages` | `useCreateStage` | Create pipeline stage |
| `PUT` | `/api/v1/admin/recruitment/stages/:id` | `useUpdateStage` | Update stage (name, order). Reordering calls this per-stage with new `order` value — no bulk reorder endpoint exists. |
| `DELETE` | `/api/v1/admin/recruitment/stages/:id` | `useDeleteStage` | Delete pipeline stage |
| `GET` | `/api/v1/admin/departments` | `useDepartments` | List departments for filter/select |
| `GET` | `/api/v1/admin/recruitment/custom-questions` | `useCustomQuestions` | List custom questions for the job form combobox |
| `POST` | `/api/v1/admin/recruitment/custom-questions` | `useCreateCustomQuestion` | Create a custom question |
| `PUT` | `/api/v1/admin/recruitment/custom-questions/:id` | `useUpdateCustomQuestion` | Update a custom question |
| `DELETE` | `/api/v1/admin/recruitment/custom-questions/:id` | `useDeleteCustomQuestion` | Delete a custom question |

### Expected API Response Shapes

**Job Opening:**
```json
{
  "id": "uuid",
  "title": "Senior Frontend Developer",
  "slug": "senior-frontend-developer",
  "category": { "id": "uuid", "name": "Engineering" },
  "department": { "id": "uuid", "name": "Engineering" },
  "position": { "id": "uuid", "name": "Developer" },
  "work_type": "full_time",
  "work_mode": "onsite",
  "experience_level": "senior",
  "short_description": "We are looking for...",
  "long_description": "Full job description in markdown...",
  "requirements": "Requirements...",
  "benefits": "Benefits...",
  "status": "open",
  "applications_count": 12,
  "start_date": "2025-04-01",
  "end_date": "2025-05-01",
  "custom_questions": [
    { "id": "uuid", "question_text": "Years of experience?", "question_type": "text", "options": null, "is_required": true, "order": 1 }
  ],
  "created_by": { "id": "uuid", "name": "HR Admin" },
  "created_at": "2025-03-20T10:00:00Z",
  "updated_at": "2025-03-20T10:00:00Z"
}
```

**Job Application:**
```json
{
  "id": "uuid",
  "job": { "id": "uuid", "title": "Senior Frontend Developer", "slug": "senior-frontend-developer" },
  "first_name": "Mohamed",
  "last_name": "Ali",
  "applicant_email": "mohamed@example.com",
  "applicant_phone": "+966501234567",
  "linkedin_url": "https://linkedin.com/in/mohamedali",
  "cv": { "id": "uuid", "url": "https://storage.example.com/cvs/...", "original_name": "resume.pdf" },
  "stage": { "id": "uuid", "name": "Phone Screen", "color": "#3b82f6" },
  "status": "new",
  "years_of_experience": 5,
  "answers": [
    { "question_id": "uuid", "question_text": "Years of experience?", "answer_text": "5 years" }
  ],
  "notes": [
    { "id": "uuid", "note": "Strong candidate", "is_internal": true, "admin": { "id": "uuid", "name": "HR Admin" }, "created_at": "2025-04-02T10:00:00Z" }
  ],
  "applied_at": "2025-04-01T10:00:00Z",
  "created_at": "2025-04-01T10:00:00Z",
  "updated_at": "2025-04-01T10:00:00Z"
}
```

> **Note — `stage_history` not available:** The application serializer does not include stage change history. The Stage History section in `ApplicationDetail` should be omitted until a backend follow-up adds it.

**Pipeline Stage:**
```json
{
  "id": "uuid",
  "name": "Phone Screen",
  "order": 2,
  "color": "#3b82f6",
  "send_email": true,
  "email_subject": "Interview invitation",
  "email_body": "...",
  "is_default": false,
  "is_active": true,
  "applications_count": 4,
  "created_at": "...",
  "updated_at": "..."
}
```

---

## Files to Create

```
app/[locale]/(dashboard)/recruitment/
├── jobs/
│   ├── page.tsx                          # Jobs list page
│   ├── new/
│   │   └── page.tsx                      # Create job page
│   └── [id]/
│       ├── page.tsx                      # Job detail + Kanban board
│       └── edit/
│           └── page.tsx                  # Edit job page
└── applications/
    └── [id]/
        └── page.tsx                      # Application detail page

components/dashboard/recruitment/
├── JobsTable.tsx                         # Jobs list table with filters
├── JobForm.tsx                           # Create/edit job form (4 sections)
├── JobDetail.tsx                         # Job detail header card
├── ApplicationKanban.tsx                # Kanban board (drag-and-drop)
├── ApplicationCard.tsx                  # Card within Kanban column
├── ApplicationDetail.tsx                # Full application detail view
├── CustomQuestionSelect.tsx             # Multi-select combobox to attach existing questions to a job
├── StageProgressBar.tsx                 # Horizontal stage progress indicator
├── NotesTimeline.tsx                    # Internal notes timeline with add form
├── JobCategoryDialog.tsx                # Category management dialog
├── CustomQuestionDialog.tsx             # Custom question CRUD dialog (create/edit/delete)
└── PipelineStagesDialog.tsx             # Pipeline stage management dialog (per-stage PUT for reorder)

lib/api/dashboard/recruitment.ts          # API client functions
lib/hooks/dashboard/useRecruitment.ts     # TanStack Query hooks
```

---

## Acceptance Criteria

- [ ] Jobs list page loads with paginated data from `/api/v1/admin/recruitment/jobs`
- [ ] Search by job title filters the table with 300ms debounce
- [ ] Status filter (All/Open/Closed/Draft) narrows results correctly
- [ ] Department filter narrows results to selected department
- [ ] Category filter narrows results to selected job category
- [ ] "Create Job" button navigates to the create form page
- [ ] Job form validates all required fields via Zod with inline errors
- [ ] Custom questions section shows a combobox to attach existing questions; "Manage Questions" opens `CustomQuestionDialog`
- [ ] `CustomQuestionDialog` allows creating, editing, and deleting custom questions independently
- [ ] Successful job creation redirects to the new job's detail page with success toast
- [ ] Job edit form is prefilled with all existing data including custom questions
- [ ] Job detail page displays job info header with status badge and action buttons
- [ ] Job detail page renders Kanban board below the header
- [ ] Kanban board displays columns for each pipeline stage in order
- [ ] Each column header shows stage name and application count
- [ ] Application cards display applicant name, applied date, email, and notes count
- [ ] Drag-and-drop between Kanban columns calls `useUpdateApplicationStage`; card stays in new column on success and reverts on error
- [ ] Kanban board shows visual feedback during drag (card opacity, drop indicator)
- [ ] Clicking an application card navigates to `/recruitment/applications/[id]`
- [ ] Application detail page shows applicant info, LinkedIn link, and CV download
- [ ] Stage progress bar highlights current stage and shows completed stages as filled
- [ ] Custom question answers display as question-answer pairs
- [ ] Notes timeline shows existing notes in chronological order
- [ ] "Add Note" form submits and appends the new note to the timeline
- [ ] "Move to Next Stage" button advances the application with confirmation
- [ ] "Reject" button moves application to the rejected stage
- [ ] Job category dialog allows creating, editing, and deleting categories
- [ ] Pipeline stages dialog allows creating, reordering, and editing stages
- [ ] Delete job shows `ConfirmDialog` with destructive variant
- [ ] Close/Reopen job toggles status with confirmation
- [ ] All text comes from `next-intl` translations (en.json and ar.json)
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`/`pl-`/`pr-`)
- [ ] RTL layout works correctly: Kanban columns flow right-to-left in Arabic
- [ ] Mobile responsive at 375px: Kanban scrolls horizontally, forms stack vertically

---

## Implementation Notes

- `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` are already installed in `apps/web`.
- The Kanban board should use `DndContext` from `@dnd-kit/core` with `DragOverlay` for smooth visual feedback during drag operations.
- For RTL Kanban layout, use `flex-row-reverse` when locale is `ar` to make columns flow right-to-left, or use CSS `direction: rtl` on the scroll container.
- Custom questions are standalone entities managed via `CustomQuestionDialog`. The job form attaches them by ID using a multi-select combobox (`CustomQuestionSelect`) — no inline creation or `useFieldArray`.
- IDs are UUIDs (strings) from the NestJS backend — all route params and API calls use `string` type.
- The stage progress bar should be a reusable component that accepts stages and current stage ID, rendering a horizontal step indicator.
- Notes timeline should auto-scroll to the bottom when a new note is added.
- For the Kanban board, consider optimistic updates: move the card visually before the API responds, and revert on error.
- Job description fields support markdown but rendering is plain textarea in the form — a future enhancement could add a markdown preview toggle.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Enhancement | `PipelineStagesDialog`: added `send_email` toggle + `email_subject` / `email_body` fields to stage create/edit form (wires to existing `useUpdateStage`/`useCreateStage` hooks). `ApplicationDetail`: replaced hard-coded "Move Next"/"Reject" buttons with a stage combobox showing all active stages sorted by order; added `send_email` checkbox per move; "Reject" shortcut pre-selects the reject stage. |
