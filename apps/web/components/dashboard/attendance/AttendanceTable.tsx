'use client';

import { ChevronDown, ChevronUp, ChevronsUpDown, MoreHorizontal } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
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
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import { usePermission, M21_PERMISSIONS } from '@/lib/hooks/usePermission';
import type { AttendanceResource } from '@hrm/types';

type SortBy = 'date' | 'created_at';
type SortOrder = 'asc' | 'desc';

interface Props {
  data: AttendanceResource[];
  pageIndex: number;
  pageCount: number;
  pageSize: number;
  isLoading?: boolean;
  isError?: boolean;
  forbidden?: boolean;
  sortBy: SortBy;
  sortOrder: SortOrder;
  onSortChange: (sortBy: SortBy, sortOrder: SortOrder) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit?: (row: AttendanceResource) => void;
  onDelete?: (row: AttendanceResource) => void;
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function timeOnly(iso: string | null): string {
  if (!iso) return '';
  // ISO timestamp from API → take HH:mm.
  // Handle both 'HH:mm:ss' and full ISO string.
  if (iso.length <= 8) return iso.slice(0, 5);
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function workingHoursDisplay(hours: number | null): string {
  if (hours == null) return '—';
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Status derived for the badge column. The backend doesn't return a single `status`
 * enum on AttendanceResource — it returns `is_late`, `late_minutes`, and check times.
 * This helper reproduces the spec's mapping:
 *   - missing both check_in and check_out → 'absent'
 *   - is_late → 'late'
 *   - else → 'present'
 *   - 'on_leave' is not derivable here (M07 owns leave records); rendered when notes
 *     match a known leave hint. Conservative default: not used.
 */
function deriveStatus(row: AttendanceResource): 'present' | 'absent' | 'late' {
  if (!row.check_in_time && !row.check_out_time) return 'absent';
  if (row.is_late) return 'late';
  return 'present';
}

function rowTint(status: 'present' | 'absent' | 'late'): string {
  if (status === 'late') return 'bg-status-warning/15 hover:bg-status-warning/20';
  if (status === 'absent') return 'bg-status-error/15 hover:bg-status-error/20';
  return '';
}

function dayOfWeekDisplay(dateStr: string, locale: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(d);
}

function isWeekend(dateStr: string): boolean {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  const day = d.getDay();
  return day === 5 || day === 6; // Friday or Saturday (common in MENA)
}

export function AttendanceTable({
  data,
  pageIndex,
  pageCount,
  pageSize,
  isLoading,
  isError,
  forbidden,
  sortBy,
  sortOrder,
  onSortChange,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onDelete,
}: Props) {
  const t = useTranslations('attendance');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { can } = usePermission();
  const canEdit = can(M21_PERMISSIONS.ATTENDANCE_UPDATE);
  const canDelete = can(M21_PERMISSIONS.ATTENDANCE_DELETE);

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) {
      onSortChange(col, sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(col, 'desc');
    }
  };

  const SortIcon = ({ col }: { col: SortBy }) => {
    if (sortBy !== col) return <ChevronsUpDown className="text-muted-foreground h-3.5 w-3.5" aria-hidden="true" />;
    return sortOrder === 'asc' ? (
      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
    ) : (
      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('table.col_employee')}</TableHead>
              <TableHead>{t('table.col_id')}</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort('date')}
                  className="flex cursor-pointer select-none items-center gap-1"
                >
                  {t('table.col_date')}
                  <SortIcon col="date" />
                </button>
              </TableHead>
              <TableHead className="hidden sm:table-cell">{t('table.col_day')}</TableHead>
              <TableHead>{t('table.col_check_in')}</TableHead>
              <TableHead>{t('table.col_check_out')}</TableHead>
              <TableHead>{t('table.col_hours')}</TableHead>
              <TableHead>{t('table.col_late')}</TableHead>
              <TableHead>{t('table.col_status')}</TableHead>
              {(canEdit || canDelete) && <TableHead className="w-12"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: pageSize }).map((_, i) => (
                <TableRow key={`skeleton-${i}`}>
                  {Array.from({ length: 9 + ((canEdit || canDelete) ? 1 : 0) }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : forbidden ? (
              <TableRow>
                <TableCell colSpan={9 + ((canEdit || canDelete) ? 1 : 0)}>
                  <EmptyState title={tCommon('errors.forbidden')} />
                </TableCell>
              </TableRow>
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={9 + ((canEdit || canDelete) ? 1 : 0)}>
                  <EmptyState title={tCommon('errors.generic')} />
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9 + ((canEdit || canDelete) ? 1 : 0)}>
                  <EmptyState title={t('table.empty')} />
                </TableCell>
              </TableRow>
            ) : (
              data.map((row) => {
                const status = deriveStatus(row);
                return (
                  <TableRow key={row.id} className={cn(rowTint(status))}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar size="sm">
                          <AvatarImage src={row.employee.avatar_url ?? undefined} alt={row.employee.name} />
                          <AvatarFallback>{initials(row.employee.name)}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">{row.employee.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {row.employee.employee_id}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatDate(row.date, locale)}
                    </TableCell>
                    <TableCell className={cn(
                      'tabular-nums text-xs hidden sm:table-cell',
                      isWeekend(row.date) && 'text-muted-foreground',
                    )}>
                      {dayOfWeekDisplay(row.date, locale)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'tabular-nums',
                        row.is_late && 'text-status-error-fg font-medium',
                      )}
                    >
                      {timeOnly(row.check_in_time) || t('table.no_check_in')}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {timeOnly(row.check_out_time) || t('table.no_check_out')}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {workingHoursDisplay(row.working_hours)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'tabular-nums',
                        row.late_minutes > 0 && 'text-status-warning-fg font-medium',
                      )}
                    >
                      {row.late_minutes > 0 ? row.late_minutes : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <StatusBadge status={status} label={t(`status.${status}`)} />
                        {row.is_manual && (
                          <Badge
                            variant="outline"
                            className="text-muted-foreground border-0 bg-muted"
                          >
                            {t('table.manual_badge')}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell className="text-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
                            aria-label={t('actions.menu_label')}
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canEdit && onEdit && (
                              <DropdownMenuItem onClick={() => onEdit(row)}>
                                {t('actions.edit')}
                              </DropdownMenuItem>
                            )}
                            {canDelete && onDelete && (
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => onDelete(row)}
                              >
                                {t('actions.delete')}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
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
