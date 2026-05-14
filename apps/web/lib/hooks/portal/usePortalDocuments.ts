'use client';

import { useQuery } from '@tanstack/react-query';
import { portalGetDocument, portalListMyDocuments } from '@/lib/api/portal/documents';

export function usePortalMyDocuments(params?: { page?: number; per_page?: number }) {
  return useQuery({
    queryKey: ['portal', 'documents', params],
    queryFn: () => portalListMyDocuments(params),
    staleTime: 5 * 60_000,
  });
}

export function usePortalDocument(id: string) {
  return useQuery({
    queryKey: ['portal', 'documents', id],
    queryFn: () => portalGetDocument(id),
    enabled: !!id,
  });
}
