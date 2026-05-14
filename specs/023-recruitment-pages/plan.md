# Implementation Plan: M023 — Recruitment Pages

**Branch**: `feature/m023-recruitment-pages` | **Date**: 2026-05-04 | **Spec**: `specs/023-recruitment-pages/spec.md`

---

## Summary

Frontend-only module delivering the HR Dashboard recruitment experience: a filterable, paginated jobs table; a multi-section job create/edit form; a drag-and-drop Kanban board for application pipeline management via `@dnd-kit`; a full application detail view with notes timeline; and three management dialogs (categories, pipeline stages, custom questions). All data is sourced from M09 backend endpoints under `/api/v1/admin/recruitment/*`.

**Technical approach:** Server components for initial data fetch → client components for interactivity. TanStack Query for all mutations and client-side refetch. `zodResolver` + `react-hook-form` for forms. `@dnd-kit/core` + `@dnd-kit/sortable` for Kanban drag-and-drop and stage reordering.

---

## Technical Context

**Language/Version**: TypeScript 5 strict, Node.js 20 LTS
**Primary Dependencies**: Next.js 15 App Router, shadcn/ui, TanStack Query v5, @dnd-kit/core + @dnd-kit/sortable + @dnd-kit/utilities (installed), react-hook-form + zod, next-intl
**Storage**: N/A (frontend only — reads from M09 PostgreSQL via API)
**Testing**: Deferred to M32 (per spec)
**Target Platform**: HR Dashboard (`apps/web`)
**Project Type**: Frontend feature module
**Performance Goals**: Initial page load < 2s on M09 data; Kanban drag latency < 100ms (optimistic updates)
**Constraints**: RTL-compatible (Arabic/English bilingual), logical CSS only, no `ml-`/`mr-` classes
**Scale/Scope**: Typically 10–200 jobs, 5–10 pipeline stages, 0–500 applications per job

---

## Constitution Check

| Principle | Status | Notes |
|---|---|---|
| I. CLAUDE.md Integrity | ✅ PASS | Frontend-only; no CLAUDE.md edits |
| II. Spec-Driven Development | ✅ PASS | spec.md + clarifications + plan.md present |
| III. Module Scope Discipline | ✅ PASS | Only creates files under `app/(dashboard)/recruitment/` and `components/dashboard/recruitment/`; modifies only `messages/{en,ar}.json` (M023 keys) and `nav-links.ts` (already fixed) |
| IV. Architectural Conventions | ✅ PASS | apiFetch, TanStack Query, shadcn/ui, logical CSS, @hrm/types, @hrm/dto |
| V. Service-Layer Test Coverage | N/A | Frontend module — no NestJS services |
| VI. Bilingual — en + ar | ⚠️ GATE | MUST ship matching `en.json` + `ar.json` keys. Both message files updated in same PR. All strings via `useTranslations()`. |

**Gate:** No CRITICAL constitution violations. Principle VI gate is active — implementation must not ship without Arabic translations.

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch` | `apps/web/lib/api/client.ts` | HTTP wrapper, auth, Accept-Language | All API calls |
| `@hrm/types` recruitment types | `packages/types/src/recruitment.ts` | `JobOpeningResource`, `JobApplicationResource`, etc. | All components |
| `@hrm/dto` recruitment schemas | `packages/dto/src/recruitment/` | `CreateJobOpeningSchema`, `MoveApplicationStageSchema`, etc. | Form validation |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper | `JobsTable` |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Destructive confirmation modal | Delete job, close job |
| `Pagination` | `apps/web/components/shared/Pagination.tsx` | Page controls | `JobsTable` |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Color-coded status chip | Job status column |
| `useUIStore` | `apps/web/stores/ui.ts` | `pushToast()` | All mutation hooks |
| `useDepartments` | (to create in this module) | Departments list for filter | `JobsTable`, `JobForm` |
| `DatePickerField` (pattern) | M022 leave pages | captionLayout="dropdown" date picker | `JobForm` start/end dates |
| `useEmployeesSelect` (pattern) | existing hooks | Combobox select pattern | `CustomQuestionSelect`, `JobForm` position/dept |

---

## File Inventory

### Files to Create

**Pages:**
- `apps/web/app/[locale]/(dashboard)/recruitment/jobs/page.tsx` — Jobs list (server component, initial fetch)
- `apps/web/app/[locale]/(dashboard)/recruitment/jobs/jobs-page-client.tsx` — Client wrapper with filters + table
- `apps/web/app/[locale]/(dashboard)/recruitment/jobs/new/page.tsx` — Create job page
- `apps/web/app/[locale]/(dashboard)/recruitment/jobs/[id]/page.tsx` — Job detail + Kanban (server component)
- `apps/web/app/[locale]/(dashboard)/recruitment/jobs/[id]/edit/page.tsx` — Edit job page
- `apps/web/app/[locale]/(dashboard)/recruitment/applications/[id]/page.tsx` — Application detail (server component)

**Components:**
- `apps/web/components/dashboard/recruitment/JobsTable.tsx` — Filterable jobs table
- `apps/web/components/dashboard/recruitment/JobForm.tsx` — Create/edit job form (4 sections)
- `apps/web/components/dashboard/recruitment/JobDetail.tsx` — Job info header card
- `apps/web/components/dashboard/recruitment/ApplicationKanban.tsx` — Kanban board (dnd-kit)
- `apps/web/components/dashboard/recruitment/ApplicationCard.tsx` — Draggable application card
- `apps/web/components/dashboard/recruitment/ApplicationDetail.tsx` — Full application detail
- `apps/web/components/dashboard/recruitment/CustomQuestionSelect.tsx` — Multi-select combobox for attaching questions to job
- `apps/web/components/dashboard/recruitment/StageProgressBar.tsx` — Horizontal stage stepper
- `apps/web/components/dashboard/recruitment/NotesTimeline.tsx` — Notes list + add note form
- `apps/web/components/dashboard/recruitment/JobCategoryDialog.tsx` — Category CRUD dialog
- `apps/web/components/dashboard/recruitment/PipelineStagesDialog.tsx` — Stage management + reorder dialog
- `apps/web/components/dashboard/recruitment/CustomQuestionDialog.tsx` — Custom question CRUD dialog

**API & Hooks:**
- `apps/web/lib/api/dashboard/recruitment.ts` — All API client functions
- `apps/web/lib/hooks/dashboard/useRecruitment.ts` — All TanStack Query hooks

### Files to Modify

- `apps/web/messages/en.json` — Add `recruitment` namespace keys
- `apps/web/messages/ar.json` — Add matching Arabic `recruitment` namespace keys
- `apps/web/components/dashboard/layout/nav-links.ts` — ✅ Already fixed (`/recruitment/jobs`)

### Files to Delete

_(none)_

---

## Implementation Phases

### Phase 1 — API Client & Hooks

**File:** `lib/api/dashboard/recruitment.ts`

Functions to implement (all use `apiFetch`):
```
listJobs(query)
createJob(payload)
getJob(id)
updateJob(id, payload)
deleteJob(id)
listJobApplications(jobId, query)
getApplication(id)
moveApplicationStage(id, payload)
addApplicationNote(id, payload)
listStages()
createStage(payload)
updateStage(id, payload)
deleteStage(id)
listCategories()
createCategory(payload)
updateCategory(id, payload)
deleteCategory(id)
listCustomQuestions()
createCustomQuestion(payload)
updateCustomQuestion(id, payload)
deleteCustomQuestion(id)
```

**File:** `lib/hooks/dashboard/useRecruitment.ts`

Query key factory:
```typescript
export const recruitmentKeys = {
  jobs: { all: ['jobs'] as const, list: (q) => [..., q], detail: (id) => [..., id] },
  applications: { detail: (id) => ['applications', id] as const },
  stages: { all: ['stages'] as const },
  categories: { all: ['categories'] as const },
  customQuestions: { all: ['custom-questions'] as const },
};
```

Hooks: `useJobs`, `useJob`, `useCreateJob`, `useUpdateJob`, `useDeleteJob`, `useJobApplications`, `useApplication`, `useUpdateApplicationStage`, `useAddApplicationNote`, `useStages`, `useCreateStage`, `useUpdateStage`, `useDeleteStage`, `useCategories`, `useCreateCategory`, `useUpdateCategory`, `useDeleteCategory`, `useCustomQuestions`, `useCreateCustomQuestion`, `useUpdateCustomQuestion`, `useDeleteCustomQuestion`.

### Phase 2 — Jobs List Page

**Server component** `jobs/page.tsx`:
- `await apiFetch('/admin/recruitment/jobs?page=1&per_page=15', {}, locale)` for initial data
- Pass `initialData` + `initialMeta` to `JobsPageClient`

**Client component** `jobs-page-client.tsx`:
- URL-driven filters: `search`, `status`, `department_id`, `category_id` via `useSearchParams` (wrap in `<Suspense>`)
- 300ms debounce on search input
- `useJobs(filters)` with `initialData` from server
- Renders `<JobsTable>`, "Create Job" button, "Manage Categories" button, "Manage Stages" button

**`JobsTable` columns:** Title, Category, Department, Work Type + Work Mode badges, Experience Level, Status (`StatusBadge`), Applications Count, Date Range, Actions dropdown (View, Edit, Close/Reopen, Delete)

### Phase 3 — Job Form (Create & Edit)

**`JobForm` sections:**
1. Basic Info: title, category (select), department (combobox), position (combobox filtered by dept), work_type (select), work_mode (select), experience_level (select)
2. Description: short_description, long_description, requirements, benefits
3. Settings: start_date (DatePicker with captionLayout="dropdown"), end_date, status
4. Custom Questions: `<CustomQuestionSelect>` combobox + "Manage Questions" button → `<CustomQuestionDialog>`

**Create page:** `JobForm` with empty defaults, on success redirect to `/recruitment/jobs/:id` with success toast.
**Edit page:** Server fetch job → pass as `defaultValues`, on success redirect to job detail.

### Phase 4 — Job Detail & Kanban

**Server component** `jobs/[id]/page.tsx`:
- Parallel fetch: `getJob(id)`, `listStages()`, `listJobApplications(id, { per_page: 100 })`
- Renders `<JobDetail>` + `<ApplicationKanban>`

**`ApplicationKanban`:**
- Groups applications by `stage.id` → `KanbanColumn[]`
- `DndContext` wraps all columns
- Each column is a `useDroppable` area keyed by `stage.id`
- Each `<ApplicationCard>` is `useDraggable` with `data: { stageId: stage.id }`
- `onDragEnd`: if `over.id !== active.data.current.stageId`, call `useUpdateApplicationStage`
- Optimistic update: move card to new column immediately, revert on error
- RTL: `flex-row-reverse` when `locale === 'ar'`
- `<DragOverlay>` renders a semi-transparent `<ApplicationCard isDragging />`

**`PipelineStagesDialog` reorder:** `@dnd-kit/sortable` for stage list. `onDragEnd` computes new `order` for each stage, fires `PUT /stages/:id` per changed stage sequentially.

### Phase 5 — Application Detail

**Server component** `applications/[id]/page.tsx`:
- `await getApplication(id)` with locale
- Passes full `application` to `<ApplicationDetail>`

**`ApplicationDetail` sections:**
1. Header: applicant `first_name + last_name`, email, phone, LinkedIn, CV download (if `cv` present)
2. `<StageProgressBar stages={allStages} currentStageId={application.stage.id} />`
3. Answers: `application.answers` as question/answer pairs
4. `<NotesTimeline notes={application.notes} applicationId={application.id} />` — notes list + add form
5. ~~Stage History~~ — omitted (not in API)

Action bar: "Move to Next Stage" (confirm → `useUpdateApplicationStage`), "Reject" (move to rejected stage)

### Phase 6 — Dialogs

**`JobCategoryDialog`:** list + inline add (name + description) + edit + delete with ConfirmDialog
**`PipelineStagesDialog`:** sortable list (dnd-kit) + add stage form + per-stage edit + delete
**`CustomQuestionDialog`:** list + add (question_text, question_type, options if select/checkbox, is_required) + edit + delete

### Phase 7 — i18n

Add all keys to `apps/web/messages/en.json` under `recruitment`:
```json
{
  "recruitment": {
    "page_title": "Recruitment",
    "jobs_title": "Job Openings",
    "create_job": "Create Job",
    "manage_categories": "Manage Categories",
    "manage_stages": "Manage Pipeline",
    "table": { "col_title": "...", "col_category": "...", ... },
    "status": { "draft": "...", "open": "...", "closed": "...", "archived": "..." },
    "work_type": { "full_time": "...", "part_time": "...", ... },
    "work_mode": { "remote": "...", "onsite": "...", "hybrid": "..." },
    "experience": { "entry": "...", "junior": "...", ... },
    "form": { ... },
    "kanban": { ... },
    "application": { ... },
    "categories": { ... },
    "stages": { ... },
    "questions": { ... },
    "toasts": { ... }
  }
}
```

Add matching Arabic keys in `apps/web/messages/ar.json`. Both files must have identical key sets.

---

## Complexity Tracking

| Item | Complexity | Justification |
|---|---|---|
| Kanban drag-and-drop (dnd-kit) | High | Library integration + RTL flip + optimistic updates + revert-on-error |
| Stage reorder (no bulk endpoint) | Medium | Per-stage PUT calls with optimistic local reorder |
| Job form with position combobox | Medium | Position list must be filtered by selected department |
| Custom question attachment | Medium | Two-step: manage questions separately, attach via combobox |
| No stage_history | Low | Section omitted — no workaround needed |
