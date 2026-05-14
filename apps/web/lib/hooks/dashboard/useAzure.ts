'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAzureSettings,
  saveAzureSettings,
  testAzureConnection,
  listAzureUsers,
  getAzureUser,
  getDirectReports,
  getSharedMailboxes,
  deactivateAzureUser,
  listAzureUsersPicker,
  getLicenseSkus,
  provisionAzureUser,
  updateUserLicenses,
  updateUserManager,
  retryHrmTermination,
  getAuditLogs,
} from '@/lib/api/dashboard/azure';
import type { UpdateAzureSettingsDto, DeactivateAzureUserDto, PatchLicensesDto, PatchManagerDto } from '@hrm/dto';

export function useAzureSettings() {
  return useQuery({
    queryKey: ['azure', 'settings'],
    queryFn: getAzureSettings,
  });
}

export function useSaveAzureSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateAzureSettingsDto) => saveAzureSettings(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['azure', 'settings'] }),
  });
}

export function useAzureTestConnection() {
  return useMutation({
    mutationFn: testAzureConnection,
  });
}

export function useAzureUsers(params?: { page?: number; limit?: number; search?: string }) {
  return useQuery({
    queryKey: ['azure', 'users', params],
    queryFn: () => listAzureUsers(params),
  });
}

export function useAzureUser(mappingId: string) {
  return useQuery({
    queryKey: ['azure', 'users', mappingId],
    queryFn: () => getAzureUser(mappingId),
    enabled: !!mappingId,
  });
}

export function useDirectReports(mappingId: string) {
  return useQuery({
    queryKey: ['azure', 'directReports', mappingId],
    queryFn: () => getDirectReports(mappingId),
    enabled: !!mappingId,
  });
}

export function useSharedMailboxes() {
  return useQuery({
    queryKey: ['azure', 'sharedMailboxes'],
    queryFn: getSharedMailboxes,
  });
}

export function useDeactivateAzureUser(mappingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: DeactivateAzureUserDto) => deactivateAzureUser(mappingId, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['azure', 'users'] });
    },
  });
}

export function useAzureUsersList(search?: string) {
  return useQuery({
    queryKey: ['azure', 'picker', search],
    queryFn: () => listAzureUsersPicker(search),
    enabled: search !== undefined,
  });
}

export function useAzureUserByEmployee(employeeId: string) {
  return useQuery({
    queryKey: ['azure', 'byEmployee', employeeId],
    queryFn: () => listAzureUsers({ employeeId, limit: 1 }).then((r) => r.data[0] ?? null),
    enabled: !!employeeId,
  });
}

export function useLicenseSkus() {
  return useQuery({
    queryKey: ['azure', 'licenseSkus'],
    queryFn: getLicenseSkus,
  });
}

export function useProvisionAzureUser(employeeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => provisionAzureUser(employeeId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employees', employeeId] }),
  });
}

export function useUpdateLicenses(mappingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: PatchLicensesDto) => updateUserLicenses(mappingId, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['azure', 'users', mappingId] }),
  });
}

export function useUpdateManager(mappingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: PatchManagerDto) => updateUserManager(mappingId, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['azure', 'users', mappingId] }),
  });
}

export function useRetryHrmTermination(mappingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => retryHrmTermination(mappingId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['azure', 'users'] }),
  });
}

export function useAzureAuditLogs(params?: {
  mappingId?: string;
  operation?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ['azure', 'auditLogs', params],
    queryFn: () => getAuditLogs(params),
  });
}
