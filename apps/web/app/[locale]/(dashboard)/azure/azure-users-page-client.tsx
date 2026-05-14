'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { AzureUserMappingResponse } from '@hrm/types';
import { useAzureUsers } from '@/lib/hooks/dashboard/useAzure';
import { AzureUsersTable } from '@/components/dashboard/azure/AzureUsersTable';
import { DeactivateUserModal } from '@/components/dashboard/azure/DeactivateUserModal';
import { Input } from '@/components/ui/input';

export function AzureUsersPageClient() {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState<AzureUserMappingResponse | null>(null);

  const { data, isLoading } = useAzureUsers({ page, limit: 20, search: search || undefined });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
          aria-label={t('usersTitle')}
        />
      </div>

      {isLoading ? (
        <div className="flex h-32 items-center justify-center text-muted-foreground text-sm" role="status">
          {tCommon('loading')}
        </div>
      ) : (
        <AzureUsersTable
          data={data?.data ?? []}
          total={data?.meta?.total ?? 0}
          page={page}
          onPageChange={setPage}
          onDeactivate={setDeactivateTarget}
        />
      )}

      {deactivateTarget && (
        <DeactivateUserModal
          user={deactivateTarget}
          open={!!deactivateTarget}
          onOpenChange={(open) => !open && setDeactivateTarget(null)}
        />
      )}
    </div>
  );
}
