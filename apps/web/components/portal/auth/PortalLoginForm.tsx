'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { EmployeeLoginSchema, type EmployeeLoginDto } from '@hrm/dto';
import { Link, useRouter } from '@/i18n/navigation';
import { usePortalLogin } from '@/lib/hooks/portal/usePortalAuth';
import { ApiError } from '@/lib/api/client';
import { useUIStore } from '@/stores/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function PortalLoginForm() {
  const t = useTranslations('portal.auth');
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const [showPassword, setShowPassword] = useState(false);

  const login = usePortalLogin();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeLoginDto>({
    resolver: zodResolver(EmployeeLoginSchema),
  });

  async function onSubmit(data: EmployeeLoginDto) {
    try {
      await login.mutateAsync(data);
      router.push('/portal');
    } catch (err: unknown) {
      let title = t('invalidCredentials');
      if (err instanceof ApiError) {
        if (err.status === 403) title = t('accountSuspended');
        else if (err.status === 401) title = t('invalidCredentials');
        else if (err.message) title = err.message;
      }
      pushToast({ variant: 'error', title });
    }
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

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t('password')}</Label>
          <Link
            href="/portal/forgot-password"
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {t('forgotPassword')}
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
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

      <Button type="submit" className="w-full min-h-11" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {isSubmitting ? t('signingIn') : t('signIn')}
      </Button>
    </form>
  );
}
