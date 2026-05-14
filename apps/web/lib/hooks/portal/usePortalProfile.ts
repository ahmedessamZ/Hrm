'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  portalChangePassword,
  portalGetMe,
  portalUpdateMe,
  portalUploadAvatar,
} from '@/lib/api/portal/profile';
import type { UpdateProfileDto, ChangePasswordDto } from '@hrm/dto';

// NOTE: the (portal) shell layout fetches /employee/profile server-side and
// hydrates usePortalAuthStore — it does NOT call this hook. This hook exists
// for M31 (Profile page), which renders detailed profile content client-side.
export function usePortalProfile() {
  return useQuery({
    queryKey: ['portal', 'profile'],
    queryFn: portalGetMe,
  });
}

export function usePortalUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateProfileDto) => portalUpdateMe(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'profile'] });
    },
  });
}

export function usePortalChangePassword() {
  return useMutation({
    mutationFn: (dto: ChangePasswordDto) => portalChangePassword(dto),
  });
}

export function usePortalUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => portalUploadAvatar(file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'profile'] });
    },
  });
}
