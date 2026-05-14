'use client';

import { MoreHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { Pagination } from '@/components/shared/Pagination';
import { usePermission, M21_PERMISSIONS } from '@/lib/hooks/usePermission';
import type { WorkPlanResource, WorkingDay } from '@hrm/types';

interface Props {
  data: WorkPlanResource[];
  pageIndex: number;
  pageCount: number;
  pageSize: number;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onDelete: (row: WorkPlanResource) => void;
}

const DAY_ORDER: WorkingDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export function WorkPlanTable({
  data,
  pageIndex,
  pageCount,
  pageSize,
  isLoading,
  onPageChange,
  onPageSizeChange,
  onDelete,
}: Props) {
  const t = useTranslations('work_plans');
  const tDays = useTranslations('work_plans.days');
  const router = useRouter();
  const { can } = usePermission();
  const canEdit = can(M21_PERMISSIONS.WORK_PLANS_UPDATE);
  const canDelete = can(M21_PERMISSIONS.WORK_PLANS_DELETE);
  const showActions = canEdit || canDelete;

  const renderDays = (days: WorkingDay[]) => {
    const sorted = DAY_ORDER.filter((d) => days.includes(d));
    return sorted.map((d) => tDays(`${d}_short` as const)).join(', ');
  };

  return (
    <div className="flex flex-col gap-2">
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('table.col_name')}</TableHead>
              <TableHead>{t('table.col_start')}</TableHead>
              <TableHead>{t('table.col_end')}</TableHead>
              <TableHead>{t('table.col_grace')}</TableHead>
              <TableHead>{t('table.col_days')}</TableHead>
              <TableHead>{t('table.col_employees')}</TableHead>
              {showActions && <TableHead className="w-12"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: pageSize }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {Array.from({ length: 6 + (showActions ? 1 : 0) }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6 + (showActions ? 1 : 0)}>
                  <EmptyState title={t('table.empty')} />
                </TableCell>
              </TableRow>
            ) : (
              data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="tabular-nums">{row.start_time}</TableCell>
                  <TableCell className="tabular-nums">{row.end_time}</TableCell>
                  <TableCell className="tabular-nums">{row.grace_period_minutes}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {renderDays(row.working_days)}
                  </TableCell>
                  <TableCell className="tabular-nums">{row.employees_count}</TableCell>
                  {showActions && (
                    <TableCell className="text-end">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
                          aria-label={t('actions.menu_label')}
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canEdit && (
                            <DropdownMenuItem onClick={() => router.push(`/attendance/work-plans/${row.id}/edit`)}>
                              {t('actions.edit')}
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem onClick={() => onDelete(row)}>
                              {t('actions.delete')}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination
        pageIndex={pageIndex}
        pageCount={Math.max(1, pageCount)}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
