'use client';

import { useEffect } from 'react';
import { useForm, Controller, type Resolver } from 'react-hook-form';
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
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { DatePickerField } from '@/components/shared/DatePickerField';
import { DepartmentMultiSelect } from '@/components/shared/DepartmentMultiSelect';
import {
  useCreateHoliday,
  useUpdateHoliday,
} from '@/lib/hooks/dashboard/useHolidays';
import { ApiError } from '@/lib/api/client';
import {
  CreateHolidaySchema,
  UpdateHolidaySchema,
  type CreateHolidayDto,
  type UpdateHolidayDto,
} from '@hrm/dto';
import type { HolidayResource, HolidayType } from '@hrm/types';
import { cn } from '@/lib/utils';

/**
 * Loose translator alias for resolving runtime-derived dotted keys (e.g., the
 * `i18n:<key>` sentinel embedded in Zod refinement messages). next-intl's
 * `useTranslations()` is strongly typed against the message tree at compile
 * time; this alias intentionally widens the signature for one specific use
 * case where the key is only known at runtime.
 */
type TranslateFn = (key: string, values?: Record<string, unknown>) => string;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode. Otherwise edit mode for the given holiday. */
  holiday: HolidayResource | null;
}

const TYPES: HolidayType[] = ['public', 'religious', 'national', 'company'];

const COLOR_PRESETS = [
  '#3B82F6', // blue (default)
  '#22C55E', // green
  '#EF4444', // red
  '#F59E0B', // amber
  '#8B5CF6', // violet
  '#06B6D4', // cyan
  '#EC4899', // pink
  '#64748B', // slate
] as const;

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

type FormValues = {
  name: string;
  date: string;
  end_date: string | null;
  description: string | null;
  type: HolidayType;
  is_recurring: boolean;
  is_paid: boolean;
  departments: string[];
  color: string;
  is_active: boolean;
};

const emptyDefaults: FormValues = {
  name: '',
  date: '',
  end_date: null,
  description: null,
  type: 'public',
  is_recurring: false,
  is_paid: true,
  departments: [],
  color: '#3B82F6',
  is_active: true,
};

export function HolidayForm({ open, onOpenChange, holiday }: Props) {
  const t = useTranslations('holidays.form');
  const tType = useTranslations('holidays.typeOptions');
  // Root-level translator — used to resolve fully-qualified keys carried in
  // Zod refinement messages (`i18n:<full.dotted.key>`). Same pattern as
  // BroadcastForm. The upstream schema sets these keys, so any wording change
  // happens in the translation file, not the form.
  const tRoot = useTranslations() as unknown as TranslateFn;
  const isEdit = holiday !== null;

  const schema = isEdit ? UpdateHolidaySchema : CreateHolidaySchema;

  const {
    register,
    handleSubmit,
    setError,
    watch,
    reset,
    control,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as Resolver<FormValues>,
    mode: 'onBlur',
  });

  const create = useCreateHoliday();
  const update = useUpdateHoliday(holiday?.id ?? '');

  useEffect(() => {
    if (!open) return;
    if (holiday) {
      reset({
        name: holiday.name,
        date: holiday.date,
        end_date: holiday.end_date,
        description: holiday.description,
        type: holiday.type,
        is_recurring: holiday.is_recurring,
        is_paid: holiday.is_paid,
        departments: holiday.departments?.map((d) => d.id) ?? [],
        color: holiday.color,
        is_active: holiday.is_active,
      });
    } else {
      reset({ ...emptyDefaults });
    }
  }, [open, holiday, reset]);

  const isRecurring = watch('is_recurring');
  const endDate = watch('end_date');
  const date = watch('date');
  const colorValue = watch('color') ?? '#3B82F6';

  /**
   * `CreateHolidaySchema` / `UpdateHolidaySchema` emit refinement messages as
   * `i18n:<full.dotted.key>` sentinels (e.g. `i18n:validation.holiday_end_before_start`).
   * Strip the `i18n:` prefix and resolve with the root translator. Anything
   * without the sentinel (legacy literal English message, defensive fallback)
   * is rendered verbatim.
   */
  function translateEndDateError(message: string | undefined): string {
    if (!message) return '';
    if (message.startsWith('i18n:')) return tRoot(message.slice('i18n:'.length));
    return message;
  }

  // The cross-year refinement (R3) and the `end_date >= date` refinement both
  // depend on fields other than `end_date`. RHF only revalidates the field
  // that changed, so toggling `is_recurring` or editing `date` would leave a
  // stale `end_date` error visible (or hide a now-violating one). Trigger a
  // re-run whenever a refinement input changes — but only if the user has
  // actually entered an end_date, to avoid spurious errors on a blank field.
  useEffect(() => {
    if (endDate) trigger('end_date');
  }, [isRecurring, date, endDate, trigger]);

  const onSubmit = async (raw: FormValues) => {
    // Map empties → null per the API DTO contract; empty `departments[]`
    // becomes `null` in the API client (company-wide).
    const cleaned = {
      ...raw,
      end_date: raw.end_date || null,
      description: raw.description || null,
      // Cast through the DTO type — RHF infers FormValues but the wire shape
      // matches CreateHolidayDto / UpdateHolidayDto.
    };

    try {
      if (isEdit && holiday) {
        await update.mutateAsync(cleaned as UpdateHolidayDto);
      } else {
        await create.mutateAsync(cleaned as CreateHolidayDto);
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        for (const [field, msgs] of Object.entries(err.errors)) {
          setError(field as keyof FormValues, {
            type: 'server',
            message: Array.isArray(msgs) ? msgs[0] : String(msgs),
          });
        }
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle>
              {isEdit ? t('editTitle') : t('createTitle')}
            </DialogTitle>
            <DialogDescription>
              {isEdit
                ? t('editDescription', { name: holiday?.name ?? '' })
                : t('createDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Name */}
            <div>
              <Label htmlFor="name">{t('name')}</Label>
              <Input
                id="name"
                maxLength={255}
                {...register('name')}
              />
              {errors.name && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.name.message as string}
                </p>
              )}
            </div>

            {/* Date | End date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="date">
                  {endDate ? t('startDate') : t('date')}
                </Label>
                <Controller
                  name="date"
                  control={control}
                  render={({ field }) => (
                    <DatePickerField
                      value={field.value ?? ''}
                      onChange={(val) => field.onChange(val)}
                      error={!!errors.date}
                      placeholder={t('date')}
                    />
                  )}
                />
                {errors.date && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.date.message as string}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="end_date">{t('endDate')}</Label>
                <Controller
                  name="end_date"
                  control={control}
                  render={({ field }) => (
                    <DatePickerField
                      value={field.value ?? ''}
                      onChange={(val) => field.onChange(val || null)}
                      error={!!errors.end_date}
                      placeholder={t('endDate')}
                    />
                  )}
                />
                <p className="text-muted-foreground mt-1 text-xs">
                  {t('endDateHint')}
                </p>
                {errors.end_date && (
                  <p className="text-destructive mt-1 text-xs">
                    {translateEndDateError(errors.end_date.message)}
                  </p>
                )}
              </div>
            </div>

            {/* Type */}
            <div>
              <Label htmlFor="type">{t('type')}</Label>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(v) => field.onChange(v as HolidayType)}
                  >
                    <SelectTrigger id="type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TYPES.map((tp) => (
                        <SelectItem key={tp} value={tp}>
                          {tType(tp)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.type && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.type.message as string}
                </p>
              )}
            </div>

            {/* Recurring | Paid switches */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Controller
                    name="is_recurring"
                    control={control}
                    render={({ field }) => (
                      <Switch
                        id="is_recurring"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                  <Label htmlFor="is_recurring">{t('isRecurring')}</Label>
                </div>
                {isRecurring && endDate && (
                  <p className="text-muted-foreground text-xs">
                    {t('recurringSameYearHint')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Controller
                  name="is_paid"
                  control={control}
                  render={({ field }) => (
                    <Switch
                      id="is_paid"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <Label htmlFor="is_paid">{t('isPaid')}</Label>
              </div>
            </div>

            {/* Color picker — preset swatches + hex input */}
            <div>
              <Label htmlFor="color">{t('color')}</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Controller
                  name="color"
                  control={control}
                  render={({ field }) => (
                    <>
                      <div className="flex flex-wrap gap-1.5" role="radiogroup">
                        {COLOR_PRESETS.map((preset) => {
                          const selected =
                            field.value?.toUpperCase() === preset.toUpperCase();
                          return (
                            <button
                              type="button"
                              key={preset}
                              role="radio"
                              aria-checked={selected}
                              aria-label={preset}
                              onClick={() => field.onChange(preset)}
                              className={cn(
                                'h-7 w-7 rounded-full border-2 transition-shadow',
                                'bg-[var(--swatch-color)]',
                                selected
                                  ? 'border-foreground shadow-sm'
                                  : 'border-transparent',
                              )}
                              // Dynamic color via CSS var (styling.md).
                              style={{ ['--swatch-color' as string]: preset }}
                            />
                          );
                        })}
                      </div>
                      <Input
                        id="color"
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value)}
                        placeholder="#3B82F6"
                        className="h-9 w-32 font-mono text-xs"
                      />
                      <span
                        className="inline-block h-7 w-7 rounded-md border bg-[var(--preview-color)]"
                        style={{
                          // Dynamic color via CSS var (styling.md). When the
                          // hex input is invalid, transparent shows the bare
                          // border so the user sees their typo isn't accepted.
                          ['--preview-color' as string]: HEX_COLOR_REGEX.test(
                            colorValue,
                          )
                            ? colorValue
                            : 'transparent',
                        }}
                        aria-hidden="true"
                      />
                    </>
                  )}
                />
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                {t('colorHint')}
              </p>
              {errors.color && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.color.message as string}
                </p>
              )}
            </div>

            {/* Departments multi-select */}
            <div>
              <Label htmlFor="departments">{t('departments')}</Label>
              <Controller
                name="departments"
                control={control}
                render={({ field }) => (
                  <DepartmentMultiSelect
                    value={field.value ?? []}
                    onChange={field.onChange}
                    full
                    placeholder={t('departmentsPlaceholder')}
                  />
                )}
              />
              <p className="text-muted-foreground mt-1 text-xs">
                {t('departmentsHint')}
              </p>
              {errors.departments && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.departments.message as string}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <Label htmlFor="description">{t('description')}</Label>
              <Textarea
                id="description"
                placeholder={t('descriptionPlaceholder')}
                maxLength={500}
                rows={2}
                {...register('description')}
              />
              {errors.description && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.description.message as string}
                </p>
              )}
            </div>

            {/* Active toggle */}
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center gap-2">
                <Controller
                  name="is_active"
                  control={control}
                  render={({ field }) => (
                    <Switch
                      id="is_active"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <Label htmlFor="is_active">{t('isActive')}</Label>
              </div>
              {!watch('is_active') && (
                <p className="text-muted-foreground text-xs">
                  {t('isActiveHint')}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="me-2 inline-flex">
                    <LoadingSpinner size="sm" />
                  </span>
                  {t('submitting')}
                </>
              ) : (
                t('submit')
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
