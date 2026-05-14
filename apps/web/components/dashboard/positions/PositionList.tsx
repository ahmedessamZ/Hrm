'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { PositionRowActions } from './PositionRowActions';
import type { PositionResource, PositionDepartmentRef } from '@hrm/types';

interface PositionListProps {
  data: PositionResource[];
  isLoading: boolean;
  onEdit: (position: PositionResource) => void;
  onDelete: (position: PositionResource) => void;
  onToggleActive: (position: PositionResource) => void;
  onAddPosition?: () => void;
}

interface DepartmentGroup {
  department: PositionDepartmentRef;
  items: PositionResource[];
}

function groupByDepartment(positions: PositionResource[]): DepartmentGroup[] {
  const map = new Map<string, DepartmentGroup>();
  for (const pos of positions) {
    const key = pos.department.id;
    if (!map.has(key)) {
      map.set(key, { department: pos.department, items: [] });
    }
    map.get(key)!.items.push(pos);
  }
  return Array.from(map.values());
}

function PositionListSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, gi) => (
        <div key={gi} className="rounded-md border">
          <Skeleton className="h-10 w-full rounded-b-none" />
          <div className="p-2 space-y-2">
            {Array.from({ length: 3 }).map((_, ri) => (
              <Skeleton key={ri} className="h-12 w-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PositionList({
  data,
  isLoading,
  onEdit,
  onDelete,
  onToggleActive,
  onAddPosition,
}: PositionListProps) {
  const t = useTranslations('positions');

  if (isLoading && data.length === 0) {
    return <PositionListSkeleton />;
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={t('empty_title')}
        action={onAddPosition ? { label: t('empty_cta'), onClick: onAddPosition } : undefined}
      />
    );
  }

  const groups = groupByDepartment(data);

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <details key={group.department.id} className="group rounded-md border" open>
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-medium hover:bg-accent">
            <span>
              {t('group_header', {
                department: group.department.name,
                count: group.items.length,
              })}
            </span>
            <ChevronDown
              className="h-4 w-4 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="divide-y">
            {group.items.map((pos) => (
              <div
                key={pos.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="font-medium">{pos.name}</span>
                  <StatusBadge
                    status={pos.is_active ? 'active' : 'inactive'}
                    label={pos.is_active ? t('active') : t('inactive')}
                  />
                </div>
                <PositionRowActions
                  row={pos}
                  onEdit={() => onEdit(pos)}
                  onDelete={() => onDelete(pos)}
                  onToggleActive={() => onToggleActive(pos)}
                />
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
