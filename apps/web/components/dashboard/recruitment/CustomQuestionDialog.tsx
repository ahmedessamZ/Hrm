'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Pencil, Trash2, Plus, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  useCustomQuestions,
  useCreateCustomQuestion,
  useUpdateCustomQuestion,
  useDeleteCustomQuestion,
} from '@/lib/hooks/dashboard/useRecruitment';
import { CreateCustomQuestionSchema } from '@hrm/dto';
import type { CustomQuestionResource, QuestionType } from '@hrm/types';
import type { z } from 'zod';

type QuestionFormValues = z.infer<typeof CreateCustomQuestionSchema>;

interface CustomQuestionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const QUESTION_TYPES: QuestionType[] = [
  'text', 'textarea', 'select', 'checkbox', 'date', 'file_upload', 'toggle',
];

const NEEDS_OPTIONS: QuestionType[] = ['select', 'checkbox'];

const DEFAULT_FORM_VALUES: Partial<QuestionFormValues> = {
  question_text: '',
  is_required: false,
  options: [],
};

function QuestionForm({
  initial,
  onSave,
  onCancel,
  isSaving,
}: {
  initial: Partial<QuestionFormValues>;
  onSave: (v: QuestionFormValues) => void;
  onCancel: () => void;
  isSaving: boolean;
}) {
  const t = useTranslations('recruitment');

  const form = useForm<QuestionFormValues>({
    resolver: zodResolver(CreateCustomQuestionSchema),
    mode: 'onBlur',
    defaultValues: initial,
  });

  const { formState: { errors } } = form;
  const questionType = form.watch('question_type');
  const options = form.watch('options') ?? [];
  const needsOptions = NEEDS_OPTIONS.includes(questionType as QuestionType);

  function addOption() {
    form.setValue('options', [...options, ''], { shouldValidate: true });
  }

  function setOption(i: number, val: string) {
    const opts = [...options];
    opts[i] = val;
    form.setValue('options', opts, { shouldValidate: true });
  }

  function removeOption(i: number) {
    form.setValue('options', options.filter((_, idx) => idx !== i), { shouldValidate: true });
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="space-y-1.5">
        <Label>{t('questions.form.question_text')}</Label>
        <Input
          {...form.register('question_text')}
          placeholder={t('questions.form.question_text_placeholder')}
          autoFocus
          aria-invalid={!!errors.question_text}
        />
        {errors.question_text && (
          <p className="text-xs text-destructive">{errors.question_text.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>{t('questions.form.question_type')}</Label>
        <Controller
          name="question_type"
          control={form.control}
          render={({ field }) => (
            <Select
              value={field.value ?? ''}
              onValueChange={(v) => {
                field.onChange(v as QuestionType);
                form.setValue('options', []);
              }}
            >
              <SelectTrigger className="w-full" aria-invalid={!!errors.question_type}>
                <SelectValue placeholder={t('questions.form.question_type_placeholder')} />
              </SelectTrigger>
              <SelectContent>
                {QUESTION_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`questions.types.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {errors.question_type && (
          <p className="text-xs text-destructive">{errors.question_type.message}</p>
        )}
      </div>

      {needsOptions && (
        <div className="space-y-2">
          <Label>{t('questions.form.options_label')}</Label>
          {options.map((opt, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={opt}
                onChange={(e) => setOption(i, e.target.value)}
                onBlur={() => form.trigger('options')}
                placeholder={t('questions.form.option_placeholder', { n: i + 1 })}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-10 w-10 shrink-0"
                onClick={() => removeOption(i)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {errors.options && (
            <p className="text-xs text-destructive">
              {typeof errors.options.message === 'string' ? errors.options.message : null}
            </p>
          )}
          <Button type="button" variant="outline" size="sm" onClick={addOption}>
            <Plus className="me-1.5 h-4 w-4" aria-hidden="true" />
            {t('questions.form.add_option')}
          </Button>
        </div>
      )}

      <Controller
        name="is_required"
        control={form.control}
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={field.value ?? false}
              onChange={field.onChange}
              className="rounded"
            />
            {t('questions.form.is_required')}
          </label>
        )}
      />

      <div className="flex gap-2">
        <Button size="sm" onClick={form.handleSubmit(onSave)} disabled={isSaving}>
          {t('questions.form.submit')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={isSaving}>
          {t('questions.form.cancel')}
        </Button>
      </div>
    </div>
  );
}

export function CustomQuestionDialog({ open, onOpenChange }: CustomQuestionDialogProps) {
  const t = useTranslations('recruitment');
  const { data: questions = [] } = useCustomQuestions();
  const createQuestion = useCreateCustomQuestion();
  const updateQuestion = useUpdateCustomQuestion();
  const deleteQuestion = useDeleteCustomQuestion();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomQuestionResource | null>(null);

  function handleSave(values: QuestionFormValues) {
    const payload = {
      question_text: values.question_text,
      question_type: values.question_type,
      is_required: values.is_required,
      options: NEEDS_OPTIONS.includes(values.question_type)
        ? (values.options ?? []).filter(Boolean)
        : undefined,
    };

    if (editingId) {
      updateQuestion.mutate(
        { id: editingId, payload },
        { onSuccess: () => setEditingId(null) }
      );
    } else {
      createQuestion.mutate(payload, {
        onSuccess: () => setShowAddForm(false),
      });
    }
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteQuestion.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  }

  function getInitialForEdit(q: CustomQuestionResource): Partial<QuestionFormValues> {
    return {
      question_text: q.question_text,
      question_type: q.question_type,
      is_required: q.is_required,
      options: q.options ?? [],
    };
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('questions.title')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('questions.description')}</p>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {questions.length === 0 && !showAddForm ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {t('questions.no_questions')}
              </p>
            ) : (
              questions.map((q) =>
                editingId === q.id ? (
                  <QuestionForm
                    key={q.id}
                    initial={getInitialForEdit(q)}
                    onSave={handleSave}
                    onCancel={() => setEditingId(null)}
                    isSaving={updateQuestion.isPending}
                  />
                ) : (
                  <div
                    key={q.id}
                    className="flex items-start gap-2 rounded-md px-2 py-2 hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm">{q.question_text}</p>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="outline" className="text-xs">
                          {t(`questions.types.${q.question_type}`)}
                        </Badge>
                        {q.is_required && (
                          <Badge variant="secondary" className="text-xs">
                            {t('questions.required_badge')}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => { setShowAddForm(false); setEditingId(q.id); }}
                        aria-label={t('questions.edit')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(q)}
                        aria-label={t('questions.delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              )
            )}

            {showAddForm && (
              <QuestionForm
                initial={DEFAULT_FORM_VALUES}
                onSave={handleSave}
                onCancel={() => setShowAddForm(false)}
                isSaving={createQuestion.isPending}
              />
            )}
          </div>

          {!showAddForm && !editingId && (
            <>
              <Separator />
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddForm(true)}
              >
                <Plus className="me-1.5 h-4 w-4" aria-hidden="true" />
                {t('questions.add')}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
          title={t('questions.delete_title')}
          description={t('questions.delete_description')}
          variant="destructive"
          onConfirm={handleDelete}
          isLoading={deleteQuestion.isPending}
        />
      )}
    </>
  );
}
