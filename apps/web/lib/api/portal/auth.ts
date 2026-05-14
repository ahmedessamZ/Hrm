import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, EmployeeProfile } from '@hrm/types';

export type PortalLoginPayload = { email: string; password: string };
export type ForgotPasswordPayload = { email: string };
export type ResetPasswordPayload = {
  token: string;
  password: string;
  passwordConfirmation: string;
};

export function portalLogin(payload: PortalLoginPayload) {
  return apiFetch<ApiResponse<EmployeeProfile>>('/auth/employee/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function portalLogout() {
  return apiFetch<ApiResponse<null>>('/auth/employee/logout', { method: 'POST' });
}

export function forgotPassword(payload: ForgotPasswordPayload) {
  return apiFetch<ApiResponse<null>>('/auth/employee/forgot-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resetPassword(payload: ResetPasswordPayload) {
  return apiFetch<ApiResponse<null>>('/auth/employee/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
