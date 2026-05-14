'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import type { ColumnDef, SortingState, PaginationState } from '@tanstack/react-table';
import { MoreHorizontal, Pencil, Eye, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AssetFilters, type AssetFilterState } from './AssetFilters';
import { AssetMobileCard } from './AssetMobileCard';
import {
  useAssets,
  useDeleteAsset,
} from '@/lib/hooks/dashboard/useAssets';
import type { AssetFilters as AssetQueryFilters } from '@/lib/api/dashboard/assets';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { formatDate } from '@/lib/date';
import { useUIStore } from '@/stores/ui';
import type { AdminAssetResource, PaginatedResponse } from '@hrm/types';

const VALID_SORT: ReadonlySet<string> = new Set([
  'name',
  'category',
  'status',
  'purchase_date',
  'created_at',
]);

interface AssetTableProps {
  /**
   * Pre-fetched first page from the server component. Seeds TanStack Query's
   * cache so the table renders filled on first paint instead of flashing a
   * spinner. Ignored once the user changes filters (the new query key won't
   * match this entry's seed).
   */
  initialList?: PaginatedResponse<AdminAssetResource>;
  /** Initial filter state derived server-side from URL `searchParams`. */
  initialFilters?: AssetQueryFilters;
  /**
   * Set by the server when the list fetch returned 403. Disables the client
   * query (so we don't refetch and 403 again) and surfaces a clear "you don't
   * have permission" message instead of a generic error.
   */
  forbidden?: boolean;
}

export function AssetTable({
  initialList,
  initialFilters,
  forbidden = false,
}: AssetTableProps = {}) {
  const t = useTranslations('assets');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { can } = usePermission();

  const [search, setSearch] = useState(initialFilters?.search ?? '');
  const [filters, setFilters] = useState<AssetFilterState>({
    category: initialFilters?.category,
    status: initialFilters?.status,
    condition: initialFilters?.condition,
  });
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: (initialFilters?.page ?? 1) - 1,
    pageSize: initialFilters?.limit ?? 15,
  });
  const [sorting, setSorting] = useState<SortingState>(
    initialFilters?.sort_by
      ? [
          {
            id: initialFilters.sort_by,
            desc: initialFilters.sort_order === 'desc',
          },
        ]
      : [],
  );
  const [deleteTarget, setDeleteTarget] = useState<AdminAssetResource | null>(null);

  const sortBy = sorting[0]?.id;
  const sortOrder = sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : undefined;

  const queryFilters: AssetQueryFilters = {
    search: search || undefined,
    category: filters.category,
    status: filters.status,
    condition: filters.condition,
    sort_by: VALID_SORT.has(sortBy ?? '')
      ? (sortBy as 'name' | 'category' | 'status' | 'purchase_date' | 'created_at')
      : undefined,
    sort_order: sortOrder,
    page: pagination.pageIndex + 1,
    limit: pagination.pageSize,
  };

  // Only seed the cache when the live filters still match the server-rendered
  // ones — once the user changes anything, the query key changes and seeding
  // would be misleading. Comparing against `initialFilters` ensures parity.
  const seed =
    initialList &&
    initialFilters &&
    JSON.stringify(queryFilters) === JSON.stringify(initialFilters)
      ? initialList
      : undefined;

  const { data, isLoading, isError } = useAssets(queryFilters, seed, {
    enabled: !forbidden,
  });

  // One-shot forbidden toast when the server rendered us in forbidden mode.
  const pushToast = useUIStore((s) => s.pushToast);
  const toastFiredRef = useRef(false);
  useEffect(() => {
    if (!forbidden || toastFiredRef.current) return;
    toastFiredRef.current = true;
    pushToast({ variant: 'error', title: tCommon('errors.forbidden') });
  }, [forbidden, pushToast, tCommon]);

  const deleteMutation = useDeleteAsset();

  const assets = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;

  // Pull observed categories for the filter datalist.
  const knownCategories = useMemo(() => {
    const set = new Set<string>();
    for (const a of assets) if (a.category) set.add(a.category);
    return Array.from(set).sort();
  }, [assets]);

  const columns = useMemo<ColumnDef<AdminAssetResource>[]>(
    () => [
      {
        id: 'name',
        accessorKey: 'name',
        header: t('columns.name'),
        enableSorting: true,
        cell: ({ row }) => (
          <div className="font-medium">{row.original.name}</div>
        ),
      },
      {
        id: 'serial_number',
        accessorKey: 'serial_number',
        header: t('columns.serialNumber'),
        cell: ({ row }) => (
          <span className="font-mono text-sm">{row.original.serial_number}</span>
        ),
      },
      {
        id: 'category',
        accessorKey: 'category',
        header: t('columns.category'),
        enableSorting: true,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('columns.status'),
        enableSorting: true,
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.status}
            label={t(`status.${row.original.status}`)}
          />
        ),
      },
      {
        id: 'condition',
        accessorKey: 'condition',
        header: t('columns.condition'),
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.condition}
            label={t(`condition.${row.original.condition}`)}
          />
        ),
      },
      {
        id: 'assignee',
        header: t('columns.assignee'),
        cell: ({ row }) => {
          const a = row.original.assigned_to;
          if (!a) return <span className="text-muted-foreground">—</span>;
          return (
            <div>
              <div className="text-sm">{a.name}</div>
              <div className="text-muted-foreground font-mono text-xs">
                {a.employee_id}
              </div>
            </div>
          );
        },
      },
      {
        id: 'purchase_date',
        accessorKey: 'purchase_date',
        header: t('columns.purchaseDate'),
        enableSorting: true,
        cell: ({ row }) =>
          row.original.purchase_date
            ? formatDate(row.original.purchase_date, locale)
            : '—',
      },
      {
        id: 'actions',
        header: t('columns.actions'),
        cell: ({ row }) => {
          const a = row.original;
          const canDelete =
            can(PERMISSIONS.ASSETS_DELETE) &&
            (a.status === 'available' || a.status === 'retired');
          return (
            <DropdownMenu>
              {/*
                Base UI's MenuPrimitive.Trigger does NOT accept an `asChild`
                prop (Radix-style). The canonical replacement is the `render`
                prop, which composes the wrapped element while preserving
                Base UI's own props/event wiring. See ui/sheet.tsx for the
                same pattern used inside the shadcn wrapper itself.
              */}
              <DropdownMenuTrigger
                onClick={(e) => e.stopPropagation()}
                aria-label={tCommon('actions')}
                render={<Button variant="ghost" size="icon" />}
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(`/assets/${a.id}`);
                  }}
                >
                  <Eye className="me-2 h-4 w-4" />
                  {t('actions.view')}
                </DropdownMenuItem>
                {can(PERMISSIONS.ASSETS_UPDATE) && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/assets/${a.id}/edit`);
                    }}
                  >
                    <Pencil className="me-2 h-4 w-4" />
                    {t('actions.edit')}
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(a);
                    }}
                    className="text-destructive"
                  >
                    <Trash2 className="me-2 h-4 w-4" />
                    {t('actions.delete')}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [t, tCommon, locale, can, router],
  );

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar — stacks on mobile, full-width search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-3">
          <div className="md:w-80">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPagination((p) => ({ ...p, pageIndex: 0 }));
              }}
              placeholder={t('search')}
            />
          </div>
          <AssetFilters
            filters={filters}
            onFilterChange={(f) => {
              setFilters(f);
              setPagination((p) => ({ ...p, pageIndex: 0 }));
            }}
            knownCategories={knownCategories}
            isLoading={isLoading}
          />
        </div>
        {can(PERMISSIONS.ASSETS_CREATE) && (
          <Button
            onClick={() => router.push('/assets/new')}
            className="hidden md:inline-flex"
          >
            <Plus className="me-2 h-4 w-4" />
            {t('add')}
          </Button>
        )}
      </div>

      {/* Mobile card list — visible <md */}
      <div className="md:hidden">
        {isLoading ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            {tCommon('loading')}
          </div>
        ) : assets.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            {t('noAssets')}
          </div>
        ) : (
          <ul className="space-y-2">
            {assets.map((a) => (
              <li key={a.id}>
                <AssetMobileCard
                  asset={a}
                  onClick={() => router.push(`/assets/${a.id}`)}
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
          data={isError ? [] : assets}
          pageCount={totalPages}
          pageIndex={pagination.pageIndex}
          pageSize={pagination.pageSize}
          sorting={sorting}
          onPaginationChange={setPagination}
          onSortingChange={setSorting}
          onRowClick={isError ? undefined : (row) => router.push(`/assets/${row.id}`)}
          isLoading={isLoading}
          emptyMessage={
            forbidden
              ? tCommon('errors.forbidden')
              : isError
                ? tCommon('errors.generic')
                : t('noAssets')
          }
        />
      </div>

      <Pagination
        pageIndex={pagination.pageIndex}
        pageCount={totalPages}
        pageSize={pagination.pageSize}
        onPageChange={(page) =>
          setPagination((p) => ({ ...p, pageIndex: page }))
        }
        onPageSizeChange={(size) =>
          setPagination({ pageIndex: 0, pageSize: size })
        }
      />

      {/* Mobile sticky FAB — Add Asset */}
      {can(PERMISSIONS.ASSETS_CREATE) && (
        <Button
          onClick={() => router.push('/assets/new')}
          className="fixed bottom-4 end-4 z-30 h-12 w-12 rounded-full shadow-lg md:hidden"
          size="icon"
          aria-label={t('add')}
        >
          <Plus className="h-5 w-5" />
        </Button>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('delete.title')}
        description={
          deleteTarget
            ? t('delete.message', { name: deleteTarget.name })
            : ''
        }
        confirmLabel={t('delete.confirm')}
        variant="destructive"
        onConfirm={handleConfirmDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
