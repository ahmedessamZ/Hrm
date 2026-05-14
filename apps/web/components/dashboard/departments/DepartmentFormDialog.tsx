'use client';

import { useEffect, useMemo } from 'react';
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
import { useCreateDepartment, useUpdateDepartment } from '@/lib/hooks/dashboard/useDepartments';
import { useUIStore } from '@/stores/ui';
import { CreateDepartmentSchema, UpdateDepartmentSchema } from '@hrm/dto';
import type { CreateDepartmentDto, UpdateDepartmentDto } from '@hrm/dto';
import type { DepartmentListItem } from '@hrm/types';
import type { DepartmentRow } from '@/lib/api/dashboard/departments';

interface DepartmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  department?: DepartmentRow;
  allDepartments: DepartmentListItem[];
}

function descendantsOf(currentId: string, all: DepartmentListItem[]): Set<string> {
  const blocked = new Set<string>([currentId]);
  let added = true;
  while (added) {
    added = false;
    for (const dept of all) {
      if (!blocked.has(dept.id) && dept.parent && blocked.has(dept.parent.id)) {
        blocked.add(dept.id);
        added = true;
      }
    }
  }
  return blocked;
}

type FormValues = CreateDepartmentDto;

export function DepartmentFormDialog({
  open,
  onOpenChange,
  mode,
  department,
  allDepartments,
}: DepartmentFormDialogProps) {
  const t = useTranslations('departments');
  const tc = useTranslations('common');

  const createMut = useCreateDepartment();
  const updateMut = useUpdateDepartment(department?.id ?? '');

  const isPending = createMut.isPending || updateMut.isPending;

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    // UpdateDepartmentSchema makes every field `.optional()`, which RHF's
    // Resolver type can't reconcile with the required-field `FormValues =
    // CreateDepartmentDto`. The resolver still validates correctly at runtime
    // — the cast just unblocks the type-checker. Submit-time the values are
    // re-cast to `UpdateDepartmentDto` (line ~120).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(mode === 'edit' ? (UpdateDepartmentSchema as any) : CreateDepartmentSchema),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      description: null,
      parent_id: null,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && department) {
        reset({
          name: department.name,
          description: department.description ?? null,
          parent_id: department.parent?.id ?? null,
          is_active: department.is_active,
        });
      } else {
        reset({ name: '', description: null, parent_id: null, is_active: true });
      }
    }
  }, [open, mode, department, reset]);

  const blocked = useMemo(
    () => (mode === 'edit' && department ? descendantsOf(department.id, allDepartments) : new Set<string>()),
    [mode, department?.id, allDepartments]
  );

  const parentOptions = useMemo(
    () =>
      allDepartments
        .filter((d) => !blocked.has(d.id))
        .map((d) => ({ id: d.id, label: d.name })),
    [allDepartments, blocked]
  );

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (mode === 'create') {
        await createMut.mutateAsync(values);
      } else if (department) {
        await updateMut.mutateAsync(values as UpdateDepartmentDto);
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.errors?.name) {
          setError('name', { message: err.errors.name[0] });
        } else if (err.errors?.parent_id) {
          setError('parent_id', { message: err.errors.parent_id[0] });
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
            <Label htmlFor="dept-name">{t('name')}</Label>
            <Input
              id="dept-name"
              {...register('name')}
              aria-invalid={!!errors.name}
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>{t('parent')}</Label>
            <Controller
              name="parent_id"
              control={control}
              render={({ field }) => (
                <ComboboxField
                  value={field.value ?? null}
                  onChange={(val) => field.onChange(val || null)}
                  items={parentOptions}
                  placeholder={t('no_parent')}
                  searchPlaceholder={tc('search')}
                  noResultsText={tc('no_results')}
                  error={!!errors.parent_id}
                />
              )}
            />
            {errors.parent_id && (
              <p className="text-sm text-destructive">{errors.parent_id.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dept-desc">{t('description')}</Label>
            <Textarea
              id="dept-desc"
              {...register('description')}
              rows={3}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="dept-active">{t('active')}</Label>
            <Controller
              name="is_active"
              control={control}
              render={({ field }) => (
                <Switch
                  id="dept-active"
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
