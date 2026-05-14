'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { useAuthStore } from '@/stores/auth';
import { adminForgotPassword, adminLogout, adminResetPassword } from '@/lib/api/dashboard/auth';

export function useLogout() {
  const router = useRouter();

  return async function logout() {
    try {
      await adminLogout();
    } catch {
      // Server logout failed — clear local state anyway so the user isn't trapped.
    }
    useAuthStore.getState().clear();
    router.replace('/login');
  };
}

export function useForgotPasswordAdmin() {
  return useMutation({ mutationFn: adminForgotPassword });
}

export function useResetPasswordAdmin() {
  return useMutation({ mutationFn: adminResetPassword });
}
