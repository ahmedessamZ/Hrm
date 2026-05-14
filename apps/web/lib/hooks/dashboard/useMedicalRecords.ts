'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  type MedicalRecordFilters,
  listMedicalRecords,
  getMedicalRecord,
  getMedicalRecordsByEmployee,
  createMedicalRecord,
  updateMedicalRecord,
  deleteMedicalRecord,
} from '@/lib/api/dashboard/medical-records';
import {
  computeMedicalRecordStats,
  type MedicalRecordStats,
} from '@/lib/helpers/computeMedicalRecordStats';
import type {
  MedicalRecordResource,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateMedicalRecordDto,
  UpdateMedicalRecordDto,
} from '@hrm/dto';
import { useUIStore } from '@/stores/ui';

export const medicalRecordsKeys = {
  all: ['medical-records'] as const,
  list: (filters: MedicalRecordFilters) =>
    [...medicalRecordsKeys.all, 'list', filters] as const,
  stats: () => [...medicalRecordsKeys.all, 'stats'] as const,
  detail: (id: string) => [...medicalRecordsKeys.all, 'detail', id] as const,
  byEmployee: (employeeId: string) =>
    [...medicalRecordsKeys.all, 'employee', employeeId] as const,
};

export function useMedicalRecords(
  filters: MedicalRecordFilters,
  initialData?: PaginatedResponse<MedicalRecordResource>,
) {
  return useQuery<PaginatedResponse<MedicalRecordResource>>({
    queryKey: medicalRecordsKeys.list(filters),
    queryFn: () => listMedicalRecords(filters),
    staleTime: 30 * 1000,
    initialData,
  });
}

export function useMedicalRecord(id: string) {
  return useQuery<MedicalRecordResource>({
    queryKey: medicalRecordsKeys.detail(id),
    queryFn: () => getMedicalRecord(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useMedicalRecordsByEmployee(employeeId: string) {
  return useQuery<MedicalRecordResource[]>({
    queryKey: medicalRecordsKeys.byEmployee(employeeId),
    queryFn: () => getMedicalRecordsByEmployee(employeeId),
    enabled: !!employeeId,
    staleTime: 30 * 1000,
  });
}

/**
 * Fetches the unbounded list (`?limit=100`) and derives the 5 V2 stat tiles
 * client-side via `computeMedicalRecordStats`. Cached `staleTime: 5 minutes`.
 *
 * Reused by both `MedicalRecordStats` (5 tiles) and `MedicalRecordFilterChips`
 * (per-status counts) so the two render off the same cache.
 */
export function useMedicalRecordStats() {
  return useQuery<MedicalRecordStats>({
    queryKey: medicalRecordsKeys.stats(),
    queryFn: async () => {
      const res = await listMedicalRecords({ limit: 100, page: 1 });
      return computeMedicalRecordStats(res.data);
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateMedicalRecord() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('medicalInsurance');
  return useMutation({
    mutationFn: (data: CreateMedicalRecordDto) => createMedicalRecord(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: medicalRecordsKeys.all });
      pushToast({ variant: 'success', title: t('toast.created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.createError') });
    },
  });
}

export function useUpdateMedicalRecord(id: string) {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('medicalInsurance');
  return useMutation({
    mutationFn: (data: UpdateMedicalRecordDto) => updateMedicalRecord(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: medicalRecordsKeys.all });
      pushToast({ variant: 'success', title: t('toast.updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.updateError') });
    },
  });
}

export function useDeleteMedicalRecord() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('medicalInsurance');
  return useMutation({
    mutationFn: (id: string) => deleteMedicalRecord(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: medicalRecordsKeys.all });
      pushToast({ variant: 'success', title: t('toast.deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.deleteError') });
    },
  });
}
