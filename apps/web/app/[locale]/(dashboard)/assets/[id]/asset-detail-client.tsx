'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, Pencil, Trash2, UserPlus, UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AssetDetailCard } from '@/components/dashboard/assets/AssetDetailCard';
import { AssignDialog } from '@/components/dashboard/assets/AssignDialog';
import { ReturnDialog } from '@/components/dashboard/assets/ReturnDialog';
import { useAsset, useDeleteAsset } from '@/lib/hooks/dashboard/useAssets';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export function AssetDetailClient({ id }: { id: string }) {
  const t = useTranslations('assets');
  const router = useRouter();
  const { can } = usePermission();
  const { data: asset, isLoading, isError } = useAsset(id);
  const deleteMutation = useDeleteAsset();

  const [assignOpen, setAssignOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <LoadingSpinner size="lg" />
      </div>
    );
  }
  if (isError || !asset) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          onClick={() => router.push('/assets')}
        >
          <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
          {t('back')}
        </Button>
        <p className="text-muted-foreground">{t('detail.notFound')}</p>
      </div>
    );
  }

  const isAssignable = asset.status === 'available';
  const isReturnable = asset.status === 'assigned' && !!asset.assigned_to;
  const canDelete =
    can(PERMISSIONS.ASSETS_DELETE) &&
    (asset.status === 'available' || asset.status === 'retired');

  const handleConfirmDelete = () => {
    deleteMutation.mutate(asset.id, {
      onSuccess: () => {
        setDeleteOpen(false);
        router.push('/assets');
      },
    });
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => router.push('/assets')}
        >
          <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
          {t('back')}
        </Button>
        {/* Desktop actions */}
        <div className="hidden gap-2 md:flex">
          {can(PERMISSIONS.ASSETS_ASSIGN) && isAssignable && (
            <Button onClick={() => setAssignOpen(true)}>
              <UserPlus className="me-2 h-4 w-4" />
              {t('assign.title')}
            </Button>
          )}
          {can(PERMISSIONS.ASSETS_ASSIGN) && isReturnable && (
            <Button onClick={() => setReturnOpen(true)}>
              <UserMinus className="me-2 h-4 w-4" />
              {t('return.title')}
            </Button>
          )}
          {can(PERMISSIONS.ASSETS_UPDATE) && (
            <Button
              variant="outline"
              onClick={() => router.push(`/assets/${asset.id}/edit`)}
            >
              <Pencil className="me-2 h-4 w-4" />
              {t('actions.edit')}
            </Button>
          )}
          {canDelete && (
            <Button
              variant="outline"
              className="text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="me-2 h-4 w-4" />
              {t('actions.delete')}
            </Button>
          )}
        </div>
      </div>

      <AssetDetailCard asset={asset} />

      {/* Mobile sticky bottom action bar */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t bg-background p-3 md:hidden',
        )}
      >
        {can(PERMISSIONS.ASSETS_ASSIGN) && isAssignable && (
          <Button className="flex-1" onClick={() => setAssignOpen(true)}>
            {t('assign.title')}
          </Button>
        )}
        {can(PERMISSIONS.ASSETS_ASSIGN) && isReturnable && (
          <Button className="flex-1" onClick={() => setReturnOpen(true)}>
            {t('return.title')}
          </Button>
        )}
        {can(PERMISSIONS.ASSETS_UPDATE) && (
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => router.push(`/assets/${asset.id}/edit`)}
          >
            {t('actions.edit')}
          </Button>
        )}
        {canDelete && (
          <Button
            variant="outline"
            className="text-destructive"
            size="icon"
            onClick={() => setDeleteOpen(true)}
            aria-label={t('actions.delete')}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      <AssignDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        assetId={asset.id}
      />

      <ReturnDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        assetId={asset.id}
        assigneeName={asset.assigned_to?.name ?? ''}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('delete.title')}
        description={t('delete.message', { name: asset.name })}
        confirmLabel={t('delete.confirm')}
        variant="destructive"
        onConfirm={handleConfirmDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
