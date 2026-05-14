'use client';

import { useTranslations, useLocale } from 'next-intl';
import { usePathname, Link } from '@/i18n/navigation';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import type { ComponentProps } from 'react';

type Href = ComponentProps<typeof Link>['href'];

function toTitleCase(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function BreadcrumbNav() {
  const pathname = usePathname();
  const t = useTranslations('breadcrumb');
  const locale = useLocale();

  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{t('home')}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={'/' as Href} />}>
            {t('home')}
          </BreadcrumbLink>
        </BreadcrumbItem>

        {segments.map((segment, index) => {
          const isLast = index === segments.length - 1;
          // Unknown segments (IDs, slugs): render raw in Arabic to avoid English fallback
          const label = t.has(segment)
            ? t(segment)
            : locale === 'ar'
              ? segment
              : toTitleCase(segment);
          const href = ('/' + segments.slice(0, index + 1).join('/')) as Href;

          return (
            <span key={`${index}-${segment}`} className="contents">
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link href={href} />}>
                    {label}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </span>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
