import { apiFetch } from '@/lib/api/client';
import type {
  AzureSettingsResponse,
  AzureUserMappingResponse,
  AzureUserPickerResponse,
  AzureDirectReportResponse,
  SharedMailboxResponse,
  AzureLicenseSkuResponse,
  DeactivationResponse,
  PaginatedResponse,
} from '@hrm/types';
import type { UpdateAzureSettingsDto, DeactivateAzureUserDto, PatchLicensesDto, PatchManagerDto } from '@hrm/dto';

// ── Settings ───────────────────────────────────────────────────────────────

export function getAzureSettings() {
  return apiFetch<AzureSettingsResponse>('/admin/azure/settings');
}

export function saveAzureSettings(dto: UpdateAzureSettingsDto) {
  return apiFetch<AzureSettingsResponse>('/admin/azure/settings', {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export function testAzureConnection() {
  return apiFetch<{ connected: boolean; tenant_name: string; tested_at: string }>(
    '/admin/azure/test-connection',
    { method: 'POST' },
  );
}

// ── Users ──────────────────────────────────────────────────────────────────

export function listAzureUsers(params?: { page?: number; limit?: number; search?: string; employeeId?: string }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.search) qs.set('search', params.search);
  if (params?.employeeId) qs.set('employeeId', params.employeeId);
  return apiFetch<PaginatedResponse<AzureUserMappingResponse>>(`/admin/azure/users?${qs}`);
}

export function getAzureUser(mappingId: string) {
  return apiFetch<AzureUserMappingResponse>(`/admin/azure/users/${mappingId}`);
}

export function getDirectReports(mappingId: string) {
  return apiFetch<AzureDirectReportResponse[]>(`/admin/azure/users/${mappingId}/direct-reports`);
}

export function getSharedMailboxes() {
  return apiFetch<SharedMailboxResponse[]>('/admin/azure/shared-mailboxes');
}

export function deactivateAzureUser(mappingId: string, body: DeactivateAzureUserDto) {
  return apiFetch<DeactivationResponse>(`/admin/azure/users/${mappingId}/deactivate`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ── Provisioning picker ────────────────────────────────────────────────────

export function listAzureUsersPicker(search?: string) {
  const qs = new URLSearchParams({ accountEnabled: 'true' });
  if (search) qs.set('search', search);
  return apiFetch<AzureUserPickerResponse[]>(`/admin/azure/users-list?${qs}`);
}

export function getLicenseSkus() {
  return apiFetch<AzureLicenseSkuResponse[]>('/admin/azure/license-skus');
}

export function provisionAzureUser(employeeId: string, body: Record<string, unknown>) {
  return apiFetch<{ azureObjectId: string; upn: string }>(`/admin/employees/${employeeId}/provision-azure`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ── Licenses ───────────────────────────────────────────────────────────────

export function updateUserLicenses(mappingId: string, body: PatchLicensesDto) {
  return apiFetch<{ added: string[]; removed: string[]; failed: Array<{ sku_id: string; reason: string }> }>(
    `/admin/azure/users/${mappingId}/licenses`,
    { method: 'PATCH', body: JSON.stringify(body) },
  );
}

// ── Manager ────────────────────────────────────────────────────────────────

export function updateUserManager(mappingId: string, body: PatchManagerDto) {
  return apiFetch<{ updated: boolean; new_manager_upn: string | null }>(
    `/admin/azure/users/${mappingId}/manager`,
    { method: 'PATCH', body: JSON.stringify(body) },
  );
}

// ── HRM termination retry ─────────────────────────────────────────────────

export function retryHrmTermination(mappingId: string) {
  return apiFetch<{ terminated: boolean }>(`/admin/azure/users/${mappingId}/hrm-terminate`, {
    method: 'PATCH',
  });
}

// ── Audit logs ─────────────────────────────────────────────────────────────

export function getAuditLogs(params?: {
  mappingId?: string;
  operation?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.mappingId) qs.set('mappingId', params.mappingId);
  if (params?.operation) qs.set('operation', params.operation);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  return apiFetch<PaginatedResponse<Record<string, unknown>>>(`/admin/azure/audit-logs?${qs}`);
}
