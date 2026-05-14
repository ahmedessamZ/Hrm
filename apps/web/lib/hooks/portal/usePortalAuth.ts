import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  forgotPassword,
  portalLogin,
  portalLogout,
  resetPassword,
} from '@/lib/api/portal/auth';
import { usePortalAuthStore } from '@/stores/portalAuth';

export function usePortalLogin() {
  return useMutation({
    mutationFn: portalLogin,
  });
}

export function usePortalLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: portalLogout,
    onSettled: () => {
      // Clear local state even if the server call failed — never trap the user.
      queryClient.clear();
      usePortalAuthStore.getState().clear();
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: forgotPassword,
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: resetPassword,
  });
}
