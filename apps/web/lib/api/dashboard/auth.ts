import { apiFetch } from '@/lib/api/client';
import type { AdminProfile, ApiResponse } from '@hrm/types';
import type { ForgotPasswordDto, ResetPasswordDto } from '@hrm/dto';

export type LoginPayload = { email: string; password: string };

export function adminLogin(payload: LoginPayload) {
  return apiFetch<ApiResponse<AdminProfile>>('/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminLogout() {
  return apiFetch<ApiResponse<null>>('/auth/admin/logout', { method: 'POST' });
}

export function adminForgotPassword(payload: ForgotPasswordDto) {
  return apiFetch<ApiResponse<null>>('/auth/admin/forgot-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminResetPassword(payload: ResetPasswordDto) {
  return apiFetch<ApiResponse<null>>('/auth/admin/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
