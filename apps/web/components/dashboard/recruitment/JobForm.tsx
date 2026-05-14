'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { CreateJobOpeningSchema } from '@hrm/dto';
import { z } from 'zod';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { DatePickerField } from '@/components/shared/DatePickerField';
import { ComboboxField } from '@/components/shared/ComboboxField';
import { EnumSelect } from '@/components/shared/EnumSelect';
import { CustomQuestionSelect } from './CustomQuestionSelect';
import { CustomQuestionDialog } from './CustomQuestionDialog';
import { useCreateJob, useUpdateJob, useDepartments, usePositions, useCategories } from '@/lib/hooks/dashboard/useRecruitment';
import { ApiError } from '@/lib/api/client';

// Today in the user's local timezone as YYYY-MM-DD. `new Date('YYYY-MM-DD')`
// parses as UTC midnight, which underflows in any UTC- deployment; comparing
// the form's YYYY-MM-DD strings directly avoids the TZ skew.
function todayLocalYmd(): string {
  return new Date().toLocaleDateString('en-CA');
}

const JobFormSchema = CreateJobOpeningSchema.extend({
  status: z.enum(['draft', 'open']).optional(),
}).superRefine((data, ctx) => {
  const today = todayLocalYmd();

  if (data.start_date && data.start_date < today) {
    ctx.addIssue({ code: 'custom', path: ['start_date'], message: 'start_date_past' });
  }

  if (data.start_date && data.end_date && data.end_date <= data.start_date) {
    ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'end_date_before_start' });
  }
});

type JobFormValues = z.infer<typeof JobFormSchema>;

interface JobFormProps {
  mode: 'create' | 'edit';
  jobId?: string;
  defaultValues?: Partial<JobFormValues>;
}

const CURRENT_YEAR = new Date().getFullYear();

export function JobForm({ mode, jobId, defaultValues }: JobFormProps) {
  const t = useTranslations('recruitment');
  const tc = useTranslations('common');
  const router = useRouter();
  const createJob = useCreateJob();
  const updateJob = useUpdateJob();
  const { data: departments = [] } = useDepartments();
  const { data: categories = [] } = useCategories();

  const [questionDialogOpen, setQuestionDialogOpen] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<JobFormValues>({
    resolver: zodResolver(JobFormSchema),
    mode: 'onBlur',
    defaultValues: {
      title: '',
      department_id: '',
      position_id: '',
      job_category_id: undefined,
      work_type: undefined,
      work_mode: undefined,
      experience_level: undefined,
      short_description: '',
      long_description: '',
      requirements: '',
      benefits: '',
      start_date: '',
      end_date: undefined,
      status: 'draft',
      custom_question_ids: [],
      ...defaultValues,
    },
  });

  const selectedDeptId = watch('department_id');
  const selectedStartDate = watch('start_date');
  const { data: positions = [] } = usePositions(selectedDeptId || undefined);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Parse YYYY-MM-DD as local midnight (not UTC, like new Date(str) would), then +1 day.
  const endDateMin = selectedStartDate
    ? (() => {
        const [y, m, d] = selectedStartDate.split('-').map(Number);
        return new Date(y, m - 1, d + 1);
      })()
    : today;

  const isLoading = createJob.isPending || updateJob.isPending;

  async function onSubmit(data: JobFormValues) {
    try {
      if (mode === 'create') {
        const result = await createJob.mutateAsync(data);
        router.push(`/recruitment/jobs/${result.id}`);
      } else if (jobId) {
        await updateJob.mutateAsync({ id: jobId, payload: data });
        router.push(`/recruitment/jobs/${jobId}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        for (const [field, msgs] of Object.entries(err.errors)) {
          setError(field as keyof JobFormValues, {
            type: 'server',
            message: Array.isArray(msgs) ? msgs[0] : String(msgs),
          });
        }
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          {mode === 'create' ? t('form.create_title') : t('form.edit_title')}
        </h1>
      </div>

      {/* Section 1 — Basic Information */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('form.sections.basic_info')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="title" required>{t('form.fields.title')}</Label>
            <Input
              id="title"
              placeholder={t('form.fields.title_placeholder')}
              {...register('title')}
              aria-invalid={!!errors.title}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <Label>{t('form.fields.category')}</Label>
            <Controller
              name="job_category_id"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                  placeholder={t('form.fields.category_placeholder')}
                  allLabel={t('form.fields.category_placeholder')}
                />
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Department */}
            <div className="space-y-1.5">
              <Label required>{t('form.fields.department')}</Label>
              <Controller
                name="department_id"
                control={control}
                render={({ field }) => (
                  <ComboboxField
                    value={field.value}
                    onChange={field.onChange}
                    items={departments.map((d) => ({ id: d.id, label: d.name }))}
                    placeholder={t('form.fields.department_placeholder')}
                    searchPlaceholder={tc('search')}
                    noResultsText={tc('no_results')}
                    error={!!errors.department_id}
                  />
                )}
              />
              {errors.department_id && (
                <p className="text-xs text-destructive">{errors.department_id.message}</p>
              )}
            </div>

            {/* Position */}
            <div className="space-y-1.5">
              <Label required>{t('form.fields.position')}</Label>
              <Controller
                name="position_id"
                control={control}
                render={({ field }) => (
                  <ComboboxField
                    value={field.value}
                    onChange={field.onChange}
                    items={positions.map((p) => ({ id: p.id, label: p.name }))}
                    placeholder={t('form.fields.position_placeholder')}
                    searchPlaceholder={tc('search')}
                    noResultsText={tc('no_results')}
                    error={!!errors.position_id}
                    disabled={!selectedDeptId}
                  />
                )}
              />
              {errors.position_id && (
                <p className="text-xs text-destructive">{errors.position_id.message}</p>
              )}
            </div>

            {/* Work Type */}
            <div className="space-y-1.5">
              <Label required>{t('form.fields.work_type')}</Label>
              <Controller
                name="work_type"
                control={control}
                render={({ field }) => (
                  <EnumSelect
                    value={field.value}
                    onChange={field.onChange}
                    options={(['full_time', 'part_time', 'contract', 'internship'] as const).map((v) => ({ value: v, label: t(`work_type.${v}`) }))}
                    placeholder={t('form.fields.work_type_placeholder')}
                    error={!!errors.work_type}
                  />
                )}
              />
              {errors.work_type && (
                <p className="text-xs text-destructive">{errors.work_type.message}</p>
              )}
            </div>

            {/* Work Mode */}
            <div className="space-y-1.5">
              <Label>{t('form.fields.work_mode')}</Label>
              <Controller
                name="work_mode"
                control={control}
                render={({ field }) => (
                  <EnumSelect
                    value={field.value}
                    onChange={field.onChange}
                    options={(['remote', 'onsite', 'hybrid'] as const).map((v) => ({ value: v, label: t(`work_mode.${v}`) }))}
                    placeholder={t('form.fields.work_mode_placeholder')}
                    allLabel={t('form.fields.work_mode_placeholder')}
                  />
                )}
              />
            </div>

            {/* Experience Level */}
            <div className="space-y-1.5">
              <Label required>{t('form.fields.experience_level')}</Label>
              <Controller
                name="experience_level"
                control={control}
                render={({ field }) => (
                  <EnumSelect
                    value={field.value}
                    onChange={field.onChange}
                    options={(['entry', 'junior', 'mid', 'senior', 'lead'] as const).map((v) => ({ value: v, label: t(`experience.${v}`) }))}
                    placeholder={t('form.fields.experience_level_placeholder')}
                    error={!!errors.experience_level}
                  />
                )}
              />
              {errors.experience_level && (
                <p className="text-xs text-destructive">{errors.experience_level.message}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 2 — Description */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('form.sections.description')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="short_description" required>{t('form.fields.short_description')}</Label>
            <Textarea
              id="short_description"
              rows={3}
              maxLength={500}
              placeholder={t('form.fields.short_description_placeholder')}
              {...register('short_description')}
              aria-invalid={!!errors.short_description}
            />
            {errors.short_description && (
              <p className="text-xs text-destructive">{errors.short_description.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="long_description">{t('form.fields.long_description')}</Label>
            <Textarea
              id="long_description"
              rows={6}
              placeholder={t('form.fields.long_description_placeholder')}
              {...register('long_description')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="requirements">{t('form.fields.requirements')}</Label>
            <Textarea
              id="requirements"
              rows={4}
              placeholder={t('form.fields.requirements_placeholder')}
              {...register('requirements')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="benefits">{t('form.fields.benefits')}</Label>
            <Textarea
              id="benefits"
              rows={4}
              placeholder={t('form.fields.benefits_placeholder')}
              {...register('benefits')}
            />
          </div>
        </CardContent>
      </Card>

      {/* Section 3 — Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('form.sections.settings')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Start Date */}
            <div className="space-y-1.5">
              <Label required>{t('form.fields.start_date')}</Label>
              <Controller
                name="start_date"
                control={control}
                render={({ field }) => (
                  <DatePickerField
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t('form.fields.start_date')}
                    fromYear={CURRENT_YEAR}
                    toYear={CURRENT_YEAR + 5}
                    fromDate={today}
                    error={!!errors.start_date}
                  />
                )}
              />
              {errors.start_date && (
                <p className="text-xs text-destructive">
                  {errors.start_date.type === 'custom'
                    ? t('form.validation.start_date_past')
                    : errors.start_date.message}
                </p>
              )}
            </div>

            {/* End Date */}
            <div className="space-y-1.5">
              <Label>{t('form.fields.end_date')}</Label>
              <Controller
                name="end_date"
                control={control}
                render={({ field }) => (
                  <DatePickerField
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t('form.fields.end_date_placeholder')}
                    fromYear={CURRENT_YEAR}
                    toYear={CURRENT_YEAR + 5}
                    fromDate={endDateMin}
                    error={!!errors.end_date}
                  />
                )}
              />
              {errors.end_date && (
                <p className="text-xs text-destructive">
                  {errors.end_date.type === 'custom'
                    ? t('form.validation.end_date_before_start')
                    : errors.end_date.message}
                </p>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <Label>{t('form.fields.status')}</Label>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <EnumSelect
                    value={field.value ?? 'draft'}
                    onChange={(v) => field.onChange(v ?? 'draft')}
                    options={[
                      { value: 'draft', label: t('status.draft') },
                      { value: 'open', label: t('status.open') },
                    ]}
                    placeholder={t('form.fields.status_placeholder')}
                  />
                )}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 4 — Custom Questions */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{t('form.sections.custom_questions')}</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuestionDialogOpen(true)}
            >
              {t('manage_questions')}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Controller
            name="custom_question_ids"
            control={control}
            render={({ field }) => (
              <CustomQuestionSelect
                value={field.value ?? []}
                onChange={field.onChange}
              />
            )}
          />
        </CardContent>
      </Card>

      {/* Submit */}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isLoading}>
          {isLoading
            ? t('form.submitting')
            : mode === 'create'
            ? t('form.submit_create')
            : t('form.submit_update')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={isLoading}
        >
          {tc('cancel')}
        </Button>
      </div>

      <CustomQuestionDialog open={questionDialogOpen} onOpenChange={setQuestionDialogOpen} />
    </form>
  );
}
