'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { UpdateProfileSchema, ChangePasswordSchema } from '@hrm/dto';
import type { UpdateProfileDto, ChangePasswordDto } from '@hrm/dto';
import { usePortalAuthStore } from '@/stores/portalAuth';
import { usePortalProfile, usePortalUpdateProfile, usePortalChangePassword } from '@/lib/hooks/portal/usePortalProfile';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/date';
import { AvatarUpload } from './AvatarUpload';

function ReadOnlyField({ label, value }: { label: string; value: string | null | undefined }) {
  const t = useTranslations('portalProfile');
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm">{value || t('notSet')}</p>
    </div>
  );
}

export function PortalProfileForm() {
  const t = useTranslations('portalProfile');
  const tCommon = useTranslations('common');
  const tAuth = useTranslations('portal.auth');
  const locale = useLocale();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwdSuccess, setPwdSuccess] = useState(false);
  const pushToast = useUIStore((s) => s.pushToast);
  const employee = usePortalAuthStore((s) => s.employee);
  const { data: profileData, isLoading } = usePortalProfile();
  const profile = profileData?.data;

  const updateProfile = usePortalUpdateProfile();
  const changePassword = usePortalChangePassword();

  const {
    register: regProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    formState: { errors: profileErrors },
  } = useForm<UpdateProfileDto>({
    resolver: zodResolver(UpdateProfileSchema),
  });

  const {
    register: regPwd,
    handleSubmit: handlePwdSubmit,
    reset: resetPwd,
    setError: setPwdError,
    formState: { errors: pwdErrors },
  } = useForm<ChangePasswordDto>({
    resolver: zodResolver(ChangePasswordSchema),
  });

  useEffect(() => {
    if (profile) {
      resetProfile({
        phone: profile.phone ?? undefined,
        personal_email: profile.personal_email ?? undefined,
        address: profile.address ?? undefined,
        emergency_contact_name: profile.emergency_contact_name ?? undefined,
        emergency_contact_phone: profile.emergency_contact_phone ?? undefined,
      });
    }
  }, [profile, resetProfile]);

  async function onSaveProfile(dto: UpdateProfileDto) {
    try {
      await updateProfile.mutateAsync(dto);
      pushToast({ variant: 'success', title: t('saveSuccess') });
    } catch {
      pushToast({ variant: 'error', title: t('saveError') });
    }
  }

  async function onChangePassword(dto: ChangePasswordDto) {
    setPwdSuccess(false);
    try {
      await changePassword.mutateAsync(dto);
      resetPwd();
      setPwdSuccess(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setPwdError('current_password', { message: err.message });
      } else {
        pushToast({ variant: 'error', title: t('password.error') });
      }
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="text-xl font-semibold">{t('title')}</h1>

      {/* Avatar */}
      <div className="flex justify-center">
        <AvatarUpload
          name={employee?.name ?? ''}
          avatarUrl={profile?.avatar?.url ?? employee?.avatarUrl}
        />
      </div>

      {/* Work info (read-only) */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t('workInfo')}
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <ReadOnlyField label={t('name')} value={profile?.name ?? employee?.name} />
          <ReadOnlyField label={t('email')} value={profile?.email ?? employee?.email} />
          <ReadOnlyField label={t('department')} value={profile?.department?.name ?? employee?.department?.name} />
          <ReadOnlyField label={t('position')} value={profile?.position?.name ?? employee?.position?.name} />
          {profile?.level && (
            <ReadOnlyField label={t('level')} value={profile.level} />
          )}
          {profile?.company_date_of_joining && (
            <ReadOnlyField label={t('joinDate')} value={formatDate(profile.company_date_of_joining, locale)} />
          )}
        </div>
      </section>

      {/* Personal info (editable) */}
      <form
        onSubmit={handleProfileSubmit(onSaveProfile)}
        className="rounded-xl border border-border bg-card p-4 space-y-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t('personalInfo')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="phone">{t('phone')}</Label>
            <Input id="phone" {...regProfile('phone')} />
            {profileErrors.phone && (
              <p className="text-xs text-destructive">{profileErrors.phone.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="personal_email">{t('personalEmail')}</Label>
            <Input id="personal_email" type="email" {...regProfile('personal_email')} />
            {profileErrors.personal_email && (
              <p className="text-xs text-destructive">{profileErrors.personal_email.message}</p>
            )}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="address">{t('address')}</Label>
            <Input id="address" {...regProfile('address')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="emergency_contact_name">{t('emergencyContact')}</Label>
            <Input id="emergency_contact_name" {...regProfile('emergency_contact_name')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="emergency_contact_phone">{t('emergencyPhone')}</Label>
            <Input id="emergency_contact_phone" {...regProfile('emergency_contact_phone')} />
          </div>
        </div>
        <Button type="submit" disabled={updateProfile.isPending} size="sm">
          {updateProfile.isPending ? t('saving') : t('saveChanges')}
        </Button>
      </form>

      {/* Change password */}
      <form
        onSubmit={handlePwdSubmit(onChangePassword)}
        className="rounded-xl border border-border bg-card p-4 space-y-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t('password.sectionTitle')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="current_password">{t('password.currentPassword')}</Label>
            <div className="relative">
              <Input
                id="current_password"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                {...regPwd('current_password')}
              />
              <button
                type="button"
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground min-h-11 flex items-center"
                onClick={() => setShowCurrent((p) => !p)}
                aria-label={showCurrent ? tAuth('hidePassword') : tAuth('showPassword')}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {pwdErrors.current_password && (
              <p className="text-xs text-destructive">{pwdErrors.current_password.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new_password">{t('password.newPassword')}</Label>
            <div className="relative">
              <Input
                id="new_password"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                {...regPwd('new_password')}
              />
              <button
                type="button"
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground min-h-11 flex items-center"
                onClick={() => setShowNew((p) => !p)}
                aria-label={showNew ? tAuth('hidePassword') : tAuth('showPassword')}
              >
                {showNew ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {pwdErrors.new_password && (
              <p className="text-xs text-destructive">{pwdErrors.new_password.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new_password_confirmation">{t('password.confirmPassword')}</Label>
            <div className="relative">
              <Input
                id="new_password_confirmation"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                {...regPwd('new_password_confirmation')}
              />
              <button
                type="button"
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground min-h-11 flex items-center"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? tAuth('hidePassword') : tAuth('showPassword')}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {pwdErrors.new_password_confirmation && (
              <p className="text-xs text-destructive">{pwdErrors.new_password_confirmation.message}</p>
            )}
          </div>
        </div>
        {pwdSuccess && (
          <p className="text-sm text-green-600 dark:text-green-400">{t('password.successMessage')}</p>
        )}
        <Button type="submit" variant="outline" size="sm" disabled={changePassword.isPending}>
          {changePassword.isPending ? t('password.saving') : t('password.save')}
        </Button>
      </form>
    </div>
  );
}
