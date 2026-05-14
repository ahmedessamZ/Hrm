'use client';

import { useTranslations } from 'next-intl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogoUpload } from './LogoUpload';
import { ColorPicker } from './ColorPicker';

interface Props {
  disabled?: boolean;
}

export function BrandingSection({ disabled }: Props) {
  const t = useTranslations('settings.branding');
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <LogoUpload disabled={disabled} />
        <ColorPicker disabled={disabled} />
      </CardContent>
    </Card>
  );
}
