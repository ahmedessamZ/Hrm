'use client';

import { useEffect } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { ApiError } from '@/lib/api/client';
import { useUpdateSettings } from '@/lib/hooks/dashboard/useSettings';
import { useUIStore } from '@/stores/ui';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import type { SettingsResource } from '@hrm/types';
import { CompanyInfoSection } from './CompanyInfoSection';
import { BrandingSection } from './BrandingSection';
import { RegionalSection } from './RegionalSection';
import {
  SettingsFormSchema,
  toFormValues,
  type SettingsFormValues,
} from './SettingsForm.schemas';

interface Props {
  settings: SettingsResource;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function SettingsForm({ settings, onDirtyChange }: Props) {
  const t = useTranslations('settings');
  const { can } = usePermission();
  const canUpdate = can(PERMISSIONS.SETTINGS_UPDATE);
  const pushToast = useUIStore((s) => s.pushToast);
  const updateMutation = useUpdateSettings();

  const methods = useForm<SettingsFormValues>({
    resolver: zodResolver(SettingsFormSchema),
    defaultValues: toFormValues(settings),
    mode: 'onBlur',
  });

  const {
    handleSubmit,
    reset,
    setError,
    formState: { isDirty, isSubmitting },
  } = methods;

  useEffect(() => {
    // Re-sync form when the upstream settings query invalidates (e.g. after a
    // logo upload). Skip when the form is dirty — otherwise an unrelated query
    // refetch would silently wipe the admin's in-progress text edits.
    if (isDirty) return;
    reset(toFormValues(settings));
  }, [settings, reset, isDirty]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const next = await updateMutation.mutateAsync(values);
      reset(toFormValues(next));
      pushToast({ variant: 'success', title: t('saved') });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        for (const [field, msgs] of Object.entries(err.errors)) {
          if (field in values && Array.isArray(msgs) && msgs.length > 0) {
            setError(field as keyof SettingsFormValues, {
              type: 'server',
              message: msgs[0],
            });
          }
        }
      } else {
        pushToast({
          variant: 'error',
          title: t('saveError'),
          description: err instanceof Error ? err.message : undefined,
        });
      }
    }
  });

  const submitting = isSubmitting || updateMutation.isPending;

  return (
    <FormProvider {...methods}>
      <form onSubmit={onSubmit} className="space-y-6">
        <CompanyInfoSection disabled={!canUpdate || submitting} />
        <BrandingSection disabled={!canUpdate || submitting} />
        <RegionalSection disabled={!canUpdate || submitting} />

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={!canUpdate || submitting || !isDirty}
          >
            {submitting && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('save')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
