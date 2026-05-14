'use client';

import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { CreateVacationTypeSchema, type CreateVacationTypeDto } from '@hrm/dto';
import type { VacationTypeResource } from '@hrm/types';

type VacationTypeFormValues = CreateVacationTypeDto;

interface VacationTypeFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultValues?: Partial<VacationTypeResource>;
  onSubmit: (data: VacationTypeFormValues) => void;
  isLoading?: boolean;
}

export function VacationTypeForm({
  open,
  onOpenChange,
  defaultValues,
  onSubmit,
  isLoading = false,
}: VacationTypeFormProps) {
  const t = useTranslations('requests.vacationType.form');
  const tc = useTranslations('common');
  const isEdit = !!defaultValues?.id;

  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<VacationTypeFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(CreateVacationTypeSchema as any),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      balance: 1,
      max_days_per_month: undefined,
      max_days_per_week: undefined,
      unlock_after_months: 0,
      notice_days: 0,
      is_paid: true,
      requires_manager_approval: false,
      requires_hr_approval: true,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: defaultValues?.name ?? '',
        balance: defaultValues?.balance ?? 1,
        max_days_per_month: defaultValues?.max_days_per_month ?? undefined,
        max_days_per_week: defaultValues?.max_days_per_week ?? undefined,
        unlock_after_months: defaultValues?.unlock_after_months ?? 0,
        notice_days: defaultValues?.notice_days ?? 0,
        is_paid: defaultValues?.is_paid ?? true,
        requires_manager_approval: defaultValues?.requires_manager_approval ?? false,
        requires_hr_approval: defaultValues?.requires_hr_approval ?? true,
        is_active: defaultValues?.is_active ?? true,
      });
    }
  }, [open, defaultValues, reset]);

  return (
    <Dialog open={open} onOpenChange={isLoading ? undefined : onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? t('edit_title') : t('create_title')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="vt-name">{t('name')}</Label>
            <Input id="vt-name" {...register('name')} placeholder={t('name_placeholder')} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="vt-balance">{t('balance')}</Label>
              <Input id="vt-balance" type="number" min={1} {...register('balance')} />
              {errors.balance && <p className="text-xs text-destructive">{errors.balance.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vt-unlock">{t('unlock_after_months')}</Label>
              <Input id="vt-unlock" type="number" min={0} {...register('unlock_after_months')} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="vt-max-month">
                {t('max_days_per_month')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
              </Label>
              <Input id="vt-max-month" type="number" min={1} {...register('max_days_per_month', { setValueAs: (v) => v === '' ? null : Number(v) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vt-max-week">
                {t('max_days_per_week')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
              </Label>
              <Input id="vt-max-week" type="number" min={1} max={7} {...register('max_days_per_week', { setValueAs: (v) => v === '' ? null : Number(v) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vt-notice">{t('notice_days')}</Label>
              <Input id="vt-notice" type="number" min={0} {...register('notice_days')} />
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-border p-3">
            {(
              [
                ['is_paid', t('is_paid')],
                ['requires_manager_approval', t('requires_manager_approval')],
                ['requires_hr_approval', t('requires_hr_approval')],
                ['is_active', t('is_active')],
              ] as [keyof VacationTypeFormValues, string][]
            ).map(([field, label]) => (
              <Controller
                key={field}
                name={field}
                control={control}
                render={({ field: { value, onChange } }) => (
                  <div className="flex items-center justify-between">
                    <Label htmlFor={`vt-${field}`} className="cursor-pointer">{label}</Label>
                    <Switch
                      id={`vt-${field}`}
                      checked={!!value}
                      onCheckedChange={onChange}
                    />
                  </div>
                )}
              />
            ))}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
              {tc('cancel')}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? <LoadingSpinner size="sm" /> : (isEdit ? t('submit_update') : t('submit_create'))}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
