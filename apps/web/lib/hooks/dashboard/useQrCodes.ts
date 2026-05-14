'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import {
  generateQrCode,
  deactivateQrCode,
  listQrCodes,
  type GenerateQrCodePayload,
} from '@/lib/api/dashboard/qrCodes';

const qrKeys = {
  all: ['qr-codes'] as const,
  list: (params?: object) => ['qr-codes', 'list', params] as const,
};

export function useQrCodeList(params?: { page?: number; per_page?: number }) {
  return useQuery({
    queryKey: qrKeys.list(params),
    queryFn: () => listQrCodes(params),
  });
}

export function useGenerateQrCode() {
  const qc = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('qrCodes');

  return useMutation({
    mutationFn: (payload: GenerateQrCodePayload) => generateQrCode(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qrKeys.all });
      pushToast({ variant: 'success', title: t('generateSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('generateError') });
    },
  });
}

export function useDeactivateQrCode() {
  const qc = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('qrCodes');

  return useMutation({
    mutationFn: (id: string) => deactivateQrCode(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qrKeys.all });
      pushToast({ variant: 'success', title: t('deactivateSuccess') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('deactivateError') });
    },
  });
}
