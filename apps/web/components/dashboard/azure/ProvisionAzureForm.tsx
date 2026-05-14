'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { AzureProvisioningSchema } from '@hrm/dto';
import type { z } from 'zod';

type AzureProvisioningInput = z.input<typeof AzureProvisioningSchema>;
type AzureProvisioningOutput = z.infer<typeof AzureProvisioningSchema>;
import { useAzureUsersList, useLicenseSkus, useProvisionAzureUser } from '@/lib/hooks/dashboard/useAzure';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  employeeId: string;
  defaultDisplayName?: string;
  defaultUpn?: string;
  onSuccess?: (result: { azureObjectId: string; upn: string }) => void;
}

export function ProvisionAzureForm({ employeeId, defaultDisplayName = '', defaultUpn = '', onSuccess }: Props) {
  const t = useTranslations('azure');
  const pushToast = useUIStore((s) => s.pushToast);
  const [expanded, setExpanded] = useState(false);
  const [managerSearch, setManagerSearch] = useState('');

  const { data: managerCandidates } = useAzureUsersList(managerSearch || undefined);
  const { data: licenseSkus } = useLicenseSkus();
  const provisionMutation = useProvisionAzureUser(employeeId);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<AzureProvisioningInput, unknown, AzureProvisioningOutput>({
    resolver: zodResolver(AzureProvisioningSchema),
    defaultValues: {
      displayName: defaultDisplayName,
      upn: defaultUpn,
      passwordStrategy: 'auto_generate',
      licenseSkuIds: [],
    },
  });

  async function onSubmit(data: AzureProvisioningOutput) {
    try {
      const result = await provisionMutation.mutateAsync(data as Record<string, unknown>);
      pushToast({ variant: 'success', title: t('provisionTitle') });
      onSuccess?.(result as { azureObjectId: string; upn: string });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : String(err);
      pushToast({ variant: 'error', title: message });
    }
  }

  return (
    <div className="rounded-md border border-border">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
        aria-expanded={expanded}
      >
        <span>{t('provisionAzure')}</span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 border-t border-border px-4 pb-4 pt-4">
          {/* Display Name */}
          <div className="space-y-1.5">
            <Label htmlFor="az-displayName">{t('displayName')}</Label>
            <Input id="az-displayName" {...register('displayName')} aria-invalid={!!errors.displayName} />
            {errors.displayName && <p className="text-xs text-destructive">{errors.displayName.message}</p>}
          </div>

          {/* UPN */}
          <div className="space-y-1.5">
            <Label htmlFor="az-upn">{t('upn')}</Label>
            <Input id="az-upn" type="email" {...register('upn')} aria-invalid={!!errors.upn} />
            {errors.upn && <p className="text-xs text-destructive">{errors.upn.message}</p>}
          </div>

          {/* Given Name + Surname */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="az-givenName">{t('givenName')}</Label>
              <Input id="az-givenName" {...register('givenName')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="az-surname">{t('surname')}</Label>
              <Input id="az-surname" {...register('surname')} />
            </div>
          </div>

          {/* Usage Location */}
          <div className="space-y-1.5">
            <Label htmlFor="az-usageLocation">{t('usageLocation')}</Label>
            <Input id="az-usageLocation" maxLength={2} {...register('usageLocation')} />
          </div>

          {/* Password Strategy */}
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t('passwordStrategy')}</legend>
            <Controller
              name="passwordStrategy"
              control={control}
              render={({ field }) => (
                <div className="flex flex-col gap-2">
                  {(['auto_generate', 'invite_email'] as const).map((strategy) => (
                    <label key={strategy} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="radio"
                        value={strategy}
                        checked={field.value === strategy}
                        onChange={() => field.onChange(strategy)}
                        className="h-4 w-4"
                      />
                      {t(strategy === 'auto_generate' ? 'autoGenerate' : 'inviteEmail')}
                    </label>
                  ))}
                </div>
              )}
            />
          </fieldset>

          {/* Manager Picker */}
          <div className="space-y-1.5">
            <Label>{t('managerPicker')}</Label>
            <Input
              type="text"
              placeholder={t('searchUsers')}
              value={managerSearch}
              onChange={(e) => setManagerSearch(e.target.value)}
            />
            <Controller
              name="managerAzureObjectId"
              control={control}
              render={({ field }) => (
                <div className="max-h-32 overflow-y-auto rounded-md border border-input">
                  <label className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-accent">
                    <input
                      type="radio"
                      name="manager"
                      value=""
                      checked={!field.value}
                      onChange={() => field.onChange(null)}
                      className="h-3.5 w-3.5"
                    />
                    <span className="text-muted-foreground">{t('noManager')}</span>
                  </label>
                  {managerCandidates?.filter((c) => c.account_enabled).map((c) => (
                    <label key={c.azure_object_id} className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-accent">
                      <input
                        type="radio"
                        name="manager"
                        value={c.azure_object_id}
                        checked={field.value === c.azure_object_id}
                        onChange={() => field.onChange(c.azure_object_id)}
                        className="h-3.5 w-3.5"
                      />
                      <span>{c.display_name}</span>
                      <span className="text-xs text-muted-foreground ms-auto">{c.upn}</span>
                    </label>
                  ))}
                </div>
              )}
            />
          </div>

          {/* License Picker */}
          {licenseSkus && licenseSkus.length > 0 && (
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">{t('licensePicker')}</legend>
              <Controller
                name="licenseSkuIds"
                control={control}
                render={({ field }) => (
                  <div className="space-y-1">
                    {licenseSkus.map((sku) => {
                      const remaining = sku.remaining;
                      const disabled = remaining <= 0;
                      return (
                        <label
                          key={sku.sku_id}
                          className={`flex items-center gap-2 text-sm cursor-pointer ${disabled ? 'opacity-50' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={(field.value ?? []).includes(sku.sku_id)}
                            onChange={(e) => {
                              const current = field.value ?? [];
                              if (e.target.checked) {
                                field.onChange([...current, sku.sku_id]);
                              } else {
                                field.onChange(current.filter((id) => id !== sku.sku_id));
                              }
                            }}
                            disabled={disabled && !(field.value ?? []).includes(sku.sku_id)}
                            className="h-4 w-4"
                          />
                          <span>{sku.sku_part_number}</span>
                          <span className="text-xs text-muted-foreground ms-auto">
                            {disabled ? t('noSeatsAvailable') : t('seatsRemaining', { remaining })}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              />
            </fieldset>
          )}

          <Button type="submit" disabled={provisionMutation.isPending} className="w-full">
            {provisionMutation.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('provisionAzure')}
          </Button>
        </form>
      )}
    </div>
  );
}
