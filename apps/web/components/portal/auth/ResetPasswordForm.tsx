'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { ResetPasswordSchema, type ResetPasswordDto } from '@hrm/dto';
import { Link, useRouter } from '@/i18n/navigation';
import { useResetPassword } from '@/lib/hooks/portal/usePortalAuth';
import { ApiError } from '@/lib/api/client';
import { useUIStore } from '@/stores/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface ResetPasswordFormProps {
  token: string;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const t = useTranslations('portal.auth');
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const [showPassword, setShowPassword] = useState(false);
  const [invalidToken, setInvalidToken] = useState(false);

  const reset = useResetPassword();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordDto>({
    resolver: zodResolver(ResetPasswordSchema),
    defaultValues: { token, password: '', passwordConfirmation: '' },
  });

  async function onSubmit(data: ResetPasswordDto) {
    try {
      await reset.mutateAsync(data);
      pushToast({ variant: 'success', title: t('resetSuccess') });
      router.replace('/portal/login');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setInvalidToken(true);
          return;
        }
        if (err.status === 422 && err.errors) {
          for (const [field, messages] of Object.entries(err.errors)) {
            if (Array.isArray(messages) && messages.length > 0) {
              setError(field as keyof ResetPasswordDto, {
                type: 'server',
                message: messages[0],
              });
            }
          }
          return;
        }
        pushToast({ variant: 'error', title: err.message });
        return;
      }
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('invalidToken'),
      });
    }
  }

  if (invalidToken) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-destructive">{t('invalidToken')}</p>
        <Link
          href="/portal/forgot-password"
          className="inline-block text-sm font-medium text-primary hover:underline"
        >
          {t('requestNewLink')}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <input type="hidden" {...register('token')} />

      <div className="space-y-1.5">
        <Label htmlFor="password">{t('newPassword')}</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            autoFocus
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            className="min-h-11 pe-11"
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            className={cn(
              'absolute inset-y-0 end-0 inline-flex h-11 w-11 items-center justify-center',
              'text-muted-foreground hover:text-foreground transition-colors'
            )}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {errors.password && (
          <p id="password-error" className="text-xs text-destructive">
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="passwordConfirmation">{t('confirmPassword')}</Label>
        <Input
          id="passwordConfirmation"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          aria-invalid={!!errors.passwordConfirmation}
          aria-describedby={
            errors.passwordConfirmation ? 'passwordConfirmation-error' : undefined
          }
          className="min-h-11"
          {...register('passwordConfirmation')}
        />
        {errors.passwordConfirmation && (
          <p id="passwordConfirmation-error" className="text-xs text-destructive">
            {errors.passwordConfirmation.message}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full min-h-11" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {isSubmitting ? t('resetting') : t('resetPassword')}
      </Button>
    </form>
  );
}
