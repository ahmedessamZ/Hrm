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
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ComboboxField } from '@/components/shared/ComboboxField';
import { ApiError } from '@/lib/api/client';
import { useCreatePosition, useUpdatePosition } from '@/lib/hooks/dashboard/usePositions';
import { useUIStore } from '@/stores/ui';
import { CreatePositionSchema, UpdatePositionSchema } from '@hrm/dto';
import type { CreatePositionDto, UpdatePositionDto } from '@hrm/dto';
import type { DepartmentListItem, PositionResource } from '@hrm/types';

interface PositionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  position?: PositionResource;
  allDepartments: DepartmentListItem[];
}

type FormValues = CreatePositionDto;

export function PositionFormDialog({
  open,
  onOpenChange,
  mode,
  position,
  allDepartments,
}: PositionFormDialogProps) {
  const t = useTranslations('positions');
  const tc = useTranslations('common');

  const createMut = useCreatePosition();
  const updateMut = useUpdatePosition(position?.id ?? '');

  const isPending = createMut.isPending || updateMut.isPending;

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    // UpdatePositionSchema makes every field `.optional()`, which RHF's
    // Resolver type can't reconcile with the required-field `FormValues =
    // CreatePositionDto`. The resolver still validates correctly at runtime
    // — the cast just unblocks the type-checker. Submit-time the values are
    // re-cast to `UpdatePositionDto`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(mode === 'edit' ? (UpdatePositionSchema as any) : CreatePositionSchema),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      department_id: '',
      description: null,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && position) {
        reset({
          name: position.name,
          department_id: position.department.id,
          description: position.description ?? null,
          is_active: position.is_active,
        });
      } else {
        reset({ name: '', department_id: '', description: null, is_active: true });
      }
    }
  }, [open, mode, position, reset]);

  const departmentOptions = allDepartments.map((d) => ({ id: d.id, label: d.name }));

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (mode === 'create') {
        await createMut.mutateAsync(values);
      } else if (position) {
        await updateMut.mutateAsync(values as UpdatePositionDto);
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.errors?.name) {
          setError('name', { message: err.errors.name[0] });
        } else if (err.errors?.department_id) {
          setError('department_id', { message: err.errors.department_id[0] });
        } else {
          useUIStore.getState().pushToast({ variant: 'error', title: err.message });
        }
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={isPending ? undefined : onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? t('add') : t('edit')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pos-name">{t('name')}</Label>
            <Input
              id="pos-name"
              {...register('name')}
              aria-invalid={!!errors.name}
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>{t('department')}</Label>
            <Controller
              name="department_id"
              control={control}
              render={({ field }) => (
                <ComboboxField
                  value={field.value || null}
                  onChange={(val) => field.onChange(val)}
                  items={departmentOptions}
                  placeholder={t('department')}
                  searchPlaceholder={tc('search')}
                  noResultsText={tc('no_results')}
                  error={!!errors.department_id}
                />
              )}
            />
            {errors.department_id && (
              <p className="text-sm text-destructive">
                {errors.department_id.message ?? t('department_required')}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pos-desc">{t('description')}</Label>
            <Textarea
              id="pos-desc"
              {...register('description')}
              rows={3}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="pos-active">{t('active')}</Label>
            <Controller
              name="is_active"
              control={control}
              render={({ field }) => (
                <Switch
                  id="pos-active"
                  checked={field.value ?? true}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              {tc('cancel')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <LoadingSpinner size="sm" /> : tc('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
