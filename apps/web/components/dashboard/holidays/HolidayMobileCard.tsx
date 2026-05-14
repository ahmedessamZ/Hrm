'use client';

import { useLocale, useTranslations } from 'next-intl';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { HOLIDAY_TYPE_BADGE_CLASS } from './holiday-utils';
import { formatDate } from '@/lib/date';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { HolidayResource } from '@hrm/types';

interface Props {
  holiday: HolidayResource;
  onEdit: (h: HolidayResource) => void;
  onDelete: (h: HolidayResource) => void;
}

export function HolidayMobileCard({ holiday, onEdit, onDelete }: Props) {
  const locale = useLocale();
  const t = useTranslations('holidays');
  const tType = useTranslations('holidays.typeOptions');
  const tBadges = useTranslations('holidays.badges');
  const tCommon = useTranslations('common');
  const { can } = usePermission();

  const dateLabel =
    holiday.end_date && holiday.end_date !== holiday.date
      ? `${formatDate(holiday.date, locale)} – ${formatDate(holiday.end_date, locale)}`
      : formatDate(holiday.date, locale);

  const showActions =
    can(PERMISSIONS.HOLIDAYS_UPDATE) || can(PERMISSIONS.HOLIDAYS_DELETE);

  return (
    <Card className={cn(!holiday.is_active && 'opacity-60')}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              // Dynamic color routed through a CSS variable — see HolidayTable.tsx
              // for the same pattern; keeps styling.md "no inline colors" rule.
              className="inline-block h-2.5 w-2.5 rounded-full shrink-0 bg-[var(--holiday-dot)]"
              style={{ ['--holiday-dot' as string]: holiday.color }}
              aria-hidden="true"
            />
            <span className="font-medium truncate">{holiday.name}</span>
            {!holiday.is_active && (
              <StatusBadge
                status="inactive"
                label={tBadges('inactive')}
                colorMap={{ inactive: 'bg-muted text-muted-foreground' }}
              />
            )}
          </div>
          {showActions && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={tCommon('actions')}
                render={<Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" />}
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {can(PERMISSIONS.HOLIDAYS_UPDATE) && (
                  <DropdownMenuItem onClick={() => onEdit(holiday)}>
                    <Pencil className="me-2 h-4 w-4" />
                    {tCommon('edit')}
                  </DropdownMenuItem>
                )}
                {can(PERMISSIONS.HOLIDAYS_DELETE) && (
                  <DropdownMenuItem
                    onClick={() => onDelete(holiday)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="me-2 h-4 w-4" />
                    {tCommon('delete')}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div className="text-sm text-muted-foreground">{dateLabel}</div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className={cn('border-0', HOLIDAY_TYPE_BADGE_CLASS[holiday.type])}>
            {tType(holiday.type)}
          </Badge>
          <StatusBadge
            status={holiday.is_recurring ? 'recurring' : 'one_time'}
            label={holiday.is_recurring ? tBadges('recurring') : tBadges('oneTime')}
          />
          {!holiday.is_paid && (
            <Badge variant="outline">{tBadges('unpaid')}</Badge>
          )}
        </div>

        {holiday.departments === null ? (
          <Badge variant="outline">{tBadges('companyWide')}</Badge>
        ) : holiday.departments.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {holiday.departments.slice(0, 3).map((d) => (
              <Badge key={d.id} variant="secondary" className="text-xs">
                {d.name}
              </Badge>
            ))}
            {holiday.departments.length > 3 && (
              <Badge variant="outline" className="text-xs">
                {t('table.moreDepartments', { count: holiday.departments.length - 3 })}
              </Badge>
            )}
          </div>
        ) : null}

        {holiday.description && (
          <p className="text-sm text-muted-foreground line-clamp-2">
            {holiday.description}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
