'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import {
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  uploadAvatar,
  importEmployees,
  listDepartments,
  listPositions,
  listEmployeesSelect,
} from '@/lib/api/dashboard/employees';
import type { EmployeeResource, EmployeeStatus, EmployeeLevel } from '@hrm/types';
import type { CreateEmployeeDto, UpdateEmployeeDto } from '@hrm/dto';

type EmployeeFilters = {
  search?: string;
  department_id?: string;
  status?: EmployeeStatus;
  level?: EmployeeLevel;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
};

const VALID_SORT_FIELDS = [
  'name',
  'email',
  'employee_id',
  'created_at',
  'company_date_of_joining',
] as const;
type ValidSortField = (typeof VALID_SORT_FIELDS)[number];

function toValidSortBy(s: string | undefined): ValidSortField | undefined {
  return VALID_SORT_FIELDS.includes(s as ValidSortField) ? (s as ValidSortField) : undefined;
}

export function useEmployees(filters: EmployeeFilters) {
  return useQuery({
    queryKey: ['employees', filters],
    queryFn: () => listEmployees({ ...filters, sort_by: toValidSortBy(filters.sort_by) }),
    staleTime: 30 * 1000,
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ['employees', id],
    queryFn: () => getEmployee(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: listDepartments,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePositions() {
  return useQuery({
    queryKey: ['positions'],
    queryFn: listPositions,
    staleTime: 5 * 60 * 1000,
  });
}

export function useEmployeesSelect() {
  return useQuery({
    queryKey: ['employees-select'],
    queryFn: listEmployeesSelect,
    staleTime: 2 * 60 * 1000,
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('employees.create');
  return useMutation({
    mutationFn: (data: CreateEmployeeDto) => createEmployee(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('error') });
    },
  });
}

export function useUpdateEmployee(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateEmployeeDto) => updateEmployee(id, data),
    onMutate: async (newData) => {
      await queryClient.cancelQueries({ queryKey: ['employees', id] });
      const snapshot = queryClient.getQueryData<EmployeeResource>(['employees', id]);
      if (snapshot && newData.status) {
        queryClient.setQueryData<EmployeeResource>(['employees', id], {
          ...snapshot,
          status: newData.status as EmployeeResource['status'],
        });
      }
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      // Roll back optimistic update — callers supply their own error toast
      if (context?.snapshot) {
        queryClient.setQueryData(['employees', id], context.snapshot);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['employees', id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('employees.delete');
  return useMutation({
    mutationFn: (id: string) => deleteEmployee(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      pushToast({ variant: 'success', title: t('success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('error') });
    },
  });
}

export function useUploadAvatar(id: string) {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('employees.avatar');
  return useMutation({
    mutationFn: (file: File) => uploadAvatar(id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees', id] });
      pushToast({ variant: 'success', title: t('upload') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('error') });
    },
  });
}

export function useStatusToggle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: EmployeeResource['status'] }) =>
      updateEmployee(id, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['employees', id] });
      const snapshot = queryClient.getQueryData<EmployeeResource>(['employees', id]);
      if (snapshot) {
        queryClient.setQueryData<EmployeeResource>(['employees', id], { ...snapshot, status });
      }
      return { snapshot, id };
    },
    onError: (_err, _vars, context) => {
      if (context?.snapshot && context.id) {
        queryClient.setQueryData(['employees', context.id], context.snapshot);
      }
    },
    onSettled: (_data, _err, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['employees', id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useImportEmployees() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importEmployees(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}
