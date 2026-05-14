import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, EmployeeResource } from '@hrm/types';
import type { UpdateProfileDto, ChangePasswordDto } from '@hrm/dto';

export function portalGetMe() {
  return apiFetch<ApiResponse<EmployeeResource>>('/employee/profile');
}

export function portalUpdateMe(dto: UpdateProfileDto) {
  return apiFetch<ApiResponse<EmployeeResource>>('/employee/profile', {
    method: 'PUT',
    body: JSON.stringify(dto),
  });
}

export function portalChangePassword(dto: ChangePasswordDto) {
  return apiFetch<ApiResponse<null>>('/employee/profile/password', {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export function portalUploadAvatar(file: File) {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<ApiResponse<{ id: string; url: string }>>('/employee/profile/avatar', {
    method: 'POST',
    body: form,
  });
}
