'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import type { AzureUserMappingResponse } from '@hrm/types';
import { useAzureUsersList, useUpdateManager } from '@/lib/hooks/dashboard/useAzure';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  user: AzureUserMappingResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AzureManagerDialog({ user, open, onOpenChange }: Props) {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const pushToast = useUIStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(user.manager_id);

  const { data: candidates } = useAzureUsersList(search || undefined);
  const updateMutation = useUpdateManager(user.id);

  async function handleSave() {
    try {
      await updateMutation.mutateAsync({ newManagerAzureObjectId: selectedId });
      pushToast({ variant: 'success', title: t('managerTitle') });
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : String(err);
      pushToast({ variant: 'error', title: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('managerTitle')}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <input
            type="text"
            placeholder={t('searchUsers')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />

          <div className="space-y-1 max-h-48 overflow-y-auto">
            <label className="flex items-center gap-2 cursor-pointer text-sm px-2 py-1.5 rounded hover:bg-accent">
              <input
                type="radio"
                name="manager"
                value=""
                checked={selectedId === null}
                onChange={() => setSelectedId(null)}
                className="h-4 w-4"
              />
              <span className="text-muted-foreground">{t('noManager')}</span>
            </label>

            {candidates?.map((c) => {
              const disabled = !c.account_enabled;
              return (
                <label
                  key={c.azure_object_id}
                  className={`flex items-center gap-2 cursor-pointer text-sm px-2 py-1.5 rounded hover:bg-accent ${disabled ? 'opacity-50' : ''}`}
                >
                  <input
                    type="radio"
                    name="manager"
                    value={c.azure_object_id}
                    checked={selectedId === c.azure_object_id}
                    onChange={() => !disabled && setSelectedId(c.azure_object_id)}
                    disabled={disabled}
                    className="h-4 w-4"
                  />
                  <span>{c.display_name}</span>
                  <span className="text-xs text-muted-foreground ms-auto">{c.upn}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('cancel')}
          </Button>
          <Button disabled={updateMutation.isPending} onClick={handleSave}>
            {updateMutation.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {tCommon('save')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
