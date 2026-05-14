'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import {
  listJobs,
  createJob,
  getJob,
  updateJob,
  deleteJob,
  listJobApplications,
  getApplication,
  moveApplicationStage,
  addApplicationNote,
  listStages,
  createStage,
  updateStage,
  deleteStage,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listCustomQuestions,
  createCustomQuestion,
  updateCustomQuestion,
  deleteCustomQuestion,
  listDepartments,
  listPositions,
  type JobFilters,
  type ApplicationFilters,
  type CreateJobPayload,
  type UpdateJobPayload,
  type MoveStagePayload,
  type CreateNotePayload,
  type CreateStagePayload,
  type UpdateStagePayload,
  type CreateCategoryPayload,
  type UpdateCategoryPayload,
  type CreateQuestionPayload,
  type UpdateQuestionPayload,
} from '@/lib/api/dashboard/recruitment';

// ── Query Key Factory ──────────────────────────────────────────────────────

export const recruitmentKeys = {
  jobs: {
    all: ['recruitment', 'jobs'] as const,
    list: (q: JobFilters) => ['recruitment', 'jobs', 'list', q] as const,
    detail: (id: string) => ['recruitment', 'jobs', id] as const,
    applications: (id: string, q: ApplicationFilters) =>
      ['recruitment', 'jobs', id, 'applications', q] as const,
  },
  applications: {
    all: ['recruitment', 'applications'] as const,
    detail: (id: string) => ['recruitment', 'applications', id] as const,
  },
  stages: { all: ['recruitment', 'stages'] as const },
  categories: { all: ['recruitment', 'categories'] as const },
  customQuestions: { all: ['recruitment', 'custom-questions'] as const },
  departments: { all: ['departments'] as const },
  positions: { all: ['positions'] as const },
};

// ── Jobs ──────────────────────────────────────────────────────────────────

export function useJobs(
  filters: JobFilters = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: recruitmentKeys.jobs.list(filters),
    queryFn: () => listJobs(filters),
    staleTime: 30 * 1000,
    enabled: options?.enabled ?? true,
  });
}

export function useJob(id: string) {
  return useQuery({
    queryKey: recruitmentKeys.jobs.detail(id),
    queryFn: () => getJob(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (payload: CreateJobPayload) => createJob(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.jobs.all });
      pushToast({ variant: 'success', title: t('toasts.job_created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.job_create_error') });
    },
  });
}

export function useUpdateJob() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateJobPayload }) =>
      updateJob(id, payload),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.jobs.all });
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.jobs.detail(id) });
      pushToast({ variant: 'success', title: t('toasts.job_updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.job_update_error') });
    },
  });
}

export function useDeleteJob() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (id: string) => deleteJob(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.jobs.all });
      pushToast({ variant: 'success', title: t('toasts.job_deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.job_delete_error') });
    },
  });
}

// ── Applications ──────────────────────────────────────────────────────────

export function useJobApplications(jobId: string, filters: ApplicationFilters = {}) {
  return useQuery({
    queryKey: recruitmentKeys.jobs.applications(jobId, filters),
    queryFn: () => listJobApplications(jobId, filters),
    enabled: !!jobId,
    staleTime: 30 * 1000,
  });
}

export function useApplication(id: string) {
  return useQuery({
    queryKey: recruitmentKeys.applications.detail(id),
    queryFn: () => getApplication(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useUpdateApplicationStage() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: MoveStagePayload }) =>
      moveApplicationStage(id, payload),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.applications.all });
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.applications.detail(id) });
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.jobs.all });
      pushToast({ variant: 'success', title: t('toasts.stage_moved') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.stage_move_error') });
    },
  });
}

export function useAddApplicationNote() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateNotePayload }) =>
      addApplicationNote(id, payload),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.applications.detail(id) });
      pushToast({ variant: 'success', title: t('toasts.note_added') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.note_add_error') });
    },
  });
}

// ── Pipeline Stages ───────────────────────────────────────────────────────

export function useStages() {
  return useQuery({
    queryKey: recruitmentKeys.stages.all,
    queryFn: () => listStages(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateStage() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (payload: CreateStagePayload) => createStage(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.stages.all });
      pushToast({ variant: 'success', title: t('toasts.stage_created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.stage_create_error') });
    },
  });
}

export function useUpdateStage() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateStagePayload }) =>
      updateStage(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.stages.all });
      pushToast({ variant: 'success', title: t('toasts.stage_updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.stage_update_error') });
    },
  });
}

export function useDeleteStage() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (id: string) => deleteStage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.stages.all });
      pushToast({ variant: 'success', title: t('toasts.stage_deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.stage_delete_error') });
    },
  });
}

// ── Job Categories ─────────────────────────────────────────────────────────

export function useCategories() {
  return useQuery({
    queryKey: recruitmentKeys.categories.all,
    queryFn: listCategories,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (payload: CreateCategoryPayload) => createCategory(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.categories.all });
      pushToast({ variant: 'success', title: t('toasts.category_created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.category_create_error') });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCategoryPayload }) =>
      updateCategory(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.categories.all });
      pushToast({ variant: 'success', title: t('toasts.category_updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.category_update_error') });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.categories.all });
      pushToast({ variant: 'success', title: t('toasts.category_deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.category_delete_error') });
    },
  });
}

// ── Custom Questions ───────────────────────────────────────────────────────

export function useCustomQuestions() {
  return useQuery({
    queryKey: recruitmentKeys.customQuestions.all,
    queryFn: listCustomQuestions,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateCustomQuestion() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (payload: CreateQuestionPayload) => createCustomQuestion(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.customQuestions.all });
      pushToast({ variant: 'success', title: t('toasts.question_created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.question_create_error') });
    },
  });
}

export function useUpdateCustomQuestion() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateQuestionPayload }) =>
      updateCustomQuestion(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.customQuestions.all });
      pushToast({ variant: 'success', title: t('toasts.question_updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.question_update_error') });
    },
  });
}

export function useDeleteCustomQuestion() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('recruitment');
  return useMutation({
    mutationFn: (id: string) => deleteCustomQuestion(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recruitmentKeys.customQuestions.all });
      pushToast({ variant: 'success', title: t('toasts.question_deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toasts.question_delete_error') });
    },
  });
}

// ── Departments & Positions ────────────────────────────────────────────────

export function useDepartments() {
  return useQuery({
    queryKey: recruitmentKeys.departments.all,
    queryFn: listDepartments,
    staleTime: 10 * 60 * 1000,
  });
}

export function usePositions(departmentId?: string) {
  return useQuery({
    queryKey: departmentId ? ['positions', departmentId] : recruitmentKeys.positions.all,
    queryFn: departmentId ? () => listPositions(departmentId) : () => Promise.resolve([]),
    enabled: !!departmentId,
    staleTime: 10 * 60 * 1000,
  });
}
