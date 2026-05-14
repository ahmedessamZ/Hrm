'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useDroppable } from '@dnd-kit/core';
import { Badge } from '@/components/ui/badge';
import { ApplicationCard } from './ApplicationCard';
import { useUpdateApplicationStage } from '@/lib/hooks/dashboard/useRecruitment';
import { cn } from '@/lib/utils';
import type { JobStageResource, JobApplicationListResource } from '@hrm/types';

interface ApplicationKanbanProps {
  stages: JobStageResource[];
  applications: JobApplicationListResource[];
  jobId: string;
}

interface KanbanColumn {
  stage: JobStageResource;
  applications: JobApplicationListResource[];
}

interface DroppableColumnProps {
  column: KanbanColumn;
  activeId: string | null;
}

function DroppableColumn({ column, activeId }: DroppableColumnProps) {
  const t = useTranslations('recruitment');
  const { setNodeRef, isOver } = useDroppable({ id: column.stage.id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-lg border bg-muted/30 p-3',
        isOver && 'ring-2 ring-primary'
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {column.stage.color && (
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0 bg-[var(--stage-color)]"
              style={{ '--stage-color': column.stage.color } as React.CSSProperties}
            />
          )}
          <span className="text-sm font-medium">{column.stage.name}</span>
        </div>
        <Badge variant="secondary" className="text-xs">
          {column.applications.length}
        </Badge>
      </div>

      <div className="flex flex-col gap-2 min-h-20">
        {column.applications.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-6">
            {t('kanban.no_applications')}
          </p>
        ) : (
          column.applications.map((app) => (
            <ApplicationCard
              key={app.id}
              application={app}
              isDragging={app.id === activeId}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function ApplicationKanban({ stages, applications, jobId: _jobId }: ApplicationKanbanProps) {
  const t = useTranslations('recruitment');
  const moveStage = useUpdateApplicationStage();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [optimisticApps, setOptimisticApps] = useState(applications);
  useEffect(() => { setOptimisticApps(applications); }, [applications]);

  const sortedStages = [...stages].sort((a, b) => a.order - b.order);

  const columns: KanbanColumn[] = sortedStages.map((stage) => ({
    stage,
    applications: optimisticApps.filter((app) => app.stage.id === stage.id),
  }));

  const activeApplication = activeId
    ? optimisticApps.find((a) => a.id === activeId)
    : null;

  function handleDragStart(event: DragStartEvent) {
    setActiveId(event.active.id as string);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const newStageId = over.id as string;
    const oldStageId = active.data.current?.stageId as string;
    if (newStageId === oldStageId) return;

    const newStage = stages.find((s) => s.id === newStageId);
    if (!newStage) return;

    // Optimistic update
    const prev = optimisticApps;
    setOptimisticApps((apps) =>
      apps.map((app) =>
        app.id === active.id
          ? { ...app, stage: { id: newStageId, name: newStage.name, color: newStage.color } }
          : app
      )
    );

    moveStage.mutate(
      { id: active.id as string, payload: { stage_id: newStageId } },
      {
        onError: () => {
          // Revert on error
          setOptimisticApps(prev);
        },
      }
    );
  }

  if (stages.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {t('empty.no_stages')}
      </p>
    );
  }

  return (
    <DndContext
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-4 rtl:flex-row-reverse">
        {columns.map((col) => (
          <DroppableColumn key={col.stage.id} column={col} activeId={activeId} />
        ))}
      </div>

      <DragOverlay>
        {activeApplication ? (
          <ApplicationCard application={activeApplication} isDragging />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
