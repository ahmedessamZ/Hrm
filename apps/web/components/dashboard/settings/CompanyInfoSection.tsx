'use client';

import { useFormContext } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { SettingsFormValues } from './SettingsForm.schemas';

interface Props {
  disabled?: boolean;
}

export function CompanyInfoSection({ disabled }: Props) {
  const t = useTranslations('settings.companyInfo');
  const {
    register,
    formState: { errors },
  } = useFormContext<SettingsFormValues>();

  const error = errors.company_name?.message;
  const errorText = typeof error === 'string' && error.startsWith('i18n:')
    ? t(error.slice('i18n:settings.companyInfo.'.length))
    : error;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="company_name">{t('companyName')}</Label>
          <Input
            id="company_name"
            disabled={disabled}
            aria-invalid={errorText ? true : undefined}
            {...register('company_name')}
          />
          {errorText && (
            <p className="text-destructive text-sm" role="alert">
              {errorText}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
