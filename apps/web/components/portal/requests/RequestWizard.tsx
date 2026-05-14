'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { ChevronLeft, ChevronRight, Loader2, Paperclip, X } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import {
  usePortalVacationTypes,
  usePortalAttendanceTypes,
  usePortalMyBalance,
  usePortalSubmitRequest,
} from '@/lib/hooks/portal/usePortalLeaves';
import { VacationRegulationCard, AttendanceRegulationCard, isAttendanceLimitReached } from './RegulationCard';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { VacationTypeResource, AttendanceTypeUsageResource } from '@hrm/types';
import type { BalanceResource } from '@/lib/api/portal/leaves';

// ─── Local form schema ────────────────────────────────────────────────────────

const WizardSchema = z
  .object({
    requestType: z.enum(['vacation', 'attendance']),
    vacationTypeId: z.string().optional(),
    attendanceTypeId: z.string().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    requestDate: z.string().optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    reason: z.string().min(10).max(1000),
  });

type WizardValues = z.infer<typeof WizardSchema>;

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, '0');
  const m = i % 2 === 0 ? '00' : '30';
  return `${h}:${m}`;
});

// ─── Step indicators ─────────────────────────────────────────────────────────

function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex gap-1.5 justify-center mb-4">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all',
            i < step ? 'w-4 bg-primary' : i === step ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30',
          )}
        />
      ))}
    </div>
  );
}

// ─── Type selection cards ─────────────────────────────────────────────────────

function VacationTypeCard({
  type,
  balance,
  selected,
  onSelect,
}: {
  type: VacationTypeResource;
  balance?: BalanceResource;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('portalWizard');
  const isZeroBalance = balance != null && balance.available <= 0;
  return (
    <button
      type="button"
      disabled={isZeroBalance}
      onClick={onSelect}
      className={cn(
        'w-full text-start rounded-xl border p-4 transition-colors',
        isZeroBalance
          ? 'opacity-50 cursor-not-allowed border-border bg-card'
          : selected
            ? 'border-primary bg-primary/5'
            : 'border-border bg-card hover:border-primary/50',
      )}
    >
      <p className="font-medium">{type.name}</p>
      <div className="flex gap-2 mt-1 flex-wrap">
        <Badge variant="secondary" className="text-xs">
          {type.balance} {t('daysUnit')}
        </Badge>
        <Badge variant={type.is_paid ? 'default' : 'outline'} className="text-xs">
          {type.is_paid ? t('isPaid') : t('isUnpaid')}
        </Badge>
        {(type.requires_manager_approval || type.requires_hr_approval) && (
          <Badge variant="outline" className="text-xs">{t('requiresApproval')}</Badge>
        )}
        {isZeroBalance && (
          <Badge variant="secondary" className="text-xs">{t('noBalance')}</Badge>
        )}
      </div>
    </button>
  );
}

function AttendanceTypeCard({
  type,
  selected,
  onSelect,
}: {
  type: AttendanceTypeUsageResource;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('portalWizard');
  const limitReached = isAttendanceLimitReached(type);
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={limitReached}
      className={cn(
        'w-full text-start rounded-xl border p-4 transition-colors',
        limitReached && 'opacity-50 cursor-not-allowed',
        selected
          ? 'border-primary bg-primary/5'
          : 'border-border bg-card hover:border-primary/50',
      )}
    >
      <p className="font-medium">{type.name}</p>
      <div className="flex gap-2 mt-1 flex-wrap">
        {type.requires_approval && (
          <Badge variant="outline" className="text-xs">{t('requiresApproval')}</Badge>
        )}
        {limitReached && (
          <Badge variant="destructive" className="text-xs">{t('limitReached')}</Badge>
        )}
      </div>
    </button>
  );
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

export function RequestWizard() {
  const t = useTranslations('portalWizard');
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);

  const { data: vacData } = usePortalVacationTypes();
  const { data: attData } = usePortalAttendanceTypes();
  const { data: balData } = usePortalMyBalance();
  const submit = usePortalSubmitRequest();

  const vacTypes = vacData?.data ?? [];
  const attTypes = attData?.data ?? [];
  const balances: BalanceResource[] = balData?.data ?? [];

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<WizardValues>({
    resolver: zodResolver(WizardSchema),
    defaultValues: { requestType: 'vacation', reason: '' },
  });

  const requestType = watch('requestType');
  const vacTypeId = watch('vacationTypeId');
  const attTypeId = watch('attendanceTypeId');
  const startTime = watch('startTime');
  const endTime = watch('endTime');
  const startDate = watch('startDate');
  const endDate = watch('endDate');

  const selectedVacType = vacTypes.find((t) => t.id === vacTypeId);
  const selectedAttType = attTypes.find((t) => t.id === attTypeId);
  const selectedBalance = balances.find((b) => b.vacation_type_id === vacTypeId);

  const requestedHours =
    startTime && endTime
      ? (() => {
          const [sh, sm] = startTime.split(':').map(Number);
          const [eh, em] = endTime.split(':').map(Number);
          return Math.max(0, (eh * 60 + em - (sh * 60 + sm)) / 60);
        })()
      : undefined;

  const isAttLimitReached =
    selectedAttType ? isAttendanceLimitReached(selectedAttType, requestedHours) : false;

  function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const MAX = 5 * 1024 * 1024;
    const newFiles = Array.from(e.target.files ?? []).filter((f) => {
      if (f.size > MAX) {
        pushToast({ variant: 'error', title: t('fileTooLarge') });
        return false;
      }
      return true;
    });
    setFiles((prev) => [...prev, ...newFiles].slice(0, 5));
    e.target.value = '';
  }

  async function onSubmit(values: WizardValues) {
    try {
      let result;
      if (values.requestType === 'vacation') {
        result = await submit.mutateAsync({
          dto: {
            type: 'vacation',
            vacation_type_id: values.vacationTypeId!,
            reason: values.reason,
            start_date: values.startDate!,
            end_date: values.endDate!,
          },
          files,
        });
      } else {
        result = await submit.mutateAsync({
          dto: {
            type: 'attendance',
            attendance_type_id: values.attendanceTypeId!,
            reason: values.reason,
            request_date: values.requestDate!,
            start_time: values.startTime!,
            end_time: values.endTime!,
          },
          files,
        });
      }
      pushToast({ variant: 'success', title: t('submitSuccess') });
      router.push(result.data?.id ? `/portal/requests/${result.data.id}` : '/portal/requests');
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        for (const [f, msgs] of Object.entries(err.errors)) {
          if (Array.isArray(msgs) && msgs.length > 0) {
            setError(f as keyof WizardValues, { type: 'server', message: msgs[0] });
          }
        }
        return;
      }
      const msg = err instanceof ApiError ? err.message : t('submitError');
      pushToast({ variant: 'error', title: msg });
    }
  }

  // ── Step 0: choose request type ──
  if (step === 0) {
    return (
      <div className="space-y-4 max-w-lg mx-auto">
        <StepDots step={0} total={4} />
        <h1 className="text-xl font-semibold text-center">{t('step1Title')}</h1>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => { setValue('requestType', 'vacation'); setStep(1); }}
            className={cn(
              'w-full text-start rounded-xl border p-4 transition-colors hover:border-primary/50',
              requestType === 'vacation' ? 'border-primary bg-primary/5' : 'border-border bg-card',
            )}
          >
            <p className="font-medium">{t('vacation')}</p>
          </button>
          <button
            type="button"
            onClick={() => { setValue('requestType', 'attendance'); setStep(1); }}
            className={cn(
              'w-full text-start rounded-xl border p-4 transition-colors hover:border-primary/50',
              requestType === 'attendance' ? 'border-primary bg-primary/5' : 'border-border bg-card',
            )}
          >
            <p className="font-medium">{t('attendance')}</p>
          </button>
        </div>
      </div>
    );
  }

  // ── Step 1: pick type card ──
  if (step === 1) {
    return (
      <div className="space-y-4 max-w-lg mx-auto">
        <StepDots step={1} total={4} />
        <h1 className="text-xl font-semibold text-center">
          {requestType === 'vacation' ? t('pickVacationType') : t('pickAttendanceType')}
        </h1>

        <div className="space-y-2">
          {requestType === 'vacation'
            ? vacTypes.map((vt) => (
                <VacationTypeCard
                  key={vt.id}
                  type={vt}
                  balance={balances.find((b) => b.vacation_type_id === vt.id)}
                  selected={vacTypeId === vt.id}
                  onSelect={() => setValue('vacationTypeId', vt.id)}
                />
              ))
            : attTypes.map((at) => (
                <AttendanceTypeCard
                  key={at.id}
                  type={at}
                  selected={attTypeId === at.id}
                  onSelect={() => setValue('attendanceTypeId', at.id)}
                />
              ))}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setStep(0)} className="flex-1">
            <ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('back')}
          </Button>
          <Button
            onClick={() => setStep(2)}
            disabled={requestType === 'vacation' ? !vacTypeId : !attTypeId}
            className="flex-1"
          >
            {t('next')}
            <ChevronRight className="ms-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    );
  }

  // ── Step 2: date/time + regulation card ──
  if (step === 2) {
    return (
      <div className="space-y-4 max-w-lg mx-auto">
        <StepDots step={2} total={4} />
        <h1 className="text-xl font-semibold text-center">{t('step2Title')}</h1>

        {requestType === 'vacation' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="startDate">{t('startDate')}</Label>
                <Input id="startDate" type="date" {...register('startDate')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endDate">{t('endDate')}</Label>
                <Input
                  id="endDate"
                  type="date"
                  min={startDate}
                  {...register('endDate')}
                />
              </div>
            </div>
            {selectedVacType && (
              <VacationRegulationCard
                type={selectedVacType}
                balance={selectedBalance}
                startDate={startDate}
                endDate={endDate}
              />
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="requestDate">{t('requestDate')}</Label>
              <Input id="requestDate" type="date" {...register('requestDate')} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="startTime">{t('startTime')}</Label>
                <select
                  id="startTime"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  {...register('startTime')}
                >
                  <option value="">—</option>
                  {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endTime">{t('endTime')}</Label>
                <select
                  id="endTime"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  {...register('endTime')}
                >
                  <option value="">—</option>
                  {TIME_OPTIONS.filter((t) => !startTime || t > startTime).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
            {selectedAttType && (
              <AttendanceRegulationCard
                type={selectedAttType}
                requestedHours={requestedHours}
              />
            )}
            {isAttLimitReached && (
              <p className="text-xs text-destructive">{t('limitReached')}</p>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setStep(1)} className="flex-1">
            <ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('back')}
          </Button>
          <Button
            onClick={() => setStep(3)}
            disabled={isAttLimitReached || (requestType === 'vacation' ? !startDate || !endDate : !watch('requestDate') || !startTime || !endTime)}
            className="flex-1"
          >
            {t('next')}
            <ChevronRight className="ms-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    );
  }

  // ── Step 3: reason + attachments ──
  if (step === 3) {
    return (
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-lg mx-auto" noValidate>
        <StepDots step={3} total={4} />
        <h1 className="text-xl font-semibold text-center">{t('step3Title')}</h1>

        <div className="space-y-1.5">
          <Label htmlFor="reason">{t('reason')}</Label>
          <Textarea
            id="reason"
            rows={4}
            placeholder={t('reasonPlaceholder')}
            aria-invalid={!!errors.reason}
            {...register('reason')}
          />
          {errors.reason && (
            <p className="text-xs text-destructive">{errors.reason.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>{t('attachments')}</Label>
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer text-sm text-primary hover:underline">
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              {t('attachments')}
              <input type="file" className="sr-only" multiple accept=".jpg,.jpeg,.png,.pdf" onChange={handleFiles} />
            </label>
            <p className="text-xs text-muted-foreground">{t('attachmentsHint')}</p>
            {files.length > 0 && (
              <ul className="space-y-1">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate max-w-[200px]">{f.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={t('removeFile')}
                      onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setStep(2)} className="flex-1">
            <ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={isSubmitting || submit.isPending}>
            {(isSubmitting || submit.isPending) && (
              <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {isSubmitting || submit.isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    );
  }

  return null;
}
