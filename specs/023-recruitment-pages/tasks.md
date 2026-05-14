# Tasks: M023 — Recruitment Pages

**Input**: `specs/023-recruitment-pages/`
**Branch**: `feature/m023-recruitment-pages`
**Plan**: `specs/023-recruitment-pages/plan.md`
**Spec**: `specs/023-recruitment-pages/spec.md`

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no shared dependencies)
- **[US1]**: Job Management — list, create, edit, delete, close/reopen
- **[US2]**: Application Kanban — job detail + drag-and-drop pipeline
- **[US3]**: Application Detail — full applicant view, notes, stage progress
- **[US4]**: Management Dialogs — categories, pipeline stages, custom questions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire the API client and query hooks — everything else depends on these.

- [X] T001 Create `apps/web/lib/api/dashboard/recruitment.ts` with all API client functions: `listJobs`, `createJob`, `getJob`, `updateJob`, `deleteJob`, `listJobApplications`, `getApplication`, `moveApplicationStage`, `addApplicationNote`, `listStages`, `createStage`, `updateStage`, `deleteStage`, `listCategories`, `createCategory`, `updateCategory`, `deleteCategory`, `listCustomQuestions`, `createCustomQuestion`, `updateCustomQuestion`, `deleteCustomQuestion` — all using `apiFetch` with correct `/admin/recruitment/*` URLs per contracts/recruitment.api.ts
- [X] T002 Create `apps/web/lib/hooks/dashboard/useRecruitment.ts` with `recruitmentKeys` query key factory and all TanStack Query hooks: `useJobs`, `useJob`, `useCreateJob`, `useUpdateJob`, `useDeleteJob`, `useJobApplications`, `useApplication`, `useUpdateApplicationStage`, `useAddApplicationNote`, `useStages`, `useCreateStage`, `useUpdateStage`, `useDeleteStage`, `useCategories`, `useCreateCategory`, `useUpdateCategory`, `useDeleteCategory`, `useCustomQuestions`, `useCreateCustomQuestion`, `useUpdateCustomQuestion`, `useDeleteCustomQuestion` — each with `onSuccess` invalidation and `useUIStore().pushToast()` for success/error feedback (never import sonner directly)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: i18n skeleton and shared component stubs that US1–US4 all reference.

- [X] T003 Add `recruitment` namespace skeleton to `apps/web/messages/en.json` covering all sub-namespaces: `page_title`, `jobs.*`, `table.*`, `status.*`, `work_type.*`, `work_mode.*`, `experience.*`, `form.*`, `kanban.*`, `application.*`, `categories.*`, `stages.*`, `questions.*`, `toasts.*` — every key needed by T004–T030 must be present before components are built
- [X] T004 Add matching Arabic `recruitment` namespace to `apps/web/messages/ar.json` with identical key set to T003 — identical structure, no missing keys (Constitution Principle VI gate)

---

## Phase 3: US1 — Job Management

**Story goal**: HR admins can list, search/filter, create, edit, close, and delete job openings.
**Independent test**: Navigate to `/recruitment/jobs` → jobs table renders; click "Create Job" → form submits → redirect to job detail.

- [X] T005 [US1] Create `apps/web/app/[locale]/(dashboard)/recruitment/jobs/page.tsx` as a server component: `await apiFetch('/admin/recruitment/jobs?page=1&per_page=15', {}, locale)` for initial data; passes `initialData`, `initialMeta` as props to `<JobsPageClient>`
- [X] T006 [US1] Create `apps/web/app/[locale]/(dashboard)/recruitment/jobs/jobs-page-client.tsx` (`'use client'`): reads `search`, `status`, `department_id`, `category_id` from `useSearchParams` (wrap component in `<Suspense>` in page.tsx); 300ms debounce on search; calls `useJobs(filters)` with `initialData`; renders `<JobsTable>` and toolbar buttons ("Create Job" → `/recruitment/jobs/new`, "Manage Categories" → `<JobCategoryDialog>`, "Manage Pipeline" → `<PipelineStagesDialog>`)
- [X] T007 [P] [US1] Create `apps/web/components/dashboard/recruitment/JobsTable.tsx`: TanStack Table with columns — Title (link to job detail), Category, Department, Work Type + Work Mode badges, Experience Level, Status (`StatusBadge`: open=green, closed=gray, draft=amber, archived=slate), Applications Count, Date Range, Actions dropdown (View, Edit, Close/Reopen with `ConfirmDialog`, Delete with `ConfirmDialog` destructive variant); uses `useUpdateJob` for close/reopen, `useDeleteJob` for delete; all column labels from `useTranslations('recruitment')`
- [X] T008 [US1] Create `apps/web/app/[locale]/(dashboard)/recruitment/jobs/new/page.tsx`: renders `<JobForm>` with empty defaults; on success from `useCreateJob` redirect to `/recruitment/jobs/:id` with success toast
- [X] T009 [US1] Create `apps/web/app/[locale]/(dashboard)/recruitment/jobs/[id]/edit/page.tsx`: server component fetches `getJob(id)` with locale; passes job as `defaultValues` to `<JobForm>`; on success from `useUpdateJob` redirect to `/recruitment/jobs/:id`
- [X] T010 [P] [US1] Create `apps/web/components/dashboard/recruitment/JobForm.tsx` (`'use client'`): 4-section form using `zodResolver` + `react-hook-form` + `CreateJobOpeningSchema` from `@hrm/dto`; Section 1 — title, category select (from `useCategories`), department combobox (from departments API `?per_page=200`), position combobox filtered by selected department (from positions API), `work_type` select (full_time/part_time/contract/internship), `work_mode` select (remote/onsite/hybrid, optional), `experience_level` select (entry/junior/mid/senior/lead); Section 2 — short_description (textarea, max 500), long_description (textarea), requirements (textarea), benefits (textarea); Section 3 — start_date DatePicker (`captionLayout="dropdown"` per project feedback, not default label layout), end_date DatePicker (optional, must be after start_date if set), status select (draft/open); Section 4 — `<CustomQuestionSelect>` combobox + "Manage Questions" button → `<CustomQuestionDialog>`; all labels from `useTranslations('recruitment')`; SelectTrigger must have `w-full`, SelectValue must have placeholder
- [X] T011 [P] [US1] Create `apps/web/components/dashboard/recruitment/CustomQuestionSelect.tsx` (`'use client'`): multi-select combobox using shadcn `Command`/`Popover` pattern; calls `useCustomQuestions()` to load available questions; displays selected questions as removable badges; emits `string[]` of selected IDs via `onChange`; all labels from `useTranslations('recruitment')`

---

## Phase 4: US2 — Application Kanban

**Story goal**: HR admins can view all applications for a job in a Kanban board and drag cards between pipeline stage columns to advance candidates.
**Independent test**: Open job detail → Kanban renders with stage columns; drag a card to a new column → `useUpdateApplicationStage` fires → card stays in new column.

- [X] T012 [US2] Create `apps/web/app/[locale]/(dashboard)/recruitment/jobs/[id]/page.tsx`: server component; parallel fetch via `Promise.allSettled` — `getJob(id)`, `listStages()`, `listJobApplications(id, { per_page: 100 })`; renders `<JobDetail job={job} />` above `<ApplicationKanban stages={stages} applications={applications} jobId={id} />`; wraps client components in `<Suspense>`
- [X] T013 [P] [US2] Create `apps/web/components/dashboard/recruitment/JobDetail.tsx`: displays job title + `StatusBadge`, category, department, position, work_type/work_mode badges, experience_level, date range, applications_count, short_description; action buttons — "Edit" → edit page, "Close Job"/"Reopen Job" → `ConfirmDialog` → `useUpdateJob({ status: 'closed'/'open' })`, "Delete" → `ConfirmDialog` destructive → `useDeleteJob` then redirect to jobs list; all labels from `useTranslations('recruitment')`
- [X] T014 [US2] Create `apps/web/components/dashboard/recruitment/ApplicationKanban.tsx` (`'use client'`): groups applications by `stage.id` into `KanbanColumn[]`; wraps board in `DndContext` from `@dnd-kit/core` with `closestCenter` collision detection; each column is `useDroppable({ id: stage.id })`; `onDragStart` sets `activeId`; `onDragEnd` — if `over.id !== active.data.current.stageId`, calls `useUpdateApplicationStage` with `{ stage_id: over.id as string }`; optimistic update moves card immediately, reverts on error; RTL: `flex-row-reverse` when `useLocale() === 'ar'`; horizontal scroll on overflow (`overflow-x-auto`); `<DragOverlay>` renders `<ApplicationCard isDragging />` while dragging; all labels from `useTranslations('recruitment')`
- [X] T015 [P] [US2] Create `apps/web/components/dashboard/recruitment/ApplicationCard.tsx`: renders inside Kanban column; uses `useDraggable({ id: application.id, data: { stageId: application.stage.id } })`; displays `first_name + last_name`, `applied_at` relative date, `applicant_email` (truncated), notes count badge (if `notes?.length > 0`); drag handle indicator; `onClick` navigates to `/recruitment/applications/:id`; `isDragging` prop reduces opacity to 40%; all text from `useTranslations('recruitment')`

---

## Phase 5: US3 — Application Detail

**Story goal**: HR admins can view full applicant information, read and add internal notes, see custom question answers, and advance or reject applications via stage controls.
**Independent test**: Navigate to `/recruitment/applications/:id` → header shows name/email/CV; notes list renders; add note form submits and appends new note to list.

- [X] T016 [US3] Create `apps/web/app/[locale]/(dashboard)/recruitment/applications/[id]/page.tsx`: server component; parallel fetch — `getApplication(id)`, `listStages()`; renders `<ApplicationDetail application={application} allStages={stages} />`
- [X] T017 [P] [US3] Create `apps/web/components/dashboard/recruitment/ApplicationDetail.tsx` (`'use client'`): Section 1 Header — `first_name + last_name` (bold), `applicant_email`, `applicant_phone`, LinkedIn icon-link (if `linkedin_url`), CV download button (if `cv` — use `cv.url` not a flat `cv_url` string); Section 2 — `<StageProgressBar allStages={allStages} currentStageId={application.stage.id} />`; Section 3 — `application.answers` rendered as question (`question_text`) / answer (`answer_text`) pairs; Section 4 — `<NotesTimeline notes={application.notes} applicationId={application.id} />`; NO Stage History section (not in API); Action bar — "Move to Next Stage" button (finds next stage by `order`, confirm dialog, calls `useUpdateApplicationStage`), "Reject" button (reject heuristic: prefer stage where `name.toLowerCase().includes('reject')`; if none, use the stage with the highest `order` value; confirm dialog, calls `useUpdateApplicationStage`); all labels from `useTranslations('recruitment')`
- [X] T018 [P] [US3] Create `apps/web/components/dashboard/recruitment/StageProgressBar.tsx`: horizontal stepper showing all pipeline stages sorted by `order`; current stage highlighted with primary color; completed stages (order < current) filled; future stages empty/gray; stage names as labels below each dot; accessible with `aria-current="step"`; all text from `useTranslations('recruitment')`
- [X] T019 [P] [US3] Create `apps/web/components/dashboard/recruitment/NotesTimeline.tsx` (`'use client'`): renders `ApplicationNoteResource[]` in chronological order; each note: `admin.name` (bold), `created_at` formatted via `formatDateTime(n.created_at, locale)`, `note` text (note field name — not `content`); "Add Note" form at bottom — textarea + submit button; calls `useAddApplicationNote` on submit; appends new note to list on success; auto-scrolls to bottom after note added; all labels from `useTranslations('recruitment')`

---

## Phase 6: US4 — Management Dialogs

**Story goal**: HR admins can manage job categories, pipeline stages (including reorder), and custom questions independently of job creation.
**Independent test**: Open "Manage Categories" → list shows; add category → appears in list; delete category → removed. Open "Manage Pipeline" → stages list with drag handles; drag to reorder → order persists. Open "Manage Questions" → add question → appears in CustomQuestionSelect combobox.

- [X] T020 [P] [US4] Create `apps/web/components/dashboard/recruitment/JobCategoryDialog.tsx` (`'use client'`): Dialog with list of categories from `useCategories()`; each row: name, description, edit pencil icon, delete trash icon (ConfirmDialog); inline add form at bottom — name input (required), description input (optional), submit button → `useCreateCategory`; edit mode — inline form replaces row text → `useUpdateCategory`; delete → `useDeleteCategory`; all labels from `useTranslations('recruitment')`
- [X] T021 [P] [US4] Create `apps/web/components/dashboard/recruitment/PipelineStagesDialog.tsx` (`'use client'`): Dialog with sortable stage list using `@dnd-kit/sortable` (`SortableContext` + `useSortable` per row); drag handle (GripVertical icon) per stage; `onDragEnd` — computes new `order` for each stage in reordered list, fires `useUpdateStage` per changed stage sequentially (no bulk endpoint); stage row shows name, color dot, applications_count badge; edit name inline; "Add Stage" form at bottom — name (required), order auto-assigned as `max(current orders) + 1`, optional color hex picker; delete with ConfirmDialog (disabled if `applications_count > 0`); all labels from `useTranslations('recruitment')`
- [X] T022 [P] [US4] Create `apps/web/components/dashboard/recruitment/CustomQuestionDialog.tsx` (`'use client'`): Dialog with list from `useCustomQuestions()`; each row: `question_text`, `question_type` badge, `is_required` indicator, edit/delete actions; add form — `question_text` input, `question_type` select (text/textarea/select/checkbox/date/file_upload/toggle), `options` field (shown only when type is select or checkbox — minimum 2 options, add/remove list), `is_required` toggle → `useCreateCustomQuestion`; edit row → `useUpdateCustomQuestion`; delete → `useDeleteCustomQuestion`; all labels from `useTranslations('recruitment')`

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: RTL verification, responsive layout, loading/empty states, missing i18n keys.

- [X] T023 Audit all M023 components for physical CSS violations (`ml-`, `mr-`, `pl-`, `pr-`) — replace with logical properties (`ms-`, `me-`, `ps-`, `pe-`); verify Kanban `flex-row-reverse` RTL path works in Arabic locale; verify chevron/arrow icons have `rtl:rotate-180` where directional
- [X] T024 [P] Add loading skeletons to `jobs-page-client.tsx` (table skeleton while `useJobs` is loading) and `ApplicationKanban.tsx` (skeleton columns while `useJobApplications` is loading) using shadcn `Skeleton` component
- [X] T025 [P] Add empty states to `JobsTable` ("No job openings match your filters" with reset-filters button) and `ApplicationKanban` columns ("No applicants yet" per empty column) — all text via `useTranslations('recruitment')`
- [X] T026 [P] Verify `apps/web/messages/en.json` and `apps/web/messages/ar.json` have identical key counts under `recruitment` namespace — fix any missing Arabic keys; ensure all ICU plural forms are correct for Arabic (zero/one/two/few/many/other where count varies)
- [X] T027 [P] Verify mobile responsiveness at 375px: jobs table horizontal scroll, job form sections stack vertically (`flex-col`), Kanban scrolls horizontally with `overflow-x-auto`, dialogs use full width with `max-w-full sm:max-w-lg`
- [X] T028 [P] Add `<Suspense fallback={<JobsTableSkeleton />}>` wrapper around `<JobsPageClient>` in `apps/web/app/[locale]/(dashboard)/recruitment/jobs/page.tsx` (required for `useSearchParams` in Next.js 15 App Router); add similar Suspense to any other client component in this module that calls `useSearchParams`
- [X] T029 Verify `SelectValue` has placeholder and `SelectTrigger` has `w-full` on all Select fields in `JobForm` (per project select consistency rule — missing placeholder = broken empty trigger)
- [X] T030 Verify DatePicker fields in `JobForm` use `captionLayout="dropdown"` with `fromYear` and `toYear` bounds (per project DatePicker feedback — never default label layout)

---

## Dependency Graph

```
T001 (API client)
 └─► T002 (hooks)
      ├─► T003/T004 (i18n skeleton) — parallel
      └─► Phase 3 (US1) — all depend on T001+T002+T003+T004
           ├─► T005 (jobs page server)
           │    └─► T006 (jobs page client) → T007 (JobsTable)
           ├─► T008 (create page) → T010 (JobForm) → T011 (CustomQuestionSelect)
           └─► T009 (edit page) → T010 (JobForm, shared)
      Phase 3 complete ──► Phase 4 (US2)
           ├─► T012 (job detail page) → T013 (JobDetail) + T014 (ApplicationKanban) → T015 (ApplicationCard)
      Phase 4 complete ──► Phase 5 (US3)
           ├─► T016 (application page) → T017 (ApplicationDetail) + T018 (StageProgressBar) + T019 (NotesTimeline)
      Phase 3+4 hooks complete ──► Phase 6 (US4) [parallel with Phase 5]
           ├─► T020 (JobCategoryDialog) [P]
           ├─► T021 (PipelineStagesDialog) [P]
           └─► T022 (CustomQuestionDialog) [P]
      All phases ──► Phase 7 (Polish) [T023–T030]
```

## Parallel Opportunities

| Group | Tasks | Can run in parallel |
|---|---|---|
| i18n skeleton | T003, T004 | Together (en + ar) |
| Table + form | T007, T010, T011 | After T002+T003+T004 |
| Job detail components | T013, T014, T015 | Together (after T012) |
| Application components | T017, T018, T019 | Together (after T016) |
| Management dialogs | T020, T021, T022 | All three together |
| Polish | T023–T030 | All after Phase 6 |

## Implementation Strategy

**MVP scope (US1 only — deliverable increment):**
T001 → T002 → T003+T004 → T005+T006+T007+T008+T009+T010+T011

This delivers: jobs list with search/filter, create job, edit job, delete/close job — fully functional without Kanban.

**Full delivery order:** US1 → US2 → US3+US4 (parallel) → Polish

## Summary

| Phase | User Story | Tasks | Count |
|---|---|---|---|
| Phase 1 | Setup | T001–T002 | 2 |
| Phase 2 | Foundational | T003–T004 | 2 |
| Phase 3 | US1 — Job Management | T005–T011 | 7 |
| Phase 4 | US2 — Application Kanban | T012–T015 | 4 |
| Phase 5 | US3 — Application Detail | T016–T019 | 4 |
| Phase 6 | US4 — Management Dialogs | T020–T022 | 3 |
| Phase 7 | Polish | T023–T030 | 8 |
| **Total** | | **T001–T030** | **30** |
