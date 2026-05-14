'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchPublicSettings,
  fetchAdminSettings,
  updateAdminSettings,
  uploadLogo,
  deleteLogo,
} from '@/lib/api/dashboard/settings';
import type {
  SettingsResource,
  PublicSettingsResource,
  LogoVariant,
} from '@hrm/types';

export const PUBLIC_SETTINGS_KEY = ['public-settings'] as const;
export const ADMIN_SETTINGS_KEY = ['settings'] as const;

export function usePublicSettings(opts?: { initialData?: PublicSettingsResource }) {
  return useQuery({
    queryKey: PUBLIC_SETTINGS_KEY,
    queryFn: () => fetchPublicSettings(),
    initialData: opts?.initialData,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSettings(opts?: {
  initialData?: SettingsResource;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ADMIN_SETTINGS_KEY,
    queryFn: () => fetchAdminSettings(),
    initialData: opts?.initialData,
    enabled: opts?.enabled ?? true,
    staleTime: 5 * 60 * 1000,
  });
}

function useInvalidateBoth() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ADMIN_SETTINGS_KEY });
    qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_KEY });
  };
}

export function useUpdateSettings() {
  const invalidate = useInvalidateBoth();
  return useMutation({
    mutationFn: updateAdminSettings,
    onSuccess: invalidate,
  });
}

export function useUploadLogo() {
  const invalidate = useInvalidateBoth();
  return useMutation({
    mutationFn: ({ variant, file }: { variant: LogoVariant; file: File }) =>
      uploadLogo(variant, file),
    onSuccess: invalidate,
  });
}

export function useDeleteLogo() {
  const invalidate = useInvalidateBoth();
  return useMutation({
    mutationFn: (variant: LogoVariant) => deleteLogo(variant),
    onSuccess: invalidate,
  });
}
