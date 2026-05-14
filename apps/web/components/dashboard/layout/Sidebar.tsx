'use client';

import { usePathname } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePublicSettings } from '@/lib/hooks/dashboard/useSettings';
import { useSidebar } from './SidebarContext';
import { SidebarLink } from './SidebarLink';
import { NAV_GROUPS } from './nav-links';

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const { isCollapsed, toggle } = useSidebar();
  const pathname = usePathname();
  const t = useTranslations('nav');
  const { data: publicSettings } = usePublicSettings();
  const lightLogo = publicSettings?.logo_light_url ?? null;
  const companyName = publicSettings?.company_name ?? null;

  return (
    <aside
      className={cn(
        'flex flex-col border-e border-border bg-card transition-all duration-200',
        isCollapsed ? 'w-16' : 'w-60',
        className,
      )}
    >
      {/* Brand mark */}
      <div className={cn('flex h-16 shrink-0 items-center border-b border-border', isCollapsed ? 'justify-center px-3' : 'gap-3 px-4')}>
        {lightLogo ? (
          <img
            src={lightLogo}
            alt={companyName ?? 'HRM'}
            className="h-8 w-8 shrink-0 rounded-lg object-contain"
          />
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary font-bold text-sm text-primary-foreground">
            {(companyName?.[0] ?? 'H').toUpperCase()}
          </div>
        )}
        {!isCollapsed && (
          <span className="text-sm font-semibold tracking-wide text-foreground truncate">
            {companyName ?? (
              <>
                HRM<span className="text-primary">·</span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Nav groups */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4" aria-label={t('mainNav')}>
        {NAV_GROUPS.map(({ groupKey, links }) => (
          <div key={groupKey}>
            {!isCollapsed && (
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60 select-none">
                {t(`group.${groupKey}`)}
              </p>
            )}
            <div className="space-y-0.5">
              {links.map(({ key, href, icon }) => {
                const isActive =
                  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
                return (
                  <SidebarLink
                    key={key}
                    href={href}
                    icon={icon}
                    label={t(key)}
                    isCollapsed={isCollapsed}
                    isActive={isActive}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className={cn('border-t border-border p-2', isCollapsed && 'flex justify-center')}>
        <button
          onClick={toggle}
          aria-label={t(isCollapsed ? 'expand' : 'collapse')}
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground',
            'hover:bg-accent hover:text-accent-foreground transition-colors w-full',
            isCollapsed && 'justify-center',
          )}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('collapse')}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
