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
import { Textarea } from '@/components/ui/textarea';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { CreateAttendanceTypeSchema, type CreateAttendanceTypeDto } from '@hrm/dto';
import type { AttendanceTypeResource } from '@hrm/types';

type AttendanceTypeFormValues = CreateAttendanceTypeDto;

interface AttendanceTypeFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultValues?: Partial<AttendanceTypeResource>;
  onSubmit: (data: AttendanceTypeFormValues) => void;
  isLoading?: boolean;
}

export function AttendanceTypeForm({
  open,
  onOpenChange,
  defaultValues,
  onSubmit,
  isLoading = false,
}: AttendanceTypeFormProps) {
  const t = useTranslations('requests.attendanceType.form');
  const tc = useTranslations('common');
  const isEdit = !!defaultValues?.id;

  const { register, handleSubmit, control, watch, reset, formState: { errors } } = useForm<AttendanceTypeFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(CreateAttendanceTypeSchema as any),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      description: '',
      has_limit: false,
      max_hours_per_month: undefined,
      max_requests_per_month: undefined,
      max_hours_per_request: undefined,
      requires_approval: false,
      is_active: true,
    },
  });

  const hasLimit = watch('has_limit');

  useEffect(() => {
    if (open) {
      reset({
        name: defaultValues?.name ?? '',
        description: defaultValues?.description ?? '',
        has_limit: defaultValues?.has_limit ?? false,
        max_hours_per_month: defaultValues?.max_hours_per_month ?? undefined,
        max_requests_per_month: defaultValues?.max_requests_per_month ?? undefined,
        max_hours_per_request: defaultValues?.max_hours_per_request ?? undefined,
        requires_approval: defaultValues?.requires_approval ?? false,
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
            <Label htmlFor="at-name">{t('name')}</Label>
            <Input id="at-name" {...register('name')} placeholder={t('name_placeholder')} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="at-description">
              {t('description')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
            </Label>
            <Textarea
              id="at-description"
              {...register('description')}
              placeholder={t('description_placeholder')}
              rows={2}
            />
          </div>

          <div className="space-y-3 rounded-md border border-border p-3">
            <Controller
              name="has_limit"
              control={control}
              render={({ field: { value, onChange } }) => (
                <div className="flex items-center justify-between">
                  <Label htmlFor="at-has-limit" className="cursor-pointer">{t('has_limit')}</Label>
                  <Switch id="at-has-limit" checked={!!value} onCheckedChange={onChange} />
                </div>
              )}
            />

            {hasLimit && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="at-max-hours-month">
                    {t('max_hours_per_month')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
                  </Label>
                  <Input
                    id="at-max-hours-month"
                    type="number"
                    min={1}
                    {...register('max_hours_per_month', { setValueAs: (v) => v === '' ? null : Number(v) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="at-max-req-month">
                    {t('max_requests_per_month')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
                  </Label>
                  <Input
                    id="at-max-req-month"
                    type="number"
                    min={1}
                    {...register('max_requests_per_month', { setValueAs: (v) => v === '' ? null : Number(v) })}
                  />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label htmlFor="at-max-hours-req">
                    {t('max_hours_per_request')} <span className="text-muted-foreground text-xs">({t('optional')})</span>
                  </Label>
                  <Input
                    id="at-max-hours-req"
                    type="number"
                    min={0.5}
                    step={0.5}
                    {...register('max_hours_per_request', { setValueAs: (v) => v === '' ? null : Number(v) })}
                  />
                </div>
              </div>
            )}

            <Controller
              name="requires_approval"
              control={control}
              render={({ field: { value, onChange } }) => (
                <div className="flex items-center justify-between">
                  <Label htmlFor="at-req-approval" className="cursor-pointer">{t('requires_approval')}</Label>
                  <Switch id="at-req-approval" checked={!!value} onCheckedChange={onChange} />
                </div>
              )}
            />

            <Controller
              name="is_active"
              control={control}
              render={({ field: { value, onChange } }) => (
                <div className="flex items-center justify-between">
                  <Label htmlFor="at-is-active" className="cursor-pointer">{t('is_active')}</Label>
                  <Switch id="at-is-active" checked={!!value} onCheckedChange={onChange} />
                </div>
              )}
            />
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
