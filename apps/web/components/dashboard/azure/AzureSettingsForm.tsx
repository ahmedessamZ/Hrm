'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { UpdateAzureSettingsSchema } from '@hrm/dto';
import type { UpdateAzureSettingsDto } from '@hrm/dto';
import type { AzureSettingsResponse } from '@hrm/types';
import { ApiError } from '@/lib/api/client';
import { useAzureSettings, useSaveAzureSettings, useAzureTestConnection } from '@/lib/hooks/dashboard/useAzure';
import { useUIStore } from '@/stores/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type ConnectionStatus =
  | { type: 'idle' }
  | { type: 'loading' }
  | { type: 'success'; tenantName: string }
  | { type: 'error'; message: string };

function toFormDefaults(settings: AzureSettingsResponse | undefined): Partial<UpdateAzureSettingsDto> {
  return {
    tenantId: settings?.tenant_id ?? '',
    clientId: settings?.client_id ?? '',
    redirectUri: settings?.redirect_uri ?? '',
    gracePeriodDays: settings?.grace_period_days ?? 30,
  };
}

export function AzureSettingsForm() {
  const t = useTranslations('azure');
  const pushToast = useUIStore((s) => s.pushToast);
  const { data: settings } = useAzureSettings();
  const saveMutation = useSaveAzureSettings();
  const testMutation = useAzureTestConnection();
  const [showSecret, setShowSecret] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({ type: 'idle' });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<UpdateAzureSettingsDto>({
    resolver: zodResolver(UpdateAzureSettingsSchema),
    defaultValues: toFormDefaults(settings),
  });

  useEffect(() => {
    if (settings) reset(toFormDefaults(settings));
  }, [settings, reset]);

  async function onSubmit(dto: UpdateAzureSettingsDto) {
    try {
      await saveMutation.mutateAsync(dto);
      pushToast({ variant: 'success', title: t('saveSettings') });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : String(err);
      pushToast({ variant: 'error', title: message });
    }
  }

  async function handleTestConnection() {
    setConnectionStatus({ type: 'loading' });
    try {
      const result = await testMutation.mutateAsync();
      setConnectionStatus({ type: 'success', tenantName: result.tenant_name });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('connectionFailed');
      setConnectionStatus({ type: 'error', message });
    }
  }

  const secretIsSet = !!settings?.client_secret;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {/* Tenant ID */}
      <div className="space-y-1.5">
        <Label htmlFor="azure-tenant-id">{t('tenantId')}</Label>
        <Input
          id="azure-tenant-id"
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          aria-invalid={!!errors.tenantId}
          {...register('tenantId')}
        />
        {errors.tenantId && (
          <p className="text-xs text-destructive">{errors.tenantId.message}</p>
        )}
      </div>

      {/* Client ID */}
      <div className="space-y-1.5">
        <Label htmlFor="azure-client-id">{t('clientId')}</Label>
        <Input
          id="azure-client-id"
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          aria-invalid={!!errors.clientId}
          {...register('clientId')}
        />
        {errors.clientId && (
          <p className="text-xs text-destructive">{errors.clientId.message}</p>
        )}
      </div>

      {/* Client Secret */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="azure-client-secret">{t('clientSecret')}</Label>
          {secretIsSet && !showSecret && (
            <button
              type="button"
              onClick={() => setShowSecret(true)}
              className="text-xs text-primary hover:underline"
            >
              {t('updateSecret')}
            </button>
          )}
        </div>
        {secretIsSet && !showSecret ? (
          <Input id="azure-client-secret" value="••••••••" disabled aria-label={t('secretMasked')} />
        ) : (
          <Input
            id="azure-client-secret"
            type="password"
            autoComplete="new-password"
            placeholder={t('clientSecretPlaceholder')}
            aria-invalid={!!errors.clientSecret}
            {...register('clientSecret')}
          />
        )}
        {errors.clientSecret && (
          <p className="text-xs text-destructive">{errors.clientSecret.message}</p>
        )}
      </div>

      {/* Redirect URI */}
      <div className="space-y-1.5">
        <Label htmlFor="azure-redirect-uri">{t('redirectUri')}</Label>
        <Input
          id="azure-redirect-uri"
          type="url"
          placeholder="https://yourapp.com/auth/azure/callback"
          aria-invalid={!!errors.redirectUri}
          {...register('redirectUri')}
        />
        {errors.redirectUri && (
          <p className="text-xs text-destructive">{errors.redirectUri.message}</p>
        )}
      </div>

      {/* Grace Period */}
      <div className="space-y-1.5">
        <Label htmlFor="azure-grace-period">{t('gracePeriodDays')}</Label>
        <Input
          id="azure-grace-period"
          type="number"
          min={0}
          max={90}
          aria-invalid={!!errors.gracePeriodDays}
          {...register('gracePeriodDays', { valueAsNumber: true })}
        />
        {errors.gracePeriodDays && (
          <p className="text-xs text-destructive">{errors.gracePeriodDays.message}</p>
        )}
      </div>

      {/* Test connection result */}
      {connectionStatus.type === 'success' && (
        <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('connectionSuccess')} — {connectionStatus.tenantName}</span>
        </div>
      )}
      {connectionStatus.type === 'error' && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{connectionStatus.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('saveSettings')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={testMutation.isPending}
          onClick={handleTestConnection}
          className={cn(connectionStatus.type === 'success' && 'border-green-500 text-green-600')}
        >
          {testMutation.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('testConnection')}
        </Button>
      </div>
    </form>
  );
}
