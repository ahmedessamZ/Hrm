'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslations } from 'next-intl';
import { Pencil, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  useCategories,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from '@/lib/hooks/dashboard/useRecruitment';
import { CreateJobCategorySchema } from '@hrm/dto';
import type { JobCategoryResource } from '@hrm/types';

const CategoryFormSchema = CreateJobCategorySchema.omit({ is_active: true });
type CategoryFormValues = z.infer<typeof CategoryFormSchema>;

interface JobCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function JobCategoryDialog({ open, onOpenChange }: JobCategoryDialogProps) {
  const t = useTranslations('recruitment');
  const { data: categories = [] } = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobCategoryResource | null>(null);

  const addForm = useForm<CategoryFormValues>({
    resolver: zodResolver(CategoryFormSchema),
    mode: 'onBlur',
    defaultValues: { name: '', description: '' },
  });

  const editForm = useForm<CategoryFormValues>({
    resolver: zodResolver(CategoryFormSchema),
    mode: 'onBlur',
  });

  function startEdit(cat: JobCategoryResource) {
    setEditingId(cat.id);
    editForm.reset({ name: cat.name, description: cat.description ?? '' });
  }

  function handleUpdate(values: CategoryFormValues) {
    if (!editingId) return;
    updateCategory.mutate(
      { id: editingId, payload: { name: values.name, description: values.description || undefined } },
      { onSuccess: () => { setEditingId(null); editForm.reset(); } }
    );
  }

  function handleAdd(values: CategoryFormValues) {
    createCategory.mutate(
      { name: values.name, description: values.description || undefined },
      { onSuccess: () => addForm.reset({ name: '', description: '' }) }
    );
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteCategory.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('categories.title')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('categories.description')}</p>

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {t('categories.no_categories')}
              </p>
            ) : (
              categories.map((cat) => (
                <div key={cat.id}>
                  {editingId === cat.id ? (
                    <div className="space-y-2 rounded-md border p-3">
                      <div>
                        <Input
                          {...editForm.register('name')}
                          placeholder={t('categories.form.name_placeholder')}
                          autoFocus
                          aria-invalid={!!editForm.formState.errors.name}
                        />
                        {editForm.formState.errors.name && (
                          <p className="text-xs text-destructive mt-1">
                            {editForm.formState.errors.name.message}
                          </p>
                        )}
                      </div>
                      <Input
                        {...editForm.register('description')}
                        placeholder={t('categories.form.description_placeholder')}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={editForm.handleSubmit(handleUpdate)}
                          disabled={updateCategory.isPending}
                        >
                          {t('categories.form.submit')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => { setEditingId(null); editForm.reset(); }}
                          disabled={updateCategory.isPending}
                        >
                          {t('categories.form.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{cat.name}</p>
                        {cat.description && (
                          <p className="text-xs text-muted-foreground truncate">{cat.description}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {t('categories.jobs_count', { count: cat.jobs_count })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => startEdit(cat)}
                          aria-label={t('categories.edit')}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(cat)}
                          aria-label={t('categories.delete')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <Separator />

          <div className="space-y-2">
            <Label>{t('categories.add')}</Label>
            <div>
              <Input
                {...addForm.register('name')}
                placeholder={t('categories.form.name_placeholder')}
                aria-invalid={!!addForm.formState.errors.name}
              />
              {addForm.formState.errors.name && (
                <p className="text-xs text-destructive mt-1">
                  {addForm.formState.errors.name.message}
                </p>
              )}
            </div>
            <Input
              {...addForm.register('description')}
              placeholder={t('categories.form.description_placeholder')}
            />
            <Button
              size="sm"
              onClick={addForm.handleSubmit(handleAdd)}
              disabled={createCategory.isPending}
            >
              {t('categories.form.submit')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
          title={t('categories.delete_title')}
          description={t('categories.delete_description', { name: deleteTarget.name })}
          variant="destructive"
          onConfirm={handleDelete}
          isLoading={deleteCategory.isPending}
        />
      )}
    </>
  );
}
