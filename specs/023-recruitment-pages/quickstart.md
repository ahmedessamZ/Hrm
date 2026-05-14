# M023 — Quickstart

## Prerequisites

- M019 (Dashboard Shell) merged and running
- M009 (Recruitment API) complete — all endpoints available
- Local PostgreSQL running with seed data (at least one department, position, and pipeline stage)
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` installed in `apps/web` ✅

## Dev Environment

```bash
# 1. Start local PostgreSQL (Docker or local)
docker start hrm_postgres   # if using Docker setup

# 2. Start the monorepo
pnpm dev

# API: http://localhost:3001/api/v1
# Web: http://localhost:3000
```

## Navigating to M023 pages

```
http://localhost:3000/en/recruitment/jobs         # Jobs list
http://localhost:3000/en/recruitment/jobs/new      # Create job
http://localhost:3000/en/recruitment/jobs/:id      # Job detail + Kanban
http://localhost:3000/en/recruitment/jobs/:id/edit # Edit job
http://localhost:3000/en/recruitment/applications/:id  # Application detail
```

## Key API calls to verify before implementing

```bash
# List jobs
curl http://localhost:3001/api/v1/admin/recruitment/jobs \
  -H "Cookie: hrm_access_token=<token>"

# List stages (needed for Kanban)
curl http://localhost:3001/api/v1/admin/recruitment/stages \
  -H "Cookie: hrm_access_token=<token>"

# List categories
curl http://localhost:3001/api/v1/admin/recruitment/categories \
  -H "Cookie: hrm_access_token=<token>"

# List custom questions
curl http://localhost:3001/api/v1/admin/recruitment/custom-questions \
  -H "Cookie: hrm_access_token=<token>"
```

## Implementation order

Implement in this order to minimize blocked work:

1. `lib/api/dashboard/recruitment.ts` — API client functions (no deps)
2. `lib/hooks/dashboard/useRecruitment.ts` — TanStack Query hooks (needs API client)
3. `JobsTable` + jobs list page (uses hooks, no Kanban)
4. `JobForm` + create/edit pages (uses hooks + departments/positions select)
5. `ApplicationKanban` + `ApplicationCard` + job detail page (uses @dnd-kit)
6. `ApplicationDetail` page (standalone)
7. `JobCategoryDialog` + `PipelineStagesDialog` + `CustomQuestionDialog` (dialogs, can be parallel)

## @dnd-kit pattern for Kanban

```tsx
import { DndContext, DragOverlay, closestCenter } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';

function ApplicationKanban({ stages, applications }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const moveStage = useUpdateApplicationStage();

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over || active.id === over.id) return;

    const newStageId = over.id as string;
    const oldStageId = active.data.current?.stageId as string;
    if (newStageId === oldStageId) return;

    moveStage.mutate({ id: active.id as string, payload: { stage_id: newStageId } });
  };

  return (
    <DndContext collisionDetection={closestCenter} onDragStart={(e) => setActiveId(e.active.id as string)} onDragEnd={handleDragEnd}>
      {/* stage columns here */}
      <DragOverlay>{activeId ? <ApplicationCard application={findApp(activeId)} isDragging /> : null}</DragOverlay>
    </DndContext>
  );
}
```

## RTL Kanban columns

```tsx
const locale = useLocale();
<div className={cn('flex gap-4 overflow-x-auto', locale === 'ar' && 'flex-row-reverse')}>
  {stages.map(stage => <KanbanColumn key={stage.id} stage={stage} />)}
</div>
```

## Stage reorder (no bulk endpoint)

```tsx
const handleStageReorder = async (reordered: JobStageResource[]) => {
  // Optimistically update local state first
  setLocalStages(reordered);
  // Fire individual PUTs for stages whose order changed
  const updates = reordered
    .filter((s, i) => s.order !== original[i].order)
    .map(s => updateStage.mutateAsync({ id: s.id, payload: { order: s.order } }));
  try {
    await Promise.all(updates);
  } catch {
    setLocalStages(original); // revert on error
  }
};
```

## Translation key namespace

All M023 translation keys go under `recruitment` and `work_plans` (stages) namespaces in:
- `apps/web/messages/en.json`
- `apps/web/messages/ar.json`

Both files MUST have identical key sets before PR.
