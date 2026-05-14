import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ApiError } from '@/lib/api/client';
import { MedicalInsurancePageClient } from './medical-insurance-page-client';
import type {
  ApiResponse,
  InsuranceRelation,
  InsuranceStatus,
  MedicalRecordResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { MedicalRecordFilters } from '@/lib/api/dashboard/medical-records';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('medicalInsurance');
  return { title: t('title') };
}

const VALID_STATUSES: ReadonlySet<InsuranceStatus> = new Set([
  'not_applicable',
  'pending',
  'done',
]);

const VALID_RELATIONS: ReadonlySet<InsuranceRelation> = new Set([
  'self',
  'spouse',
  'child',
  'parent',
]);

const VALID_SORT_KEYS: ReadonlySet<string> = new Set([
  'created_at',
  'annual_cost',
  'monthly_cost',
  'activation_date',
]);

export default async function MedicalInsurancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await getLocale();
  const params = await searchParams;

  const pickString = (key: string): string | undefined => {
    const v = params[key];
    return Array.isArray(v) ? v[0] : v;
  };

  const search = pickString('search');
  const statusRaw = pickString('status');
  const relationRaw = pickString('relation');
  const sortByRaw = pickString('sort_by');
  const sortOrderRaw = pickString('sort_order');
  const pageRaw = pickString('page');
  const limitRaw = pickString('limit');

  const insurance_status =
    statusRaw && VALID_STATUSES.has(statusRaw as InsuranceStatus)
      ? (statusRaw as InsuranceStatus)
      : undefined;
  const insurance_relation =
    relationRaw && VALID_RELATIONS.has(relationRaw as InsuranceRelation)
      ? (relationRaw as InsuranceRelation)
      : undefined;
  const sort_by =
    sortByRaw && VALID_SORT_KEYS.has(sortByRaw)
      ? (sortByRaw as MedicalRecordFilters['sort_by'])
      : undefined;
  const sort_order =
    sortOrderRaw === 'asc' || sortOrderRaw === 'desc' ? sortOrderRaw : undefined;
  const page = pageRaw ? Math.max(1, Number(pageRaw) || 1) : 1;
  const limit = limitRaw
    ? Math.min(100, Math.max(1, Number(limitRaw) || 15))
    : 15;

  const filters: MedicalRecordFilters = {
    search,
    insurance_status,
    insurance_relation,
    sort_by,
    sort_order,
    page,
    limit,
  };

  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (insurance_status) qs.set('insurance_status', insurance_status);
  if (insurance_relation) qs.set('insurance_relation', insurance_relation);
  if (sort_by) qs.set('sort_by', sort_by);
  if (sort_order) qs.set('sort_order', sort_order);
  qs.set('page', String(page));
  qs.set('limit', String(limit));

  let initialList: PaginatedResponse<MedicalRecordResource> | undefined;

  try {
    const res = await serverApiFetch<
      ApiResponse<MedicalRecordResource[]> & { meta: PaginationMeta }
    >(`/admin/medical-records?${qs}`, {}, locale);
    initialList = { data: res.data ?? [], meta: res.meta! };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(`/${locale}/login`);
      // 403 / 5xx: fall through with no initial data; client component
      // will retry the query and surface its own error UI.
    }
  }

  return (
    <MedicalInsurancePageClient
      initialList={initialList}
      initialFilters={filters}
    />
  );
}
