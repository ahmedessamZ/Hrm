import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ApiError } from '@/lib/api/client';
import { AssetTable } from '@/components/dashboard/assets/AssetTable';
import type {
  AdminAssetResource,
  ApiResponse,
  AssetCondition,
  AssetStatus,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('assets');
  return { title: t('title') };
}

const VALID_STATUSES: ReadonlySet<AssetStatus> = new Set([
  'available',
  'assigned',
  'under_repair',
  'retired',
]);

const VALID_CONDITIONS: ReadonlySet<AssetCondition> = new Set([
  'excellent',
  'good',
  'fair',
  'poor',
]);

const VALID_SORT_KEYS = new Set([
  'name',
  'category',
  'status',
  'purchase_date',
  'created_at',
]);

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations('assets');
  const locale = await getLocale();
  const params = await searchParams;

  const pickString = (key: string): string | undefined => {
    const v = params[key];
    return Array.isArray(v) ? v[0] : v;
  };

  // Validate the URL params before forwarding to the API. Invalid values are
  // simply dropped (matches the table's permissive client-side handling).
  const search = pickString('search');
  const category = pickString('category');
  const statusRaw = pickString('status');
  const conditionRaw = pickString('condition');
  const sortByRaw = pickString('sort_by');
  const sortOrderRaw = pickString('sort_order');
  const pageRaw = pickString('page');
  const limitRaw = pickString('limit');

  const status =
    statusRaw && VALID_STATUSES.has(statusRaw as AssetStatus)
      ? (statusRaw as AssetStatus)
      : undefined;
  const condition =
    conditionRaw && VALID_CONDITIONS.has(conditionRaw as AssetCondition)
      ? (conditionRaw as AssetCondition)
      : undefined;
  const sort_by = sortByRaw && VALID_SORT_KEYS.has(sortByRaw) ? sortByRaw : undefined;
  const sort_order = sortOrderRaw === 'asc' || sortOrderRaw === 'desc' ? sortOrderRaw : undefined;
  const page = pageRaw ? Math.max(1, Number(pageRaw) || 1) : 1;
  const limit = limitRaw ? Math.min(100, Math.max(1, Number(limitRaw) || 15)) : 15;

  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (category) qs.set('category', category);
  if (status) qs.set('status', status);
  if (condition) qs.set('condition', condition);
  if (sort_by) qs.set('sort_by', sort_by);
  if (sort_order) qs.set('sort_order', sort_order);
  qs.set('page', String(page));
  qs.set('limit', String(limit));

  let initialList: PaginatedResponse<AdminAssetResource> | null = null;
  let forbidden = false;

  try {
    const res = await serverApiFetch<
      ApiResponse<AdminAssetResource[]> & { meta: PaginationMeta }
    >(`/admin/assets?${qs}`, {}, locale);
    initialList = { data: res.data ?? [], meta: res.meta! };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(`/${locale}/login`);
      // 403: render in forbidden mode so the client doesn't refetch and
      // surface "Something went wrong" — it's a permission issue, not a bug.
      if (err.status === 403) forbidden = true;
    }
    // Other errors fall through with no initial data; client may retry.
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('subtitle')}</p>
      </div>
      <AssetTable
        initialList={initialList ?? undefined}
        initialFilters={{
          search,
          category,
          status,
          condition,
          sort_by: sort_by as
            | 'name'
            | 'category'
            | 'status'
            | 'purchase_date'
            | 'created_at'
            | undefined,
          sort_order,
          page,
          limit,
        }}
        forbidden={forbidden}
      />
    </div>
  );
}
