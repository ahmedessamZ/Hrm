'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { ColumnDef, PaginationState } from '@tanstack/react-table';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/shared/DataTable';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Pagination } from '@/components/shared/Pagination';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { HolidayMobileCard } from './HolidayMobileCard';
import { HOLIDAY_TYPE_BADGE_CLASS } from './holiday-utils';
import { useHolidays } from '@/lib/hooks/dashboard/useHolidays';
import type { HolidayFilterState } from '@/lib/types/holiday-filters';
import { formatDate } from '@/lib/date';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { HolidayResource, PaginatedResponse } from '@hrm/types';

interface Props {
  filters: HolidayFilterState;
  onFiltersChange: (filters: HolidayFilterState) => void;
  onEdit: (holiday: HolidayResource) => void;
  onDelete: (holiday: HolidayResource) => void;
  initialList?: PaginatedResponse<HolidayResource>;
}

export function HolidayTable({
  filters,
  onFiltersChange,
  onEdit,
  onDelete,
  initialList,
}: Props) {
  const locale = useLocale();
  const t = useTranslations('holidays');
  const tCols = useTranslations('holidays.columns');
  const tType = useTranslations('holidays.typeOptions');
  const tBadges = useTranslations('holidays.badges');
  const tCommon = useTranslations('common');
  const { can } = usePermission();
  const { data, isLoading } = useHolidays(filters, initialList);

  const records = data?.data ?? [];
  const meta = data?.meta;
  const totalPages = meta?.totalPages ?? 1;

  // R4 — Type filter is applied client-side over the loaded page; the API has
  // no `type` query param. Typical year holiday counts < 100 so per_page=100
  // fits the whole year in one request and the filter never spans pages.
  //
  // **Known limitation.** If a deployment has >per_page holidays of one type
  // in a single year, the filtered view only sees the current page's rows
  // and the pagination meta (`meta.total`/`totalPages`) still reflects the
  // unfiltered backend count. The mitigation below hides pagination when
  // a type filter is active — the user sees the correct count of the type
  // they care about. The full fix is a backend extension (single-line:
  // add `type` to `AdminHolidayQuerySchema`) tracked in research.md R4.
  const filtered = useMemo(() => {
    if (filters.type === 'all') return records;
    return records.filter((h) => h.type === filters.type);
  }, [records, filters.type]);

  const typeFilterActive = filters.type !== 'all';

  const handlePaginationChange = (
    updater: PaginationState | ((old: PaginationState) => PaginationState),
  ) => {
    const current: PaginationState = {
      pageIndex: filters.page - 1,
      pageSize: filters.per_page,
    };
    const next = typeof updater === 'function' ? updater(current) : updater;
    onFiltersChange({
      ...filters,
      page: next.pageIndex + 1,
      per_page: next.pageSize,
    });
  };

  const columns = useMemo<ColumnDef<HolidayResource>[]>(
    () => [
      {
        id: 'name',
        header: tCols('name'),
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="flex items-center gap-2 min-w-0">
              <span
                // Dynamic colors flow through a CSS variable so the className
                // stays in Tailwind's design-token system; `style` only carries
                // the variable itself, never a raw color (per styling.md).
                className="inline-block h-2.5 w-2.5 rounded-full shrink-0 bg-[var(--holiday-dot)]"
                style={{ ['--holiday-dot' as string]: h.color }}
                aria-hidden="true"
              />
              <span className="font-medium truncate">{h.name}</span>
              {!h.is_active && (
                <StatusBadge
                  status="inactive"
                  label={tBadges('inactive')}
                  colorMap={{ inactive: 'bg-muted text-muted-foreground' }}
                />
              )}
            </div>
          );
        },
      },
      {
        id: 'date',
        header: tCols('date'),
        cell: ({ row }) => {
          const h = row.original;
          if (h.end_date && h.end_date !== h.date) {
            return (
              <span className="text-sm whitespace-nowrap">
                {formatDate(h.date, locale)} – {formatDate(h.end_date, locale)}
              </span>
            );
          }
          return (
            <span className="text-sm whitespace-nowrap">
              {formatDate(h.date, locale)}
            </span>
          );
        },
      },
      {
        id: 'type',
        header: tCols('type'),
        cell: ({ row }) => {
          const h = row.original;
          return (
            <Badge
              variant="secondary"
              className={cn('border-0', HOLIDAY_TYPE_BADGE_CLASS[h.type])}
            >
              {tType(h.type)}
            </Badge>
          );
        },
      },
      {
        id: 'recurring',
        header: tCols('recurring'),
        cell: ({ row }) => {
          const h = row.original;
          return (
            <StatusBadge
              status={h.is_recurring ? 'recurring' : 'one_time'}
              label={h.is_recurring ? tBadges('recurring') : tBadges('oneTime')}
            />
          );
        },
      },
      {
        id: 'departments',
        header: tCols('departments'),
        cell: ({ row }) => {
          const h = row.original;
          if (h.departments === null) {
            return (
              <Badge variant="outline" className="text-xs">
                {tBadges('companyWide')}
              </Badge>
            );
          }
          if (h.departments.length === 0) return null;
          const visible = h.departments.slice(0, 2);
          const overflow = h.departments.length - visible.length;
          return (
            <div className="flex flex-wrap gap-1">
              {visible.map((d) => (
                <Badge key={d.id} variant="secondary" className="text-xs">
                  {d.name}
                </Badge>
              ))}
              {overflow > 0 && (
                <Badge
                  variant="outline"
                  className="text-xs"
                  title={h.departments
                    .slice(2)
                    .map((d) => d.name)
                    .join(', ')}
                >
                  {t('table.moreDepartments', { count: overflow })}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'description',
        header: tCols('description'),
        cell: ({ row }) => {
          const h = row.original;
          return (
            <span className="text-sm text-muted-foreground line-clamp-1 max-w-xs">
              {h.description ?? ''}
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: tCols('actions'),
        cell: ({ row }) => {
          const h = row.original;
          if (
            !can(PERMISSIONS.HOLIDAYS_UPDATE) &&
            !can(PERMISSIONS.HOLIDAYS_DELETE)
          ) {
            return null;
          }
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                onClick={(e) => e.stopPropagation()}
                aria-label={tCommon('actions')}
                render={<Button variant="ghost" size="icon" className="h-8 w-8" />}
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {can(PERMISSIONS.HOLIDAYS_UPDATE) && (
                  <DropdownMenuItem onClick={() => onEdit(h)}>
                    <Pencil className="me-2 h-4 w-4" />
                    {tCommon('edit')}
                  </DropdownMenuItem>
                )}
                {can(PERMISSIONS.HOLIDAYS_DELETE) && (
                  <DropdownMenuItem
                    onClick={() => onDelete(h)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="me-2 h-4 w-4" />
                    {tCommon('delete')}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [tCols, tType, tBadges, tCommon, t, locale, can, onEdit, onDelete],
  );

  return (
    <div className="space-y-4">
      {/* Mobile cards — visible <md */}
      <div className="md:hidden">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            {t('noHolidays')}
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((h) => (
              <li key={h.id}>
                <HolidayMobileCard
                  holiday={h}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Desktop table — visible md+ */}
      <div className="hidden md:block">
        <DataTable
          columns={columns}
          data={filtered}
          pageCount={totalPages}
          pageIndex={filters.page - 1}
          pageSize={filters.per_page}
          onPaginationChange={handlePaginationChange}
          onRowClick={(row) => onEdit(row)}
          isLoading={isLoading}
          emptyMessage={t('noHolidays')}
        />
      </div>

      {/* Hide pagination when the client-side Type filter is active — the
          backend `meta.total` reflects the unfiltered count, so paginating
          across the filtered view would be misleading (R4). */}
      {!typeFilterActive && (
        <Pagination
          pageIndex={filters.page - 1}
          pageCount={totalPages}
          pageSize={filters.per_page}
          onPageChange={(page) =>
            onFiltersChange({ ...filters, page: page + 1 })
          }
          onPageSizeChange={(size) =>
            onFiltersChange({ ...filters, page: 1, per_page: size })
          }
        />
      )}
    </div>
  );
}
