import { apiFetch } from '@/lib/api/client';
import type { AdminOverviewData, ApiResponse } from '@hrm/types';

export function fetchAdminOverview(locale: string) {
  return apiFetch<ApiResponse<AdminOverviewData>>('/admin/analytics/overview', {}, locale);
}
