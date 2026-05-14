'use client';

import { useState } from 'react';
import { useForm, Controller, type Resolver } from 'react-hook-form';
import { useRouter } from '@/i18n/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ComboboxField } from '@/components/shared/ComboboxField';
import { SelectWithError } from '@/components/shared/SelectWithError';
import { DatePickerField } from '@/components/shared/DatePickerField';
import { EnumSelect } from '@/components/shared/EnumSelect';
import { CreateEmployeeSchema, UpdateEmployeeSchema } from '@hrm/dto';
import type { CreateEmployeeDto, UpdateEmployeeDto } from '@hrm/dto';
import { useDepartments, usePositions, useEmployeesSelect } from '@/lib/hooks/dashboard/useEmployees';

type CreateMode = {
  mode: 'create';
  onSubmit: (data: CreateEmployeeDto) => void;
  isLoading?: boolean;
};
type EditMode = {
  mode: 'edit';
  defaultValues: Partial<UpdateEmployeeDto>;
  onSubmit: (data: UpdateEmployeeDto) => void;
  isLoading?: boolean;
};
type EmployeeFormProps = CreateMode | EditMode;


export function EmployeeForm(props: EmployeeFormProps) {
  const t = useTranslations('employees');
  const tf = useTranslations('employees.form');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const isEdit = props.mode === 'edit';

  const schema = isEdit ? UpdateEmployeeSchema : CreateEmployeeSchema;
  const defaultValues = isEdit ? props.defaultValues : {};

  type FormValues = CreateEmployeeDto | UpdateEmployeeDto;
  const { register, control, handleSubmit, formState: { errors } } = useForm<FormValues>({
    // The union schema can't be inferred by zodResolver generics — cast is required here
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as Resolver<FormValues>,
    mode: 'onBlur',
    defaultValues,
  });

  const {
    data: departments,
    isLoading: depsLoading,
    isError: depsError,
    refetch: refetchDeps,
  } = useDepartments();

  const {
    data: positions,
    isLoading: posLoading,
    isError: posError,
    refetch: refetchPos,
  } = usePositions();

  const { data: employees, isLoading: empsLoading } = useEmployeesSelect();

  const [showPassword, setShowPassword] = useState(false);

  const deptItems = (departments ?? []).map((d) => ({ id: d.id, label: d.name }));
  const posItems = (positions ?? []).map((p) => ({ id: p.id, label: p.name }));
  const empItems = (employees ?? []).map((e) => ({ id: e.id, label: `${e.name} (${e.employee_id})` }));

  const onSubmit = (data: Record<string, unknown>) => {
    if (isEdit) {
      (props as EditMode).onSubmit(data as UpdateEmployeeDto);
    } else {
      (props as CreateMode).onSubmit(data as CreateEmployeeDto);
    }
  };

  const fieldError = (key: string): string | undefined =>
    (errors as Record<string, { message?: string }>)[key]?.message as string | undefined;

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={props.isLoading ?? false} className="border-0 p-0 m-0 min-w-0 space-y-6">
      {/* Personal Information */}
      <Card>
        <CardHeader>
          <CardTitle>{tf('sections.personal')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="name" required>{tf('fields.name')}</Label>
            <Input id="name" {...register('name')} className={cn(fieldError('name') && 'border-destructive')} />
            {fieldError('name') && <p className="text-xs text-destructive">{fieldError('name')}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="email" required>{tf('fields.email')}</Label>
            <Input id="email" type="email" {...register('email')} className={cn(fieldError('email') && 'border-destructive')} />
            {fieldError('email') && <p className="text-xs text-destructive">{fieldError('email')}</p>}
          </div>

          {!isEdit && (
            <div className="space-y-1">
              <Label htmlFor="password" required>{tf('fields.password')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  className={cn('pe-10', fieldError('password') && 'border-destructive')}
                />
                <button
                  type="button"
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? tf('hide_password') : tf('show_password')}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              {fieldError('password') && <p className="text-xs text-destructive">{fieldError('password')}</p>}
            </div>
          )}

          <div className="space-y-1">
            <Label htmlFor="phone" required={!isEdit}>{tf('fields.phone')}</Label>
            <Input id="phone" {...register('phone')} className={cn(fieldError('phone') && 'border-destructive')} />
            {fieldError('phone') && <p className="text-xs text-destructive">{fieldError('phone')}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="personal_email">{tf('fields.personal_email')}</Label>
            <Input id="personal_email" type="email" {...register('personal_email')} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="national_id">{tf('fields.national_id')}</Label>
            <Input id="national_id" {...register('national_id')} />
          </div>

          <div className="space-y-1">
            <Label>{tf('fields.date_of_birth')}</Label>
            <Controller
              name="date_of_birth"
              control={control}
              render={({ field }) => (
                <DatePickerField
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={tf('placeholders.select_date')}
                  fromYear={1920}
                  toYear={new Date().getFullYear() - 16}
                />
              )}
            />
          </div>

          <div className="space-y-1">
            <Label required>{tf('fields.gender')}</Label>
            <Controller
              name="gender"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    { value: 'male', label: t('gender.male') },
                    { value: 'female', label: t('gender.female') },
                  ]}
                  placeholder={tf('placeholders.select_gender')}
                  error={!!fieldError('gender')}
                />
              )}
            />
            {fieldError('gender') && <p className="text-xs text-destructive">{fieldError('gender')}</p>}
          </div>

          <div className="space-y-1">
            <Label>{tf('fields.marital_status')}</Label>
            <Controller
              name="marital_status"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={(['single', 'married', 'divorced', 'widowed'] as const).map((v) => ({ value: v, label: t(`marital_status.${v}`) }))}
                  placeholder={tf('placeholders.select_marital_status')}
                  allLabel={tf('placeholders.select_marital_status')}
                />
              )}
            />
          </div>
        </CardContent>
      </Card>

      {/* Employment Information */}
      <Card>
        <CardHeader>
          <CardTitle>{tf('sections.employment')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label required>{tf('fields.department')}</Label>
            <SelectWithError
              onRetry={() => refetchDeps()}
              isLoading={depsLoading}
              isError={depsError}
              loadingText={tf('placeholders.loading')}
              errorRetryText={tf('placeholders.error_retry')}
            >
              <Controller
                name="department_id"
                control={control}
                render={({ field }) => (
                  <ComboboxField
                    value={field.value as string}
                    onChange={field.onChange}
                    items={deptItems}
                    placeholder={tf('placeholders.select_department')}
                    searchPlaceholder={tf('placeholders.search')}
                    noResultsText={tf('placeholders.no_results')}
                    error={!!fieldError('department_id')}
                  />
                )}
              />
            </SelectWithError>
            {fieldError('department_id') && <p className="text-xs text-destructive">{fieldError('department_id')}</p>}
          </div>

          <div className="space-y-1">
            <Label required>{tf('fields.position')}</Label>
            <SelectWithError
              onRetry={() => refetchPos()}
              isLoading={posLoading}
              isError={posError}
              loadingText={tf('placeholders.loading')}
              errorRetryText={tf('placeholders.error_retry')}
            >
              <Controller
                name="position_id"
                control={control}
                render={({ field }) => (
                  <ComboboxField
                    value={field.value as string}
                    onChange={field.onChange}
                    items={posItems}
                    placeholder={tf('placeholders.select_position')}
                    searchPlaceholder={tf('placeholders.search')}
                    noResultsText={tf('placeholders.no_results')}
                    error={!!fieldError('position_id')}
                  />
                )}
              />
            </SelectWithError>
            {fieldError('position_id') && <p className="text-xs text-destructive">{fieldError('position_id')}</p>}
          </div>

          <div className="space-y-1">
            <Label required>{tf('fields.level')}</Label>
            <Controller
              name="level"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={(['internship', 'entry', 'junior', 'mid', 'senior', 'lead', 'manager'] as const).map((v) => ({ value: v, label: t(`level.${v}`) }))}
                  placeholder={tf('placeholders.select_level')}
                  error={!!fieldError('level')}
                />
              )}
            />
            {fieldError('level') && <p className="text-xs text-destructive">{fieldError('level')}</p>}
          </div>

          <div className="space-y-1">
            <Label required>{tf('fields.contract_type')}</Label>
            <Controller
              name="contract_type"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={(['permanent', 'fulltime', 'parttime', 'freelance', 'credit_hours', 'internship'] as const).map((v) => ({ value: v, label: t(`contract_type.${v}`) }))}
                  placeholder={tf('placeholders.select_contract_type')}
                  error={!!fieldError('contract_type')}
                />
              )}
            />
            {fieldError('contract_type') && <p className="text-xs text-destructive">{fieldError('contract_type')}</p>}
          </div>

          <div className="space-y-1">
            <Label required>{tf('fields.joining_date')}</Label>
            <Controller
              name="company_date_of_joining"
              control={control}
              render={({ field }) => (
                <DatePickerField
                  value={field.value}
                  onChange={field.onChange}
                  error={!!fieldError('company_date_of_joining')}
                  placeholder={tf('placeholders.select_date')}
                />
              )}
            />
            {fieldError('company_date_of_joining') && (
              <p className="text-xs text-destructive">{fieldError('company_date_of_joining')}</p>
            )}
          </div>

          <div className="space-y-1">
            <Label>{tf('fields.reporting_to')}</Label>
            <Controller
              name="reporting_to"
              control={control}
              render={({ field }) => (
                <ComboboxField
                  value={field.value as string}
                  onChange={field.onChange}
                  items={empItems}
                  placeholder={tf('placeholders.select_employee')}
                  searchPlaceholder={tf('placeholders.search')}
                  noResultsText={empsLoading ? tf('placeholders.loading') : tf('placeholders.no_results')}
                />
              )}
            />
          </div>

          <div className="space-y-1">
            <Label>{tf('fields.social_insurance_status')}</Label>
            <Controller
              name="social_insurance_status"
              control={control}
              render={({ field }) => (
                <EnumSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={(['enrolled', 'not_enrolled', 'pending'] as const).map((v) => ({ value: v, label: t(`social_insurance_status.${v}`) }))}
                  placeholder={tf('placeholders.select_social_insurance')}
                  allLabel={tf('placeholders.select_social_insurance')}
                />
              )}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="social_insurance_number">{tf('fields.social_insurance_number')}</Label>
            <Input id="social_insurance_number" {...register('social_insurance_number')} />
          </div>
        </CardContent>
      </Card>

      {/* Contact Information */}
      <Card>
        <CardHeader>
          <CardTitle>{tf('sections.contact')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="business_phone">{tf('fields.business_phone')}</Label>
            <Input id="business_phone" {...register('business_phone')} />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <Label htmlFor="address">{tf('fields.address')}</Label>
            <Textarea id="address" {...register('address')} rows={3} />
          </div>
        </CardContent>
      </Card>

      {/* Emergency Contact */}
      <Card>
        <CardHeader>
          <CardTitle>{tf('sections.emergency')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="emergency_contact_name">{tf('fields.emergency_contact_name')}</Label>
            <Input id="emergency_contact_name" {...register('emergency_contact_name')} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="emergency_contact_phone">{tf('fields.emergency_contact_phone')}</Label>
            <Input id="emergency_contact_phone" {...register('emergency_contact_phone')} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="emergency_contact_relation">{tf('fields.emergency_contact_relation')}</Label>
            <Input id="emergency_contact_relation" {...register('emergency_contact_relation')} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          {tCommon('cancel')}
        </Button>
        <Button type="submit" disabled={props.isLoading}>
          {isEdit ? t('edit.submit') : t('create.submit')}
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
