import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { handleServerAuthError } from '@/lib/api/auth-redirect';
import { NotificationsPageClient } from './notifications-page-client';
import { notificationFilterFromSearchParams } from '@/lib/types/notification-filters';
import type {
  ApiResponse,
  NotificationResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('title') };
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await getLocale();
  const params = await searchParams;
  const filters = notificationFilterFromSearchParams(params);

  const qs = new URLSearchParams();
  if (filters.search) qs.set('search', filters.search);
  if (filters.type !== 'all') qs.set('type', filters.type);
  if (filters.target_type !== 'any') qs.set('target_type', filters.target_type);
  qs.set('page', String(filters.page));
  qs.set('limit', String(filters.limit));

  let initialList: PaginatedResponse<NotificationResource> | undefined;

  try {
    const res = await serverApiFetch<
      ApiResponse<NotificationResource[]> & { meta: PaginationMeta }
    >(`/admin/notifications?${qs}`, {}, locale);
    initialList = { data: res.data ?? [], meta: res.meta! };
  } catch (err) {
    handleServerAuthError(err, locale);
    // 403 / 5xx / network: fall through; client component retries.
  }

  return (
    <NotificationsPageClient
      initialList={initialList}
      initialFilters={filters}
    />
  );
}
