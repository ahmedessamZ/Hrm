// Medical insurance API client.
// Routes every call through `apiFetch` per `apps/web/.claude/rules/api-client.md`.
// Codebase convention: named function exports (matching `assets.ts`, etc.).

import { apiFetch } from '@/lib/api/client';
import type {
  MedicalRecordResource,
  ApiResponse,
  PaginatedResponse,
  PaginationMeta,
  InsuranceStatus,
  InsuranceRelation,
} from '@hrm/types';
import type {
  CreateMedicalRecordDto,
  UpdateMedicalRecordDto,
} from '@hrm/dto';

export interface MedicalRecordFilters {
  search?: string;
  employee_id?: string;
  insurance_status?: InsuranceStatus;
  insurance_relation?: InsuranceRelation;
  sort_by?: 'created_at' | 'annual_cost' | 'monthly_cost' | 'activation_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  /** M12 uses `limit` (not `per_page`). Default 15, max 100. */
  limit?: number;
}

function buildQuery(filters: MedicalRecordFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.employee_id) params.set('employee_id', filters.employee_id);
  if (filters.insurance_status) params.set('insurance_status', filters.insurance_status);
  if (filters.insurance_relation) params.set('insurance_relation', filters.insurance_relation);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  return params;
}

export async function listMedicalRecords(
  filters: MedicalRecordFilters,
  locale?: string,
): Promise<PaginatedResponse<MedicalRecordResource>> {
  const params = buildQuery(filters);
  const res = await apiFetch<
    ApiResponse<MedicalRecordResource[]> & { meta: PaginationMeta }
  >(`/admin/medical-records?${params}`, {}, locale);
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getMedicalRecord(
  id: string,
  locale?: string,
): Promise<MedicalRecordResource> {
  const res = await apiFetch<ApiResponse<MedicalRecordResource>>(
    `/admin/medical-records/${id}`,
    {},
    locale,
  );
  return res.data!;
}

export async function getMedicalRecordsByEmployee(
  employeeId: string,
  locale?: string,
): Promise<MedicalRecordResource[]> {
  const res = await apiFetch<ApiResponse<MedicalRecordResource[]>>(
    `/admin/medical-records/employee/${employeeId}`,
    {},
    locale,
  );
  return res.data ?? [];
}

export async function createMedicalRecord(
  data: CreateMedicalRecordDto,
): Promise<MedicalRecordResource> {
  const res = await apiFetch<ApiResponse<MedicalRecordResource>>(
    '/admin/medical-records',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function updateMedicalRecord(
  id: string,
  data: UpdateMedicalRecordDto,
): Promise<MedicalRecordResource> {
  const res = await apiFetch<ApiResponse<MedicalRecordResource>>(
    `/admin/medical-records/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function deleteMedicalRecord(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/medical-records/${id}`, {
    method: 'DELETE',
  });
}
