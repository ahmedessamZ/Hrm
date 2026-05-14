'use client';

import { useCallback, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, usePathname } from '@/i18n/navigation';
import { HolidayToolbar } from '@/components/dashboard/holidays/HolidayToolbar';
import { HolidayTable } from '@/components/dashboard/holidays/HolidayTable';
import { HolidayForm } from '@/components/dashboard/holidays/HolidayForm';
import { HolidayDeleteConfirm } from '@/components/dashboard/holidays/HolidayDeleteConfirm';
import {
  holidayFilterToSearchParams,
  type HolidayFilterState,
} from '@/lib/types/holiday-filters';
import type { HolidayResource, PaginatedResponse } from '@hrm/types';

interface Props {
  initialList?: PaginatedResponse<HolidayResource>;
  initialFilters: HolidayFilterState;
  /** Pinned at server-render time. Pinning at mount instead would risk a
   *  midnight-Jan-1 hydration mismatch. */
  currentYear: number;
}

export function HolidaysPageClient({
  initialList,
  initialFilters,
  currentYear,
}: Props) {
  const t = useTranslations('holidays');
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const [filters, setFilters] = useState<HolidayFilterState>(initialFilters);
  const [editTarget, setEditTarget] = useState<HolidayResource | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HolidayResource | null>(null);

  // URL sync — defaults are stripped by the serializer, so the URL stays clean.
  // `currentYear` is the same value the server computed, so the "omit default
  // year" rule is stable for the lifetime of this page.
  const handleFiltersChange = useCallback(
    (next: HolidayFilterState) => {
      setFilters(next);
      const qs = holidayFilterToSearchParams(next, currentYear).toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      startTransition(() => {
        router.replace(target, { scroll: false });
      });
    },
    [pathname, router, currentYear],
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground text-sm">{t('subtitle')}</p>
      </header>

      <HolidayToolbar
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onAdd={() => setCreateOpen(true)}
        currentYear={currentYear}
      />

      <HolidayTable
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onEdit={(h) => setEditTarget(h)}
        onDelete={(h) => setDeleteTarget(h)}
        initialList={initialList}
      />

      <HolidayForm
        open={createOpen || editTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditTarget(null);
          }
        }}
        holiday={editTarget}
      />

      <HolidayDeleteConfirm
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        holiday={deleteTarget}
      />
    </div>
  );
}
