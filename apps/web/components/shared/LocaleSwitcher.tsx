'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

export function LocaleSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  // The `topNav.switchLanguage` key lives at the top of messages/{en,ar}.json and is
  // intentionally shared by both shells. If the portal ever needs a distinct label,
  // accept it as a prop rather than introducing a parallel namespace.
  const t = useTranslations('topNav');

  const nextLocale = locale === 'ar' ? 'en' : 'ar';

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => router.replace(pathname, { locale: nextLocale })}
      aria-label={t('switchLanguage')}
      className="font-medium"
    >
      {nextLocale === 'ar' ? 'AR' : 'EN'}
    </Button>
  );
}
