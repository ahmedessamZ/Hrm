'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  buildFolderTree,
  type FolderNode,
} from '@/lib/helpers/buildFolderTree';
import {
  listFolders,
  getFolder,
  createFolder,
  updateFolder,
  deleteFolder,
} from '@/lib/api/dashboard/folders';
import {
  type DocumentFilters,
  listDocuments,
  getDocument,
  updateDocument,
  softDeleteDocument,
  restoreDocument,
  uploadDocument,
} from '@/lib/api/dashboard/documents';
import type {
  DocumentResource,
  FolderResource,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateFolderDto,
  UpdateFolderDto,
  UpdateDocumentDto,
} from '@hrm/dto';
import { useUIStore } from '@/stores/ui';

export const foldersKeys = {
  all: ['folders'] as const,
  tree: () => [...foldersKeys.all, 'tree'] as const,
  list: () => [...foldersKeys.all, 'list'] as const,
  detail: (id: string) => [...foldersKeys.all, 'detail', id] as const,
};

export const documentsKeys = {
  all: ['documents'] as const,
  list: (filters: DocumentFilters) =>
    [...documentsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...documentsKeys.all, 'detail', id] as const,
};

// ============================================================================
// Folder hooks
// ============================================================================

export function useFolderTree() {
  return useQuery<FolderNode[]>({
    queryKey: foldersKeys.tree(),
    queryFn: async () => {
      const flat = await listFolders({ include_descendants: true });
      return buildFolderTree(flat);
    },
    staleTime: 60_000,
  });
}

export function useFolders() {
  return useQuery<FolderResource[]>({
    queryKey: foldersKeys.list(),
    queryFn: () => listFolders({ include_descendants: true }),
    staleTime: 60_000,
  });
}

export function useFolder(id: string) {
  return useQuery<FolderResource>({
    queryKey: foldersKeys.detail(id),
    queryFn: () => getFolder(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateFolder() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('documents.folder');
  return useMutation({
    mutationFn: (data: CreateFolderDto) => createFolder(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: foldersKeys.all });
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      pushToast({ variant: 'success', title: t('createSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('createError') });
    },
  });
}

export function useUpdateFolder(id: string) {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('documents.folder');
  return useMutation({
    mutationFn: (data: UpdateFolderDto) => updateFolder(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: foldersKeys.all });
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      pushToast({ variant: 'success', title: t('updateSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('updateError') });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('documents.folder');
  return useMutation({
    mutationFn: (id: string) => deleteFolder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: foldersKeys.all });
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      pushToast({ variant: 'success', title: t('deleteSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('deleteError') });
    },
  });
}

// ============================================================================
// Document hooks
// ============================================================================

export function useDocuments(filters: DocumentFilters) {
  return useQuery<PaginatedResponse<DocumentResource>>({
    queryKey: documentsKeys.list(filters),
    queryFn: () => listDocuments(filters),
    staleTime: 30 * 1000,
  });
}

export function useDocument(id: string) {
  return useQuery<DocumentResource>({
    queryKey: documentsKeys.detail(id),
    queryFn: () => getDocument(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      formData,
      onProgress,
    }: {
      formData: FormData;
      onProgress: (transferred: number, total: number) => void;
    }) => uploadDocument(formData, onProgress),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      queryClient.invalidateQueries({ queryKey: foldersKeys.tree() });
    },
  });
}

export function useUpdateDocument(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateDocumentDto) => updateDocument(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      queryClient.invalidateQueries({ queryKey: documentsKeys.detail(id) });
    },
  });
}

export function useSoftDeleteDocument() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('documents.delete');
  return useMutation({
    mutationFn: (id: string) => softDeleteDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      queryClient.invalidateQueries({ queryKey: foldersKeys.tree() });
      pushToast({ variant: 'success', title: t('success') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('error') });
    },
  });
}

export function useRestoreDocument() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('documents.trash');
  return useMutation({
    mutationFn: (id: string) => restoreDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.all });
      queryClient.invalidateQueries({ queryKey: foldersKeys.tree() });
      pushToast({ variant: 'success', title: t('restoreSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('restoreError') });
    },
  });
}
