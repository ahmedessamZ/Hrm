'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import {
  listRequests,
  getRequest,
  approveRequest,
  rejectRequest,
  escalateRequest,
  listAdmins,
  listVacationTypes,
  createVacationType,
  updateVacationType,
  deleteVacationType,
  listAttendanceTypes,
  createAttendanceType,
  updateAttendanceType,
  deleteAttendanceType,
  type RequestFilters,
} from '@/lib/api/dashboard/requests';
import type { CreateVacationTypeDto, UpdateVacationTypeDto, CreateAttendanceTypeDto, UpdateAttendanceTypeDto } from '@hrm/dto';

// ── Requests ──────────────────────────────────────────────────────────────

export function useRequests(filters: RequestFilters) {
  return useQuery({
    queryKey: ['requests', filters],
    queryFn: () => listRequests(filters),
    staleTime: 30 * 1000,
  });
}

export function useRequest(id: string) {
  return useQuery({
    queryKey: ['requests', id],
    queryFn: () => getRequest(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useApproveRequest() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) => approveRequest(id, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      pushToast({ variant: 'success', title: t('approve.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('approve.error') });
    },
  });
}

export function useRejectRequest() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: ({ id, rejection_reason }: { id: string; rejection_reason: string }) =>
      rejectRequest(id, rejection_reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      pushToast({ variant: 'success', title: t('reject.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('reject.error') });
    },
  });
}

export function useEscalateRequest() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: ({ id, escalated_to }: { id: string; escalated_to: string }) =>
      escalateRequest(id, escalated_to),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      pushToast({ variant: 'success', title: t('escalate.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('escalate.error') });
    },
  });
}

// ── Admins (for escalation combobox) ──────────────────────────────────────

export function useAdmins() {
  return useQuery({
    queryKey: ['admins'],
    queryFn: listAdmins,
    staleTime: 5 * 60 * 1000,
  });
}

// ── Vacation Types ─────────────────────────────────────────────────────────

export function useVacationTypes() {
  return useQuery({
    queryKey: ['vacation-types'],
    queryFn: listVacationTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateVacationType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: (data: CreateVacationTypeDto) => createVacationType(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacation-types'] });
      pushToast({ variant: 'success', title: t('vacationType.create.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('vacationType.create.error') });
    },
  });
}

export function useUpdateVacationType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateVacationTypeDto }) =>
      updateVacationType(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacation-types'] });
      pushToast({ variant: 'success', title: t('vacationType.update.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('vacationType.update.error') });
    },
  });
}

export function useDeleteVacationType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: (id: string) => deleteVacationType(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacation-types'] });
      pushToast({ variant: 'success', title: t('vacationType.delete.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('vacationType.delete.error') });
    },
  });
}

// ── Attendance Types ───────────────────────────────────────────────────────

export function useAttendanceTypes() {
  return useQuery({
    queryKey: ['attendance-types'],
    queryFn: listAttendanceTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateAttendanceType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: (data: CreateAttendanceTypeDto) => createAttendanceType(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-types'] });
      pushToast({ variant: 'success', title: t('attendanceType.create.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('attendanceType.create.error') });
    },
  });
}

export function useUpdateAttendanceType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateAttendanceTypeDto }) =>
      updateAttendanceType(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-types'] });
      pushToast({ variant: 'success', title: t('attendanceType.update.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('attendanceType.update.error') });
    },
  });
}

export function useDeleteAttendanceType() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('requests');
  return useMutation({
    mutationFn: (id: string) => deleteAttendanceType(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-types'] });
      pushToast({ variant: 'success', title: t('attendanceType.delete.success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('attendanceType.delete.error') });
    },
  });
}
