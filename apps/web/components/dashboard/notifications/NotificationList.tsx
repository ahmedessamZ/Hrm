'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Pagination } from '@/components/shared/Pagination';
import { NotificationCard } from './NotificationCard';
import { useNotifications } from '@/lib/hooks/dashboard/useNotifications';
import {
  useDepartments,
  useEmployeesSelect,
} from '@/lib/hooks/dashboard/useEmployees';
import type { NotificationFilterState } from '@/lib/types/notification-filters';
import type { NotificationResource, PaginatedResponse } from '@hrm/types';

interface Props {
  filters: NotificationFilterState;
  onFiltersChange: (filters: NotificationFilterState) => void;
  initialList?: PaginatedResponse<NotificationResource>;
}

export function NotificationList({
  filters,
  onFiltersChange,
  initialList,
}: Props) {
  const t = useTranslations('notifications');
  const { data, isLoading } = useNotifications(filters, initialList);

  // Lifted from NotificationCard so the cache lookup runs ONCE per page even
  // when the list renders 10–15 cards. TanStack Query would dedupe at the
  // HTTP layer, but per-card hook subscription is still wasteful.
  const { data: departments = [] } = useDepartments();
  const { data: employees = [] } = useEmployeesSelect();

  // Single-card-open invariant — opening a new card collapses the previous one.
  const [openCardId, setOpenCardId] = useState<string | null>(null);

  const records = data?.data ?? [];
  const meta = data?.meta;
  const totalPages = meta?.totalPages ?? 1;

  return (
    <div className="space-y-3">
      {isLoading && records.length === 0 ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-md border bg-card text-card-foreground py-8 text-center text-sm text-muted-foreground">
          {t('noNotifications')}
        </div>
      ) : (
        <ul className="space-y-3">
          {records.map((n) => (
            <li key={n.id}>
              <NotificationCard
                notification={n}
                isOpen={openCardId === n.id}
                onToggle={() =>
                  setOpenCardId((prev) => (prev === n.id ? null : n.id))
                }
                departments={departments}
                employees={employees}
              />
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <Pagination
          pageIndex={filters.page - 1}
          pageCount={totalPages}
          pageSize={filters.limit}
          onPageChange={(page) =>
            onFiltersChange({ ...filters, page: page + 1 })
          }
          onPageSizeChange={(size) =>
            onFiltersChange({ ...filters, page: 1, limit: size })
          }
        />
      )}
    </div>
  );
}
