'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDateTime } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { NotificationResource } from '@hrm/types';

interface DeptLookup {
  id: string;
  name: string;
}
interface EmployeeLookup {
  id: string;
  name: string;
}

interface Props {
  notification: NotificationResource;
  isOpen: boolean;
  onToggle: () => void;
  /**
   * Hoisted from the parent (`NotificationList`) so the cache lookup hooks
   * (`useDepartments`/`useEmployeesSelect`) run ONCE per page, not once per card.
   * The Maps below are memoized at the list level too.
   */
  departments: DeptLookup[];
  employees: EmployeeLookup[];
}

const MAX_TARGET_NAMES = 10;

function targetStatusKey(target: NotificationResource['target_type']): string {
  switch (target) {
    case 'all':
      return 'target_all';
    case 'department':
      return 'target_department';
    case 'individual':
      return 'target_individual';
    case 'position':
      return 'target_individual'; // R2 fallback (not exposed in M26 UI)
    default:
      return 'target_all';
  }
}

export function NotificationCard({
  notification,
  isOpen,
  onToggle,
  departments,
  employees,
}: Props) {
  const locale = useLocale();
  const tCard = useTranslations('notifications.card');
  const tType = useTranslations('notifications.type');
  const tTarget = useTranslations('notifications.targetType');

  const targetDetail = useMemo(() => {
    if (notification.target_type === 'all') {
      return { kind: 'all' as const, names: [] };
    }
    if (notification.target_type === 'department') {
      const lookup = new Map(departments.map((d) => [d.id, d.name]));
      const names = notification.target_ids
        .map((id) => lookup.get(id))
        .filter((n): n is string => Boolean(n));
      return { kind: 'department' as const, names };
    }
    if (notification.target_type === 'individual') {
      const lookup = new Map(employees.map((e) => [e.id, e.name]));
      const names = notification.target_ids
        .map((id) => lookup.get(id))
        .filter((n): n is string => Boolean(n));
      return { kind: 'individual' as const, names };
    }
    // R2 fallback — `position` has no UI surface in M26
    return { kind: 'unknown' as const, names: [] };
  }, [notification.target_type, notification.target_ids, departments, employees]);

  const visibleNames = targetDetail.names.slice(0, MAX_TARGET_NAMES);
  const overflow = targetDetail.names.length - visibleNames.length;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <button
          type="button"
          onClick={onToggle}
          className="w-full text-start space-y-2"
          aria-expanded={isOpen}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-medium truncate">{notification.title}</h3>
                <StatusBadge
                  status={targetStatusKey(notification.target_type)}
                  label={tTarget(
                    notification.target_type === 'position'
                      ? 'individual'
                      : notification.target_type,
                  )}
                />
                <Badge variant="outline" className="text-xs">
                  {tType(notification.type)}
                </Badge>
              </div>
              <p
                className={cn(
                  'text-sm text-muted-foreground',
                  !isOpen && 'line-clamp-2',
                )}
              >
                {notification.body}
              </p>
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-muted-foreground transition-transform shrink-0 mt-1',
                isOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              {tCard('recipients', {
                count: notification.recipients_count,
              })}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tCard('sentBy', { name: notification.sent_by.name })}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tCard('sentAt', {
                date: formatDateTime(notification.created_at, locale),
              })}
            </span>
          </div>
        </button>

        {isOpen && (
          <div className="space-y-3 border-t pt-3">
            {targetDetail.kind === 'all' && (
              <p className="text-sm text-muted-foreground">
                {tCard('targetSummaryAll')}
              </p>
            )}
            {targetDetail.kind === 'department' && visibleNames.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {tCard('targetSummaryDepartments', {
                    count: targetDetail.names.length,
                  })}
                </p>
                <div className="flex flex-wrap gap-1">
                  {visibleNames.map((name) => (
                    <Badge key={name} variant="secondary" className="text-xs">
                      {name}
                    </Badge>
                  ))}
                  {overflow > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {tCard('moreTargets', { count: overflow })}
                    </Badge>
                  )}
                </div>
              </div>
            )}
            {targetDetail.kind === 'individual' && visibleNames.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {tCard('targetSummaryIndividuals', {
                    count: targetDetail.names.length,
                  })}
                </p>
                <div className="flex flex-wrap gap-1">
                  {visibleNames.map((name) => (
                    <Badge key={name} variant="secondary" className="text-xs">
                      {name}
                    </Badge>
                  ))}
                  {overflow > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {tCard('moreTargets', { count: overflow })}
                    </Badge>
                  )}
                </div>
              </div>
            )}
            {targetDetail.kind === 'unknown' && (
              <p className="text-sm text-muted-foreground italic">
                {tCard('unknownTarget')}
              </p>
            )}

            {/* Stats row */}
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <div>
                <span className="text-muted-foreground me-1">
                  {tCard('stats.recipients')}:
                </span>
                <span className="font-medium">
                  {formatNumber(notification.recipients_count, locale)}
                </span>
              </div>
              {typeof notification.read_count === 'number' && (
                <div>
                  <span className="text-muted-foreground me-1">
                    {tCard('stats.read')}:
                  </span>
                  <span className="font-medium">
                    {formatNumber(notification.read_count, locale)}
                  </span>
                </div>
              )}
              {typeof notification.unread_count === 'number' && (
                <div>
                  <span className="text-muted-foreground me-1">
                    {tCard('stats.unread')}:
                  </span>
                  <span className="font-medium">
                    {formatNumber(notification.unread_count, locale)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
