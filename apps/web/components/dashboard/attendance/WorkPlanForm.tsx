'use client';

import { useMemo, useState } from 'react';
import { ChevronsUpDown, Search, X } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { CreateWorkPlanSchema } from '@hrm/dto';
import { WORKING_DAYS, type WorkingDay, type WorkPlanResource } from '@hrm/types';

import {
  useAssignEmployees,
  useCreateWorkPlan,
  useEmployeeCurrentPlanMap,
  useUpdateWorkPlan,
} from '@/lib/hooks/dashboard/useWorkPlans';
import { useEmployeesSelect } from '@/lib/hooks/dashboard/useEmployees';
import { useRouter } from '@/i18n/navigation';
import { toYmd } from '@/lib/date';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { M21_PERMISSIONS, usePermission } from '@/lib/hooks/usePermission';
import {
  WorkPlanReassignConfirm,
  type ReassignmentDiffRow,
} from './WorkPlanReassignConfirm';

/**
 * Form schema overrides DTO validation with translation-key error messages.
 * Each `.min/.max` emits a stable i18n key (e.g., `'name_min'`); the render
 * layer looks the key up via `tValidation(...)`. This avoids brittle pattern
 * matching against Zod's English default messages.
 */
const FormSchema = CreateWorkPlanSchema.extend({
  name: z
    .string({ required_error: 'name_required' })
    .min(3, 'name_min')
    .max(255, 'name_max'),
  start_time: z
    .string({ required_error: 'times_required' })
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'times_required'),
  end_time: z
    .string({ required_error: 'times_required' })
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'times_required'),
  grace_period_minutes: z.coerce
    .number({ invalid_type_error: 'grace_range' })
    .int()
    .min(0, 'grace_range')
    .max(60, 'grace_range'),
  permission_minutes: z.coerce
    .number({ invalid_type_error: 'permission_range' })
    .int()
    .min(0, 'permission_range')
    .max(120, 'permission_range'),
  working_days: z
    .array(
      z.enum([
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ]),
    )
    .min(1, 'working_days_min'),
}).refine((v) => v.end_time > v.start_time, {
  message: 'end_after_start',
  path: ['end_time'],
});

type FormValues = z.input<typeof FormSchema>;

/**
 * Translate a Zod error message that may be a known i18n key into displayable
 * copy. Falls back to a generic key if the message wasn't tagged.
 */
function translateZodMessage(
  message: string | undefined,
  fallbackKey: string,
  tValidation: (key: string) => string,
): string {
  const KNOWN_KEYS = new Set([
    'name_required',
    'name_min',
    'name_max',
    'times_required',
    'end_after_start',
    'grace_range',
    'permission_range',
    'working_days_min',
  ]);
  if (message && KNOWN_KEYS.has(message)) return tValidation(message);
  return tValidation(fallbackKey);
}

interface Props {
  /** Edit mode when provided. */
  defaultPlan?: WorkPlanResource;
  /** Initially-assigned employee ids (edit mode). */
  initialAssignedEmployeeIds?: string[];
}

// `effective_from` for the assignment payload — always today, in the deployment's local
// calendar. Uses the shared `toYmd` helper from `lib/date.ts`.
function todayYmd(): string {
  return toYmd(new Date());
}

const WORKING_DAY_KEYS: ReadonlyArray<WorkingDay> = WORKING_DAYS;

export function WorkPlanForm({ defaultPlan, initialAssignedEmployeeIds }: Props) {
  const t = useTranslations('work_plans.form');
  const tValidation = useTranslations('work_plans.validation');
  const tDays = useTranslations('work_plans.days');
  const tCommon = useTranslations('common');
  const tPage = useTranslations('work_plans');
  const router = useRouter();
  const { can } = usePermission();
  const isEdit = !!defaultPlan;

  const { data: employees } = useEmployeesSelect();
  const { data: currentPlanMap } = useEmployeeCurrentPlanMap();

  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    mode: 'onBlur',
    defaultValues: {
      name: defaultPlan?.name ?? '',
      start_time: defaultPlan?.start_time ?? '09:00',
      end_time: defaultPlan?.end_time ?? '17:00',
      grace_period_minutes: defaultPlan?.grace_period_minutes ?? 0,
      permission_minutes: defaultPlan?.permission_minutes ?? 0,
      working_days: (defaultPlan?.working_days ?? [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
      ]) as WorkingDay[],
      is_default: defaultPlan?.is_default ?? false,
      is_active: defaultPlan?.is_active ?? true,
    },
  });

  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>(
    initialAssignedEmployeeIds ?? [],
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDiff, setPendingDiff] = useState<ReassignmentDiffRow[]>([]);

  const createMut = useCreateWorkPlan();
  const updateMut = useUpdateWorkPlan();
  const assignMut = useAssignEmployees();

  const computeDiff = (planId: string | null): ReassignmentDiffRow[] => {
    if (!currentPlanMap || !employees) return [];
    return selectedEmployeeIds
      .map((eid) => {
        const current = currentPlanMap.get(eid);
        if (!current) return null;
        if (planId && current.id === planId) return null;
        const emp = employees.find((e) => e.id === eid);
        return emp
          ? {
              employee_id: eid,
              employee_name: emp.name,
              current_plan_name: current.name,
            }
          : null;
      })
      .filter((x): x is ReassignmentDiffRow => x !== null);
  };

  const submitFlow = async (planId: string) => {
    if (selectedEmployeeIds.length === 0) {
      router.push('/attendance/work-plans');
      return;
    }
    if (!can(M21_PERMISSIONS.WORK_PLANS_ASSIGN)) {
      router.push('/attendance/work-plans');
      return;
    }
    // The hook's onError already toasts. We swallow here so a failed assignment
    // doesn't bubble out of submitFlow → doSubmitInner and break RHF's submit
    // promise; the user stays on the form and can retry.
    try {
      await assignMut.mutateAsync({
        id: planId,
        payload: {
          employee_ids: selectedEmployeeIds,
          effective_from: todayYmd(),
          effective_to: null,
        },
      });
      router.push('/attendance/work-plans');
    } catch {
      // Stay on the form — toast already fired.
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const diff = computeDiff(defaultPlan?.id ?? null);
    if (diff.length > 0) {
      setPendingDiff(diff);
      setConfirmOpen(true);
      // Wait for confirmation; doConfirm continues the flow.
      return;
    }
    await doSubmitInner(values);
  });

  const doSubmitInner = async (values: FormValues) => {
    const payload = CreateWorkPlanSchema.parse(values);
    // Each mutation hook's onError already shows a translated toast. We swallow
    // here so the form unfreezes (RHF re-enables submit) and the user can
    // retry without the dialog/page locking up.
    try {
      if (isEdit && defaultPlan) {
        await updateMut.mutateAsync({ id: defaultPlan.id, payload });
        await submitFlow(defaultPlan.id);
      } else {
        const created = await createMut.mutateAsync(payload);
        await submitFlow(created.id);
      }
    } catch {
      // Toast handled by the hook's onError; nothing further to do.
    }
  };

  const onConfirmReassign = () => {
    setConfirmOpen(false);
    // Re-run RHF validation on the confirm path so the user gets the same
    // validation feedback they would on the primary submit, instead of
    // submitting whatever happens to be in `form.getValues()` at this moment.
    void form.handleSubmit(doSubmitInner)();
  };

  const isSubmitting =
    form.formState.isSubmitting ||
    createMut.isPending ||
    updateMut.isPending ||
    assignMut.isPending;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{isEdit ? tPage('edit_title') : tPage('create_title')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wp-name">{t('name')}</Label>
            <Input
              id="wp-name"
              placeholder={t('name_placeholder')}
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <span className="text-status-error-fg text-xs">
                {translateZodMessage(
                  form.formState.errors.name.message,
                  'name_required',
                  tValidation,
                )}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-start">{t('start_time')}</Label>
              <Input id="wp-start" type="time" {...form.register('start_time')} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-end">{t('end_time')}</Label>
              <Input id="wp-end" type="time" {...form.register('end_time')} />
              {form.formState.errors.end_time && (
                <span className="text-status-error-fg text-xs">
                  {translateZodMessage(
                    form.formState.errors.end_time.message,
                    'end_after_start',
                    tValidation,
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-grace">{t('grace_minutes')}</Label>
              <Input
                id="wp-grace"
                type="number"
                min={0}
                max={60}
                {...form.register('grace_period_minutes', { valueAsNumber: true })}
              />
              {form.formState.errors.grace_period_minutes && (
                <span className="text-status-error-fg text-xs">
                  {translateZodMessage(
                    form.formState.errors.grace_period_minutes.message,
                    'grace_range',
                    tValidation,
                  )}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-perm">{t('permission_minutes')}</Label>
              <Input
                id="wp-perm"
                type="number"
                min={0}
                max={120}
                {...form.register('permission_minutes', { valueAsNumber: true })}
              />
              {form.formState.errors.permission_minutes && (
                <span className="text-status-error-fg text-xs">
                  {translateZodMessage(
                    form.formState.errors.permission_minutes.message,
                    'permission_range',
                    tValidation,
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>{t('working_days')}</Label>
            <Controller
              control={form.control}
              name="working_days"
              render={({ field }) => (
                <div className="flex flex-wrap gap-3">
                  {WORKING_DAY_KEYS.map((d) => {
                    const checked = (field.value as WorkingDay[]).includes(d);
                    return (
                      <label
                        key={d}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            const next = new Set(field.value as WorkingDay[]);
                            if (v) next.add(d);
                            else next.delete(d);
                            field.onChange(Array.from(next));
                          }}
                        />
                        {tDays(d)}
                      </label>
                    );
                  })}
                </div>
              )}
            />
            {form.formState.errors.working_days && (
              <span className="text-status-error-fg text-xs">
                {translateZodMessage(
                  form.formState.errors.working_days.message,
                  'working_days_min',
                  tValidation,
                )}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('assigned_employees')}</CardTitle>
          <p className="text-muted-foreground text-sm">{t('assigned_employees_help')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <EmployeeMultiSelect
            value={selectedEmployeeIds}
            onChange={setSelectedEmployeeIds}
            currentPlanMap={currentPlanMap ?? new Map()}
            disabled={!can(M21_PERMISSIONS.WORK_PLANS_ASSIGN)}
          />
          {selectedEmployeeIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedEmployeeIds.map((eid) => {
                const emp = employees?.find((e) => e.id === eid);
                if (!emp) return null;
                return (
                  <Badge
                    key={eid}
                    variant="outline"
                    className="flex items-center gap-1 px-2 py-1 text-xs"
                  >
                    {emp.name}
                    <button
                      type="button"
                      aria-label={tCommon('clear')}
                      onClick={() =>
                        setSelectedEmployeeIds((s) => s.filter((id) => id !== eid))
                      }
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            (isEdit
              ? !can(M21_PERMISSIONS.WORK_PLANS_UPDATE)
              : !can(M21_PERMISSIONS.WORK_PLANS_CREATE))
          }
        >
          {isSubmitting
            ? tCommon('loading')
            : isEdit
              ? t('submit_update')
              : t('submit_create')}
        </Button>
      </div>

      <WorkPlanReassignConfirm
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        rows={pendingDiff}
        onConfirm={onConfirmReassign}
        isLoading={isSubmitting}
      />
    </form>
  );
}

// ─── Employee multi-select with current_plan secondary text ──────────────

function EmployeeMultiSelect({
  value,
  onChange,
  currentPlanMap,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  currentPlanMap: Map<string, { id: string; name: string }>;
  disabled?: boolean;
}) {
  const t = useTranslations('work_plans.form');
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: employees } = useEmployeesSelect();

  const sorted = useMemo(() => employees ?? [], [employees]);

  const toggle = (id: string) => {
    const set = new Set(value);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange(Array.from(set));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(buttonVariants({ variant: 'outline' }), 'justify-between')}
      >
        <span className="flex items-center gap-2">
          <Search className="text-muted-foreground h-4 w-4" aria-hidden="true" />
          <span className="text-muted-foreground">
            {t('search_employees')}
          </span>
        </span>
        <ChevronsUpDown className="text-muted-foreground ms-2 h-4 w-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="w-[24rem] p-0" align="start">
        <Command>
          <CommandInput placeholder={tCommon('search')} />
          <CommandList>
            <CommandEmpty>{tCommon('no_results')}</CommandEmpty>
            {sorted.map((e) => {
              const current = currentPlanMap.get(e.id);
              const isSelected = value.includes(e.id);
              return (
                <CommandItem
                  key={e.id}
                  value={`${e.name} ${e.employee_id}`}
                  onSelect={() => toggle(e.id)}
                  className="flex items-center gap-2"
                >
                  <Checkbox checked={isSelected} className="me-1" />
                  <div className="flex flex-1 flex-col">
                    <span className="text-sm">{e.name}</span>
                    <span className="text-muted-foreground text-xs">
                      <span className="font-mono">{e.employee_id}</span>
                      {current && (
                        <span className="ms-2">
                          · {t('current_plan_label', { plan: current.name })}
                        </span>
                      )}
                    </span>
                  </div>
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

