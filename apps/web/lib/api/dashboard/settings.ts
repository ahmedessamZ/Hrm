import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  SettingsResource,
  PublicSettingsResource,
  LogoVariant,
  LogoUploadResource,
} from '@hrm/types';

export async function fetchPublicSettings(locale?: string): Promise<PublicSettingsResource> {
  const res = await apiFetch<ApiResponse<PublicSettingsResource>>('/settings/public', {}, locale);
  return res.data!;
}

export async function fetchAdminSettings(locale?: string): Promise<SettingsResource> {
  const res = await apiFetch<ApiResponse<SettingsResource>>('/admin/settings', {}, locale);
  return res.data!;
}

export async function updateAdminSettings(
  body: Partial<SettingsResource>
): Promise<SettingsResource> {
  const res = await apiFetch<ApiResponse<SettingsResource>>('/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return res.data!;
}

export async function uploadLogo(
  variant: LogoVariant,
  file: File
): Promise<LogoUploadResource> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('variant', variant);
  const res = await apiFetch<ApiResponse<LogoUploadResource>>('/admin/settings/logo', {
    method: 'POST',
    body: formData,
  });
  return res.data!;
}

export async function deleteLogo(variant: LogoVariant): Promise<SettingsResource> {
  const res = await apiFetch<ApiResponse<SettingsResource>>(
    `/admin/settings/logo/${variant}`,
    { method: 'DELETE' }
  );
  return res.data!;
}
