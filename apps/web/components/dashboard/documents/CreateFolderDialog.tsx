'use client';

import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { CreateFolderSchema, type CreateFolderDto } from '@hrm/dto';
import {
  useCreateFolder,
  useFolders,
} from '@/lib/hooks/dashboard/useDocuments';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultParentId?: string | null;
}

const ROOT = '__root__';

export function CreateFolderDialog({
  open,
  onOpenChange,
  defaultParentId = null,
}: Props) {
  const t = useTranslations('documents.folder');
  const tCommon = useTranslations('common');
  const mutation = useCreateFolder();
  const { data: folders } = useFolders();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateFolderDto>({
    // The schema's `.default()` calls produce mismatched input/output types
    // (color/is_private are required on output but optional on input);
    // cast to keep the resolver compatible with our explicit DTO type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(CreateFolderSchema as any) as Resolver<CreateFolderDto>,
    defaultValues: { name: '', parent_id: defaultParentId, color: '#1976D2', is_private: false },
  });

  const parentId = watch('parent_id');

  useEffect(() => {
    if (open) {
      reset({
        name: '',
        parent_id: defaultParentId,
        color: '#1976D2',
        is_private: false,
      });
    }
  }, [open, defaultParentId, reset]);

  const onSubmit = (data: CreateFolderDto) => {
    mutation.mutate(data, {
      onSuccess: () => {
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="folder-name">{t('name')}</Label>
              <Input
                id="folder-name"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              {errors.name && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.name.message as string}
                </p>
              )}
            </div>
            <div>
              <Label>{t('parent')}</Label>
              <Select
                value={parentId ?? ROOT}
                onValueChange={(v) =>
                  setValue('parent_id', v === ROOT ? null : v, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ROOT}>{t('root')}</SelectItem>
                  {(folders ?? []).map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <LoadingSpinner size="sm" /> : tCommon('confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
