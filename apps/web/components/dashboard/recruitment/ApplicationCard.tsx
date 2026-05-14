'use client';

import { useTranslations } from 'next-intl';
import { GripVertical } from 'lucide-react';
import { useDraggable } from '@dnd-kit/core';
import { Link } from '@/i18n/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { JobApplicationListResource } from '@hrm/types';

interface ApplicationCardProps {
  application: JobApplicationListResource;
  isDragging?: boolean;
}

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

export function ApplicationCard({ application, isDragging = false }: ApplicationCardProps) {
  const t = useTranslations('recruitment');

  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: application.id,
    data: { stageId: application.stage.id },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <Card
        className={cn(
          'cursor-pointer transition-all',
          isDragging && 'opacity-40 shadow-lg ring-2 ring-primary'
        )}
      >
        <CardContent className="p-3">
          <div className="flex items-start gap-2">
            {/* Drag handle */}
            <button
              {...listeners}
              className="mt-0.5 cursor-grab touch-none text-muted-foreground hover:text-foreground active:cursor-grabbing"
              aria-label={t('kanban.dragHandle')}
              tabIndex={-1}
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link
              href={`/recruitment/applications/${application.id}`}
              className="min-w-0 flex-1 space-y-1"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="font-medium leading-tight">
                {application.first_name} {application.last_name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {application.applicant_email}
              </p>
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  {t('kanban.applied', { count: daysSince(application.applied_at) })}
                </p>
              </div>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
