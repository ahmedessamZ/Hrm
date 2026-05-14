'use client';

import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { Send } from 'lucide-react';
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
import {
  BroadcastTargetField,
  type BroadcastTargetType,
} from './BroadcastTargetField';
import { BroadcastRecipientPreview } from './BroadcastRecipientPreview';
import { useBroadcastNotification } from '@/lib/hooks/dashboard/useNotifications';
import { ApiError } from '@/lib/api/client';
import { CreateBroadcastSchema, type CreateBroadcastDto } from '@hrm/dto';
import {
  serializeTargetMode,
  type BroadcastTargetMode,
} from '@/lib/types/broadcast-target';

const TYPES = ['announcement', 'reminder', 'alert', 'system'] as const;
type NotificationType = (typeof TYPES)[number];

const BODY_MAX = 2000;

/**
 * Loose translator alias for resolving runtime-derived dotted keys carried in
 * Zod refinement messages (`i18n:<full.key>`). next-intl's `useTranslations()`
 * is strongly typed against the message tree at compile time; this alias
 * widens the signature for one specific use case where the key is only known
 * at runtime.
 */
type TranslateFn = (key: string, values?: Record<string, unknown>) => string;

/**
 * Frontend extension of `CreateBroadcastSchema`. We unwrap the upstream's
 * superRefine via `.innerType()`, narrow the M13-shape to the three M26 UI
 * target types (no `position` — research finding R2), tighten body to a
 * 2000-char cap, then re-apply the "target_ids required when target_type !==
 * 'all'" rule with i18n-keyed messages.
 *
 * Keeping the upstream contract as the base means M13 schema changes (new
 * fields, tightened constraints) flow into the form automatically.
 */
const FormSchema = CreateBroadcastSchema.innerType()
  .extend({
    body: z.string().min(1).max(BODY_MAX),
    // Override the upstream defaults so the inferred FormValues has these
    // fields as REQUIRED — RHF's `Resolver` shape needs the inferred input
    // and output to match. Defaults are re-applied via `emptyDefaults` below.
    type: z.enum(TYPES),
    target_type: z.enum(['all', 'department', 'individual']),
    target_ids: z.array(z.string().uuid()),
    send_push: z.boolean(),
  })
  .superRefine((val, ctx) => {
    if (val.target_type !== 'all' && val.target_ids.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          val.target_type === 'department'
            ? 'i18n:notifications.broadcast.selectDepartmentsRequired'
            : 'i18n:notifications.broadcast.selectEmployeesRequired',
        path: ['target_ids'],
      });
    }
  });

type FormValues = z.infer<typeof FormSchema>;

const emptyDefaults: FormValues = {
  title: '',
  body: '',
  type: 'announcement',
  target_type: 'all',
  target_ids: [],
  send_push: true,
};

interface Props {
  onSent?: () => void;
}

export function BroadcastForm({ onSent }: Props) {
  const t = useTranslations('notifications.broadcast');
  const tType = useTranslations('notifications.type');
  // Root-level translator — used to resolve fully-qualified keys carried in
  // Zod refinement messages (`i18n:<full.dotted.key>`). Cast to the loose
  // `TranslateFn` alias because the key is only known at runtime.
  const tRoot = useTranslations() as unknown as TranslateFn;

  const broadcast = useBroadcastNotification();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: emptyDefaults,
    mode: 'onBlur',
  });

  const body = watch('body') ?? '';
  const targetType = watch('target_type');
  const targetIds = watch('target_ids');

  // Refinement messages prefixed with `i18n:` carry the FULL dotted translation
  // key. Strip only the `i18n:` sentinel and resolve via the root translator —
  // do NOT hardcode the namespace prefix.
  const targetIdsErrorRaw = (errors.target_ids?.message as string | undefined) ?? '';
  const targetIdsError = targetIdsErrorRaw.startsWith('i18n:')
    ? tRoot(targetIdsErrorRaw.slice('i18n:'.length))
    : targetIdsErrorRaw;

  const onSubmit = async (raw: FormValues) => {
    // Use the canonical serializer from `lib/types/broadcast-target.ts` so the
    // form payload never leaks the wrong picker's IDs.
    const mode: BroadcastTargetMode =
      raw.target_type === 'all'
        ? { kind: 'all' }
        : raw.target_type === 'department'
          ? { kind: 'department', department_ids: raw.target_ids }
          : { kind: 'individual', employee_ids: raw.target_ids };
    const { target_type, target_ids } = serializeTargetMode(mode);

    const payload: CreateBroadcastDto = {
      title: raw.title,
      body: raw.body,
      type: raw.type,
      target_type,
      // 'all' broadcasts omit target_ids entirely per the M13 contract.
      target_ids: mode.kind === 'all' ? undefined : target_ids,
      send_push: raw.send_push,
    };

    try {
      await broadcast.mutateAsync(payload);
      reset(emptyDefaults);
      onSent?.();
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
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {/* Title */}
      <div>
        <Label htmlFor="broadcast-title">{t('notificationTitle')}</Label>
        <Input
          id="broadcast-title"
          maxLength={255}
          placeholder={t('titlePlaceholder')}
          {...register('title')}
        />
        {errors.title && (
          <p className="text-destructive mt-1 text-xs">
            {errors.title.message as string}
          </p>
        )}
      </div>

      {/* Body */}
      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor="broadcast-body">{t('body')}</Label>
          <span className="text-muted-foreground text-xs">
            {t('charactersRemaining', { count: BODY_MAX - body.length })}
          </span>
        </div>
        <Textarea
          id="broadcast-body"
          maxLength={BODY_MAX}
          rows={5}
          placeholder={t('bodyPlaceholder')}
          {...register('body')}
        />
        {errors.body && (
          <p className="text-destructive mt-1 text-xs">
            {errors.body.message as string}
          </p>
        )}
      </div>

      {/* Type */}
      <div>
        <Label htmlFor="broadcast-type">{t('type')}</Label>
        <Controller
          name="type"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(v) => field.onChange(v as NotificationType)}
            >
              <SelectTrigger id="broadcast-type" className="w-full">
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
      </div>

      {/* Target field (radio + conditional pickers) */}
      <Controller
        name="target_type"
        control={control}
        render={({ field: targetTypeField }) => (
          <Controller
            name="target_ids"
            control={control}
            render={({ field: targetIdsField }) => (
              <BroadcastTargetField
                targetType={targetTypeField.value as BroadcastTargetType}
                targetIds={targetIdsField.value ?? []}
                onTargetTypeChange={(next) => {
                  targetTypeField.onChange(next);
                  // Clear ids when switching mode so we don't leak between branches.
                  setValue('target_ids', [], { shouldValidate: false });
                }}
                onTargetIdsChange={(ids) => targetIdsField.onChange(ids)}
                disabled={isSubmitting}
                error={targetIdsError || undefined}
              />
            )}
          />
        )}
      />

      {/* Live recipient preview */}
      <BroadcastRecipientPreview
        targetType={targetType as BroadcastTargetType}
        targetIds={targetIds ?? []}
      />

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <span className="me-2 inline-flex">
                <LoadingSpinner size="sm" />
              </span>
              {t('sending')}
            </>
          ) : (
            <>
              <Send className="me-2 h-4 w-4" aria-hidden="true" />
              {t('send')}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
