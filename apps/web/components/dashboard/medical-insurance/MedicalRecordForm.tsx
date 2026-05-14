'use client';

import { useEffect, useRef } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { DatePickerField } from '@/components/shared/DatePickerField';
import { EmployeeSelect } from '@/components/shared/EmployeeSelect';
import {
  useCreateMedicalRecord,
  useUpdateMedicalRecord,
} from '@/lib/hooks/dashboard/useMedicalRecords';
import { ApiError } from '@/lib/api/client';
import {
  CreateMedicalRecordSchema,
  UpdateMedicalRecordSchema,
  type CreateMedicalRecordDto,
  type UpdateMedicalRecordDto,
} from '@hrm/dto';
import type {
  InsuranceRelation,
  InsuranceStatus,
  MedicalRecordResource,
} from '@hrm/types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode. Otherwise edit mode for the given record. */
  record: MedicalRecordResource | null;
}

const STATUSES: InsuranceStatus[] = ['not_applicable', 'pending', 'done'];
const RELATIONS: InsuranceRelation[] = ['self', 'spouse', 'child', 'parent'];

type FormValues = CreateMedicalRecordDto;

const emptyDefaults: Partial<FormValues> = {
  insurance_status: 'not_applicable',
  insurance_relation: 'self',
  insurance_number: undefined,
  annual_cost: 0,
  monthly_cost: 0,
  activation_date: undefined,
  deactivation_date: undefined,
  notes: undefined,
};

export function MedicalRecordForm({ open, onOpenChange, record }: Props) {
  const tf = useTranslations('medicalInsurance.form');
  const tStatus = useTranslations('medicalInsurance.status');
  const tRelation = useTranslations('medicalInsurance.relation');
  const isEdit = record !== null;

  const schema = isEdit ? UpdateMedicalRecordSchema : CreateMedicalRecordSchema;

  // The two schemas differ in shape (employee_id only on create), so the
  // resolver must be cast — the form runtime knows which fields exist.
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as Resolver<FormValues>,
    mode: 'onBlur',
  });

  const create = useCreateMedicalRecord();
  const update = useUpdateMedicalRecord(record?.id ?? '');

  // `monthlyTouched` flag — once the user manually edits monthly_cost, stop
  // auto-overwriting on annual_cost change.
  const monthlyTouchedRef = useRef(false);

  // Reset the form whenever `open` flips to true, with the right defaults.
  useEffect(() => {
    if (!open) return;
    monthlyTouchedRef.current = false;
    if (record) {
      reset({
        // employee_id is unused in edit mode but reset() needs every key.
        employee_id: record.employee.id,
        insurance_status: record.insurance_status,
        insurance_relation: record.insurance_relation,
        insurance_number: record.insurance_number ?? undefined,
        annual_cost: Number(record.annual_cost),
        monthly_cost: Number(record.monthly_cost),
        activation_date: record.activation_date ?? undefined,
        deactivation_date: record.deactivation_date ?? undefined,
        notes: record.notes ?? undefined,
      });
    } else {
      reset({ ...emptyDefaults, employee_id: '' as string });
    }
  }, [open, record, reset]);

  // Auto-calculate monthly_cost when annual_cost changes (only until the user
  // manually edits monthly_cost).
  const annual = watch('annual_cost');
  useEffect(() => {
    if (monthlyTouchedRef.current) return;
    if (typeof annual !== 'number' || !Number.isFinite(annual)) return;
    const next = Math.round((annual / 12) * 100) / 100;
    setValue('monthly_cost', next, { shouldValidate: false, shouldDirty: false });
  }, [annual, setValue]);

  const onSubmit = async (raw: FormValues) => {
    // Map empty strings back to null/undefined per the M12 DTO contract.
    const cleaned = {
      ...raw,
      insurance_number: raw.insurance_number || undefined,
      activation_date: raw.activation_date || undefined,
      deactivation_date: raw.deactivation_date || undefined,
      notes: raw.notes || undefined,
    };

    try {
      if (isEdit && record) {
        // employee_id is not part of UpdateMedicalRecordDto.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { employee_id: _omitted, ...updatePayload } = cleaned;
        await update.mutateAsync(updatePayload as UpdateMedicalRecordDto);
      } else {
        await create.mutateAsync(cleaned as CreateMedicalRecordDto);
      }
      onOpenChange(false);
    } catch (err) {
      // Map 422 field-level errors into RHF state.
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        for (const [field, msgs] of Object.entries(err.errors)) {
          setError(field as keyof FormValues, {
            type: 'server',
            message: Array.isArray(msgs) ? msgs[0] : String(msgs),
          });
        }
      }
      // The hook's onError already pushed a generic toast.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle>{isEdit ? tf('editTitle') : tf('createTitle')}</DialogTitle>
            <DialogDescription>
              {isEdit && record
                ? tf('editDescription', {
                    name: record.employee.name,
                    relation: tRelation(record.insurance_relation),
                  })
                : tf('createDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Employee — full select on create, disabled read-only display on edit */}
            <div>
              <Label htmlFor="employee_id">{tf('employee')}</Label>
              {isEdit && record ? (
                <div
                  id="employee_id"
                  aria-disabled="true"
                  className="border-input bg-muted text-muted-foreground flex h-10 items-center gap-2 rounded-md border px-3 text-sm"
                >
                  <span className="font-medium text-foreground">
                    {record.employee.name}
                  </span>
                  <span className="font-mono text-xs">
                    {record.employee.employee_id}
                  </span>
                </div>
              ) : (
                <Controller
                  name="employee_id"
                  control={control}
                  render={({ field }) => (
                    <EmployeeSelect
                      value={field.value || null}
                      onChange={(id) => field.onChange(id ?? '')}
                      full
                      clearable={false}
                      placeholder={tf('selectEmployee')}
                    />
                  )}
                />
              )}
              {!isEdit && errors.employee_id && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.employee_id.message as string}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Status */}
              <div>
                <Label htmlFor="insurance_status">{tf('insuranceStatus')}</Label>
                <Controller
                  name="insurance_status"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => field.onChange(v as InsuranceStatus)}
                    >
                      <SelectTrigger id="insurance_status" className="w-full">
                        <SelectValue placeholder={tf('selectStatus')} />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {tStatus(s)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.insurance_status && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.insurance_status.message as string}
                  </p>
                )}
              </div>

              {/* Relation */}
              <div>
                <Label htmlFor="insurance_relation">{tf('insuranceRelation')}</Label>
                <Controller
                  name="insurance_relation"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => field.onChange(v as InsuranceRelation)}
                    >
                      <SelectTrigger id="insurance_relation" className="w-full">
                        <SelectValue placeholder={tf('selectRelation')} />
                      </SelectTrigger>
                      <SelectContent>
                        {RELATIONS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {tRelation(r)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.insurance_relation && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.insurance_relation.message as string}
                  </p>
                )}
              </div>
            </div>

            {/* Insurance number */}
            <div>
              <Label htmlFor="insurance_number">{tf('insuranceNumber')}</Label>
              <Input
                id="insurance_number"
                placeholder={tf('insuranceNumberPlaceholder')}
                maxLength={100}
                {...register('insurance_number')}
              />
              {errors.insurance_number && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.insurance_number.message as string}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Annual cost */}
              <div>
                <Label htmlFor="annual_cost">{tf('annualCost')}</Label>
                <Input
                  id="annual_cost"
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('annual_cost', { valueAsNumber: true })}
                />
                {errors.annual_cost && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.annual_cost.message as string}
                  </p>
                )}
              </div>

              {/* Monthly cost — auto-calc with manual override */}
              <div>
                <Label htmlFor="monthly_cost">{tf('monthlyCost')}</Label>
                <Input
                  id="monthly_cost"
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('monthly_cost', {
                    valueAsNumber: true,
                    onChange: () => {
                      monthlyTouchedRef.current = true;
                    },
                  })}
                />
                <p className="text-muted-foreground mt-1 text-xs">
                  {tf('autoCalculated')}
                </p>
                {errors.monthly_cost && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.monthly_cost.message as string}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Activation date */}
              <div>
                <Label htmlFor="activation_date">{tf('activationDate')}</Label>
                <Controller
                  name="activation_date"
                  control={control}
                  render={({ field }) => (
                    <DatePickerField
                      value={field.value ?? ''}
                      onChange={(val) => field.onChange(val || undefined)}
                      error={!!errors.activation_date}
                      placeholder={tf('activationDate')}
                    />
                  )}
                />
                {errors.activation_date && (
                  <p className="text-destructive mt-1 text-xs">
                    {errors.activation_date.message as string}
                  </p>
                )}
              </div>

              {/* Deactivation date */}
              <div>
                <Label htmlFor="deactivation_date">{tf('deactivationDate')}</Label>
                <Controller
                  name="deactivation_date"
                  control={control}
                  render={({ field }) => (
                    <DatePickerField
                      value={field.value ?? ''}
                      onChange={(val) => field.onChange(val || undefined)}
                      error={!!errors.deactivation_date}
                      placeholder={tf('deactivationDate')}
                    />
                  )}
                />
                {errors.deactivation_date && (
                  <p className="text-destructive mt-1 text-xs">
                    {/* The DTO's superRefine emits its message under `type:
                        'custom'`; swap in the translated copy when that fires. */}
                    {errors.deactivation_date.type === 'custom'
                      ? tf('deactivationBeforeActivation')
                      : (errors.deactivation_date.message as string)}
                  </p>
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <Label htmlFor="notes">{tf('notes')}</Label>
              <Textarea
                id="notes"
                placeholder={tf('notesPlaceholder')}
                maxLength={2000}
                rows={3}
                {...register('notes')}
              />
              {errors.notes && (
                <p className="text-destructive mt-1 text-xs">
                  {errors.notes.message as string}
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
              {tf('cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="me-2 inline-flex">
                    <LoadingSpinner size="sm" />
                  </span>
                  {tf('submitting')}
                </>
              ) : (
                tf('submit')
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
