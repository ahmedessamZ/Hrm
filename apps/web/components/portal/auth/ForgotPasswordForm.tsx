'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { ForgotPasswordSchema, type ForgotPasswordDto } from '@hrm/dto';
import { Link } from '@/i18n/navigation';
import { useForgotPassword } from '@/lib/hooks/portal/usePortalAuth';
import { ApiError } from '@/lib/api/client';
import { useUIStore } from '@/stores/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function ForgotPasswordForm() {
  const t = useTranslations('portal.auth');
  const pushToast = useUIStore((s) => s.pushToast);
  const [sent, setSent] = useState(false);

  const forgot = useForgotPassword();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordDto>({
    resolver: zodResolver(ForgotPasswordSchema),
  });

  async function onSubmit(data: ForgotPasswordDto) {
    try {
      await forgot.mutateAsync(data);
      setSent(true);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 429) {
        pushToast({ variant: 'warning', title: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : t('invalidCredentials');
      pushToast({ variant: 'error', title: message });
    }
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm">{t('resetSent')}</p>
        <Link
          href="/portal/login"
          className="inline-block text-sm font-medium text-primary hover:underline"
        >
          {t('backToLogin')}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">{t('email')}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder={t('emailPlaceholder')}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'email-error' : undefined}
          className="min-h-11"
          {...register('email')}
        />
        {errors.email && (
          <p id="email-error" className="text-xs text-destructive">
            {errors.email.message}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full min-h-11" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {isSubmitting ? t('sending') : t('sendResetLink')}
      </Button>

      <div className="text-center">
        <Link
          href="/portal/login"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          {t('backToLogin')}
        </Link>
      </div>
    </form>
  );
}
