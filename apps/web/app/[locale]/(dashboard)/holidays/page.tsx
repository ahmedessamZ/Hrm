import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { handleServerAuthError } from '@/lib/api/auth-redirect';
import { HolidaysPageClient } from './holidays-page-client';
import { holidayFilterFromSearchParams } from '@/lib/types/holiday-filters';
import type {
  ApiResponse,
  HolidayResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('holidays');
  return { title: t('title') };
}

export default async function HolidaysPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await getLocale();
  const params = await searchParams;
  // Authoritative current year — pinned at server-render time so the client
  // doesn't risk a hydration mismatch around midnight on Jan 1.
  const currentYear = new Date().getFullYear();
  const filters = holidayFilterFromSearchParams(params, currentYear);

  // Build the API query string. NOTE: `type` is intentionally NOT serialized —
  // it's a client-side filter (research finding R4).
  const qs = new URLSearchParams();
  qs.set('year', String(filters.year));
  if (filters.search) qs.set('search', filters.search);
  if (filters.is_recurring !== undefined) {
    qs.set('is_recurring', String(filters.is_recurring));
  }
  if (filters.department_id) qs.set('department_id', filters.department_id);
  if (filters.include_inactive) qs.set('include_inactive', 'true');
  qs.set('page', String(filters.page));
  qs.set('per_page', String(filters.per_page));

  let initialList: PaginatedResponse<HolidayResource> | undefined;

  try {
    const res = await serverApiFetch<
      ApiResponse<HolidayResource[]> & { meta: PaginationMeta }
    >(`/admin/holidays?${qs}`, {}, locale);
    initialList = { data: res.data ?? [], meta: res.meta! };
  } catch (err) {
    handleServerAuthError(err, locale);
    // 403 / 5xx / network: fall through with no initial data; client component
    // will retry the query and surface its own error UI.
  }

  return (
    <HolidaysPageClient
      initialList={initialList}
      initialFilters={filters}
      currentYear={currentYear}
    />
  );
}
