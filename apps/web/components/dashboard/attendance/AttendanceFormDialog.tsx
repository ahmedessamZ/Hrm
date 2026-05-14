'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Calendar as CalendarIcon, Check, ChevronsUpDown } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { z } from 'zod';
import {
  CreateAttendanceSchema,
  UpdateAttendanceSchema,
  type CreateAttendanceDto,
} from '@hrm/dto';
import { ApiError } from '@/lib/api/client';
import {
  getAttendanceByEmployeeAndDate,
} from '@/lib/api/dashboard/attendance';
import {
  useCreateAttendance,
  useUpdateAttendance,
} from '@/lib/hooks/dashboard/useAttendance';
import { useEmployeesSelect } from '@/lib/hooks/dashboard/useEmployees';
import { Button, buttonVariants } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, toYmd } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { AttendanceResource } from '@hrm/types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided, dialog opens in edit mode prefilled with the record. */
  defaultValues: AttendanceResource | null;
}

type Mode = 'create' | 'edit';

/**
 * Form schema = canonical `CreateAttendanceSchema` from `@hrm/dto`, relaxed in two
 * narrow places where the form needs different runtime ergonomics than the wire DTO:
 *
 *   1. `employee_id` / `date` — made optional at the FORM level because edit mode
 *      pre-populates them from `defaultValues` and the inputs are disabled. The
 *      submit handler enforces presence per-mode via `setError(...)` before the
 *      canonical-schema parse runs at the wire boundary.
 *   2. `check_out_time` / `notes` — a controlled `<input>` returns `''` for empty,
 *      not `null`. The submit handler converts `''` to `null` before the canonical
 *      `CreateAttendanceSchema.parse(...)` (which expects HH:mm or null/omitted).
 *
 * Validation rules (regex, lengths, late_minutes int range) come straight from
 * `CreateAttendanceSchema` — no rule is redefined here.
 */
const FormSchema = CreateAttendanceSchema.partial({
  employee_id: true,
  date: true,
}).extend({
  check_out_time: CreateAttendanceSchema.shape.check_out_time.or(z.literal('')),
  notes: CreateAttendanceSchema.shape.notes.or(z.literal('')),
}).refine(
  (v) =>
    !v.check_out_time ||
    v.check_out_time === '' ||
    !v.check_in_time ||
    v.check_out_time > v.check_in_time,
  { message: 'check_out_after_in', path: ['check_out_time'] },
);

type FormValues = z.input<typeof FormSchema>;

function timeFromIso(iso: string | null): string {
  if (!iso) return '';
  if (iso.length <= 8) return iso.slice(0, 5);
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function AttendanceFormDialog({ open, onOpenChange, defaultValues }: Props) {
  const t = useTranslations('attendance');
  const tDialog = useTranslations('attendance.dialog');
  const tValidation = useTranslations('attendance.validation');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const initialMode: Mode = defaultValues ? 'edit' : 'create';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [editId, setEditId] = useState<string | null>(defaultValues?.id ?? null);
  const [duplicateRecord, setDuplicateRecord] = useState<AttendanceResource | null>(null);

  const { data: employees } = useEmployeesSelect();

  const today = toYmd(new Date());

  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    mode: 'onBlur',
    defaultValues: {
      employee_id: defaultValues?.employee.id ?? undefined,
      date: defaultValues?.date ?? today,
      check_in_time: timeFromIso(defaultValues?.check_in_time ?? null),
      check_out_time: timeFromIso(defaultValues?.check_out_time ?? null),
      late_minutes: defaultValues?.late_minutes ?? undefined,
      notes: defaultValues?.notes ?? '',
    },
  });

  // Sync form to props.defaultValues whenever it (or open) changes.
  useEffect(() => {
    if (!open) return;
    setMode(defaultValues ? 'edit' : 'create');
    setEditId(defaultValues?.id ?? null);
    setDuplicateRecord(null);
    form.reset({
      employee_id: defaultValues?.employee.id ?? undefined,
      date: defaultValues?.date ?? today,
      check_in_time: timeFromIso(defaultValues?.check_in_time ?? null),
      check_out_time: timeFromIso(defaultValues?.check_out_time ?? null),
      late_minutes: defaultValues?.late_minutes ?? undefined,
      notes: defaultValues?.notes ?? '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultValues]);

  const createMut = useCreateAttendance();
  const updateMut = useUpdateAttendance();

  const onSubmit = form.handleSubmit(async (values) => {
    if (mode === 'create') {
      // Mode-specific required fields.
      if (!values.employee_id) {
        form.setError('employee_id', { message: tValidation('employee_required') });
        return;
      }
      if (!values.date) {
        form.setError('date', { message: tValidation('date_required') });
        return;
      }
      const payload: CreateAttendanceDto = CreateAttendanceSchema.parse({
        employee_id: values.employee_id,
        date: values.date,
        check_in_time: values.check_in_time,
        check_out_time: values.check_out_time || null,
        late_minutes: values.late_minutes ?? 0,
        notes: values.notes || null,
      });

      try {
        await createMut.mutateAsync(payload);
        onOpenChange(false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          // 409 → fetch the conflicting record so we can pivot.
          try {
            const existing = await getAttendanceByEmployeeAndDate(
              payload.employee_id,
              payload.date,
            );
            if (existing) setDuplicateRecord(existing);
          } catch {
            // Swallow — keep showing the duplicate alert without a pivot target.
          }
        }
      }
      return;
    }

    // Edit mode — Employee + Date are read-only; only the rest is updated.
    if (!editId) return;
    const updatePayload = UpdateAttendanceSchema.parse({
      check_in_time: values.check_in_time || undefined,
      check_out_time: values.check_out_time === '' ? null : values.check_out_time,
      late_minutes: values.late_minutes,
      notes: values.notes === '' ? null : values.notes,
    });
    // Hook's onError already toasts. Swallow here so the dialog unfreezes —
    // RHF re-enables the submit button and the user can fix and retry.
    try {
      await updateMut.mutateAsync({ id: editId, payload: updatePayload });
      onOpenChange(false);
    } catch {
      // Toast handled by the hook's onError.
    }
  });

  const pivotToEdit = () => {
    if (!duplicateRecord) return;
    // Preserve typed-but-unsubmitted check_in_time / check_out_time / notes by merging
    // them on top of the fetched record.
    const typed = form.getValues();
    setMode('edit');
    setEditId(duplicateRecord.id);
    setDuplicateRecord(null);
    form.reset({
      employee_id: duplicateRecord.employee.id,
      date: duplicateRecord.date,
      check_in_time:
        typed.check_in_time || timeFromIso(duplicateRecord.check_in_time),
      check_out_time:
        typed.check_out_time || timeFromIso(duplicateRecord.check_out_time),
      late_minutes: typed.late_minutes ?? duplicateRecord.late_minutes,
      notes: typed.notes || duplicateRecord.notes || '',
    });
  };

  const isSubmitting = createMut.isPending || updateMut.isPending;
  const isEditMode = mode === 'edit';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditMode ? tDialog('title_edit') : tDialog('title_create')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          {/* Employee */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="att-employee">{tDialog('field_employee')}</Label>
            <Controller
              control={form.control}
              name="employee_id"
              render={({ field }) => {
                const selected = employees?.find((e) => e.id === field.value);
                return (
                  <EmployeeSelect
                    value={field.value ?? null}
                    onChange={field.onChange}
                    disabled={isEditMode}
                    placeholder={tDialog('field_employee_placeholder')}
                    selectedLabel={
                      selected
                        ? `${selected.name} · ${selected.employee_id}`
                        : null
                    }
                  />
                );
              }}
            />
            {form.formState.errors.employee_id && (
              <span className="text-status-error-fg text-xs">
                {tValidation('employee_required')}
              </span>
            )}
          </div>

          {/* Date */}
          <div className="flex flex-col gap-1.5">
            <Label>{tDialog('field_date')}</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field }) => (
                <Popover>
                  <PopoverTrigger
                    type="button"
                    disabled={isEditMode}
                    className={cn(
                      buttonVariants({ variant: 'outline' }),
                      'justify-start font-normal',
                      !field.value && 'text-muted-foreground',
                    )}
                  >
                    <CalendarIcon className="me-2 h-4 w-4" aria-hidden="true" />
                    {field.value
                      ? formatDate(field.value, locale)
                      : tDialog('field_date_placeholder')}
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value ? new Date(field.value) : undefined}
                      onSelect={(d) => {
                        if (!d) return;
                        const y = d.getFullYear();
                        const m = String(d.getMonth() + 1).padStart(2, '0');
                        const day = String(d.getDate()).padStart(2, '0');
                        field.onChange(`${y}-${m}-${day}`);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="att-check-in">{tDialog('field_check_in')}</Label>
              <Input
                id="att-check-in"
                type="time"
                {...form.register('check_in_time')}
              />
              {form.formState.errors.check_in_time && (
                <span className="text-status-error-fg text-xs">
                  {tValidation('time_format')}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="att-check-out">{tDialog('field_check_out_optional')}</Label>
              <Input
                id="att-check-out"
                type="time"
                {...form.register('check_out_time')}
              />
              {form.formState.errors.check_out_time && (
                <span className="text-status-error-fg text-xs">
                  {/* Honor whatever message the schema attached. The current
                      schema only emits 'check_out_after_in' for this field, but
                      this form is forward-compatible if a future rule adds
                      e.g. 'time_format' to check_out_time. */}
                  {tValidation(
                    (form.formState.errors.check_out_time.message as
                      | 'check_out_after_in'
                      | 'time_format'
                      | undefined) ?? 'check_out_after_in',
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="att-late">{tDialog('field_late_minutes')}</Label>
            <Input
              id="att-late"
              type="number"
              min={0}
              {...form.register('late_minutes')}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="att-notes">{tDialog('field_notes_optional')}</Label>
            <Textarea id="att-notes" rows={2} {...form.register('notes')} />
          </div>

          {/* Inline 409 alert (create-mode only) */}
          {duplicateRecord && (
            <div className="bg-status-error/10 text-status-error-fg flex items-start gap-2 rounded-md border border-status-error/30 p-3 text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="flex flex-1 flex-col gap-2">
                <p>{t('duplicate_record')}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={pivotToEdit}
                  className="self-start"
                >
                  {t('edit_existing_button')}
                </Button>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {tDialog('cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? tCommon('loading')
                : isEditMode
                  ? tDialog('submit_edit')
                  : tDialog('submit_create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Inline employee picker (single-select) ───────────────────────────────

function EmployeeSelect({
  value,
  onChange,
  disabled,
  placeholder,
  selectedLabel,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
  placeholder: string;
  selectedLabel: string | null;
}) {
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: employees } = useEmployeesSelect();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(buttonVariants({ variant: 'outline' }), 'justify-between')}
      >
        <span className="truncate">
          {selectedLabel ?? <span className="text-muted-foreground">{placeholder}</span>}
        </span>
        <ChevronsUpDown className="text-muted-foreground ms-2 h-4 w-4 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="w-[20rem] p-0" align="start">
        <Command>
          <CommandInput placeholder={tCommon('search')} />
          <CommandList>
            <CommandEmpty>{tCommon('no_results')}</CommandEmpty>
            {(employees ?? []).map((e) => (
              <CommandItem
                key={e.id}
                value={`${e.name} ${e.employee_id}`}
                onSelect={() => {
                  onChange(e.id);
                  setOpen(false);
                }}
              >
                <Check
                  className={cn(
                    'me-2 h-4 w-4',
                    value === e.id ? 'opacity-100' : 'opacity-0',
                  )}
                  aria-hidden="true"
                />
                <div className="flex flex-col">
                  <span className="text-sm">{e.name}</span>
                  <span className="text-muted-foreground font-mono text-xs">
                    {e.employee_id}
                  </span>
                </div>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

