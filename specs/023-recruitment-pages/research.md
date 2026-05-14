# M023 — Research

## 1. API URL structure

**Decision:** All recruitment endpoints are prefixed with `/admin/recruitment/` — not `/admin/`.
**Rationale:** M09 controller uses `@Controller('admin/recruitment/jobs')`, etc. The spec had wrong URLs.
**Resolved paths:**
- Jobs: `/admin/recruitment/jobs`
- Stages: `/admin/recruitment/stages`
- Applications: `/admin/recruitment/applications`
- Categories: `/admin/recruitment/categories`
- Custom questions: `/admin/recruitment/custom-questions`

## 2. Custom questions — standalone entity, not inline form fields

**Decision:** Custom questions are managed via a separate CRUD dialog (`CustomQuestionDialog`). The job form attaches existing questions by sending `custom_question_ids: uuid[]`. A combobox lets the admin select from active questions.
**Rationale:** `CreateJobOpeningSchema` takes `custom_question_ids`, not inline question objects. Custom questions have their own controller at `/admin/recruitment/custom-questions`.
**Impact on form:** Job form Section 4 is a multi-select combobox + "Manage Questions" button → `CustomQuestionDialog`. No `useFieldArray` needed for inline creation.

## 3. Work type vs work mode — two separate fields

**Decision:** Job form exposes two separate selects:
- `work_type`: employment contract (`full_time | part_time | contract | internship`) — required
- `work_mode`: location (`remote | onsite | hybrid`) — optional
**Rationale:** DTO schema has both fields independently. The spec incorrectly showed `on_site/remote/hybrid` as `work_type` values.

## 4. Stage reorder — no bulk endpoint

**Decision:** `PipelineStagesDialog` calls `PUT /admin/recruitment/stages/:id` individually for each affected stage when the user drags to reorder.
**Rationale:** No bulk reorder endpoint exists. Only individual `PUT :id` with an `order` field.
**Implementation:** On `onDragEnd`, compute new order for affected stages and fire sequential `PATCH` calls. Optimistic UI updates the local list immediately; errors revert.

## 5. stage_history — not available

**Decision:** `ApplicationDetail` omits the Stage History section entirely.
**Rationale:** `serializeApplication()` does not include stage history. The `JobApplicationResource` type has no `stage_history` field. Backend gap — deferred.

## 6. Close/Reopen job — uses standard PUT

**Decision:** "Close Job" calls `PUT /admin/recruitment/jobs/:id` with `{ status: 'closed' }`. "Reopen Job" calls with `{ status: 'open' }`. No dedicated endpoint.

## 7. @dnd-kit — installed

**Decision:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` are installed in `apps/web`. No install step needed during implementation.
**Pattern for Kanban:** `DndContext` wraps the board. Each stage column is a `useDroppable` target. Each card is `useDraggable`. On `onDragEnd`, call `useUpdateApplicationStage` mutation if `over.id !== active.data.current.stageId`.

## 8. RTL Kanban layout

**Decision:** Use CSS `flex-row-reverse` on the stage columns container when `dir="rtl"` — detected via `useLocale()` from next-intl.
**Rationale:** Arabic is RTL. Columns should flow right-to-left. Using `direction: rtl` on the scroll container also works but `flex-row-reverse` is more predictable with horizontal scroll.

## 9. experience_level enum — includes 'entry'

**Decision:** Form select shows 5 options: `entry | junior | mid | senior | lead`.
**Rationale:** DTO and `@hrm/types` both include `entry`. The spec omitted it.

## 10. Existing patterns to follow

- **Page structure:** Server component (`page.tsx`) → fetches initial data → passes to `*-page-client.tsx` (`'use client'`)
- **API client:** `apiFetch` for client-side hooks, `apiFetch` with locale for server components
- **Hook pattern:** Query key factory + separate `useX` hooks per operation (see `useAttendance.ts`, `useWorkPlans.ts`)
- **Form pattern:** `zodResolver` + `react-hook-form` + shadcn/ui form primitives
- **Toast:** `useUIStore().pushToast()` — never sonner directly

## 11. Missing @hrm/types entries

`JobApplicationResource` in `packages/types/src/recruitment.ts` does not have:
- `stage_history` (deferred — not in API)

All other types (`JobOpeningResource`, `JobOpeningListResource`, `JobStageResource`, `JobCategoryResource`, `CustomQuestionResource`, `ApplicationNoteResource`) are complete and accurate.

## 12. Sidebar nav fixed

`nav-links.ts` updated from `/recruitment` → `/recruitment/jobs`. No redirect page needed.
