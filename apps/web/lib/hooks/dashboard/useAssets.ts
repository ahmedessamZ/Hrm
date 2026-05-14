'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  type AssetFilters,
  listAssets,
  getAsset,
  createAsset,
  updateAsset,
  deleteAsset,
  assignAsset,
  returnAsset,
} from '@/lib/api/dashboard/assets';
import type {
  AdminAssetResource,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateAssetDto,
  UpdateAssetDto,
  AssignAssetDto,
} from '@hrm/dto';
import { useUIStore } from '@/stores/ui';

export const assetsKeys = {
  all: ['assets'] as const,
  list: (filters: AssetFilters) =>
    [...assetsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...assetsKeys.all, 'detail', id] as const,
};

export function useAssets(
  filters: AssetFilters,
  initialData?: PaginatedResponse<AdminAssetResource>,
  options?: { enabled?: boolean },
) {
  return useQuery<PaginatedResponse<AdminAssetResource>>({
    queryKey: assetsKeys.list(filters),
    queryFn: () => listAssets(filters),
    staleTime: 30 * 1000,
    // When the page is server-rendered with the same filters, seed the cache
    // from the server payload so the table is filled on first paint and TTFP
    // matches the heading. The query still revalidates on mount.
    initialData,
    enabled: options?.enabled ?? true,
  });
}

export function useAsset(id: string) {
  return useQuery<AdminAssetResource>({
    queryKey: assetsKeys.detail(id),
    queryFn: () => getAsset(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateAsset() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('assets');
  return useMutation({
    mutationFn: (data: CreateAssetDto) => createAsset(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: assetsKeys.all });
      pushToast({ variant: 'success', title: t('create.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('create.error') });
    },
  });
}

export function useUpdateAsset(id: string) {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('assets');
  return useMutation({
    mutationFn: (data: UpdateAssetDto) => updateAsset(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: assetsKeys.all });
      queryClient.invalidateQueries({ queryKey: assetsKeys.detail(id) });
      pushToast({ variant: 'success', title: t('update.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('update.error') });
    },
  });
}

export function useDeleteAsset() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('assets');
  return useMutation({
    mutationFn: (id: string) => deleteAsset(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: assetsKeys.all });
      pushToast({ variant: 'success', title: t('delete.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('delete.error') });
    },
  });
}

export function useAssignAsset() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('assets');
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AssignAssetDto }) =>
      assignAsset(id, data),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: assetsKeys.all });
      queryClient.invalidateQueries({ queryKey: assetsKeys.detail(id) });
      pushToast({ variant: 'success', title: t('assign.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('assign.error') });
    },
  });
}

export function useReturnAsset() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('assets');
  return useMutation({
    mutationFn: (id: string) => returnAsset(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: assetsKeys.all });
      queryClient.invalidateQueries({ queryKey: assetsKeys.detail(id) });
      pushToast({ variant: 'success', title: t('return.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('return.error') });
    },
  });
}
