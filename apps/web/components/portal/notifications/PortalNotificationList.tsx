'use client';

import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/date';
import {
  usePortalNotifications,
  usePortalMarkRead,
  usePortalMarkAllRead,
} from '@/lib/hooks/portal/usePortalNotifications';

export function PortalNotificationList() {
  const t = useTranslations('portalNotifications');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { data, isLoading } = usePortalNotifications({ per_page: 50 });
  const notifications = data?.data ?? [];
  const markRead = usePortalMarkRead();
  const markAllRead = usePortalMarkAllRead();

  const hasUnread = notifications.some((n) => !n.is_read);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        {hasUnread && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
          >
            {t('markAllRead')}
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <Bell className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{t('noNotifications')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={cn(
                'rounded-xl border border-border bg-card p-4 transition-colors',
                !n.is_read && 'border-primary/20 bg-primary/5',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className={cn('text-sm', !n.is_read && 'font-semibold')}>{n.title}</p>
                  {n.body && (
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{n.body}</p>
                  )}
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {formatDateTime(n.created_at, locale)}
                  </p>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    className="shrink-0 h-2 w-2 rounded-full bg-primary mt-1.5"
                    onClick={() => markRead.mutate(n.id)}
                    aria-label={t('read')}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
