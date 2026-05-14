'use client';

import { useTranslations } from 'next-intl';
import { CheckCircle, FileText, LogIn, LogOut, XCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { usePortalToday } from '@/lib/hooks/portal/usePortalAttendance';
import { usePortalMyRequests } from '@/lib/hooks/portal/usePortalLeaves';
import { cn } from '@/lib/utils';

type EventType =
  | 'checkedIn'
  | 'checkedOut'
  | 'requestSubmitted'
  | 'requestApproved'
  | 'requestRejected';

interface ActivityEvent {
  type: EventType;
  time: string;
}

type RelativeTimeKey =
  | { key: 'recentActivity.justNow'; values?: undefined }
  | { key: 'recentActivity.minutesAgo'; values: { count: number } }
  | { key: 'recentActivity.hoursAgo'; values: { count: number } }
  | { key: 'recentActivity.daysAgo'; values: { count: number } };

function getRelativeTime(isoOrHHMMSS: string, now: Date): RelativeTimeKey {
  let date: Date;

  if (isoOrHHMMSS.includes(':') && !isoOrHHMMSS.includes('T')) {
    const [hours, minutes, seconds] = isoOrHHMMSS.split(':').map(Number);
    date = new Date(now);
    date.setHours(hours ?? 0, minutes ?? 0, seconds ?? 0, 0);
  } else {
    date = new Date(isoOrHHMMSS);
  }

  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return { key: 'recentActivity.justNow' };
  if (diffMinutes < 60) return { key: 'recentActivity.minutesAgo', values: { count: diffMinutes } };
  if (diffHours < 24) return { key: 'recentActivity.hoursAgo', values: { count: diffHours } };
  return { key: 'recentActivity.daysAgo', values: { count: diffDays } };
}

const iconConfig: Record<
  EventType,
  { icon: React.ElementType; className: string }
> = {
  checkedIn: { icon: LogIn, className: 'text-green-500' },
  checkedOut: { icon: LogOut, className: 'text-red-500' },
  requestSubmitted: { icon: FileText, className: 'text-blue-500' },
  requestApproved: { icon: CheckCircle, className: 'text-green-500' },
  requestRejected: { icon: XCircle, className: 'text-red-500' },
};

export function RecentActivity() {
  const t = useTranslations('portalHome');
  const { data: todayData } = usePortalToday();
  const { data: requestsData } = usePortalMyRequests({ per_page: 5 });

  const now = new Date();
  const events: ActivityEvent[] = [];

  const today = todayData?.data;
  if (today?.check_in_time) {
    events.push({ type: 'checkedIn', time: today.check_in_time });
  }
  if (today?.check_out_time) {
    events.push({ type: 'checkedOut', time: today.check_out_time });
  }

  const requests = requestsData?.data ?? [];
  for (const request of requests) {
    let type: EventType;
    if (request.status === 'approved') {
      type = 'requestApproved';
    } else if (request.status === 'rejected') {
      type = 'requestRejected';
    } else {
      type = 'requestSubmitted';
    }
    events.push({ type, time: request.created_at });
  }

  // Sort descending by time, take first 5
  const sorted = events
    .slice()
    .sort((a, b) => {
      const getMs = (time: string) => {
        if (time.includes(':') && !time.includes('T')) {
          const [h, m, s] = time.split(':').map(Number);
          const d = new Date(now);
          d.setHours(h ?? 0, m ?? 0, s ?? 0, 0);
          return d.getTime();
        }
        return new Date(time).getTime();
      };
      return getMs(b.time) - getMs(a.time);
    })
    .slice(0, 5);

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t('recentActivity.title')}</h2>
        <Link
          href="/portal/attendance"
          className="text-xs text-primary hover:underline"
        >
          {t('recentActivity.viewAll')}
        </Link>
      </div>

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground py-2">
          {t('recentActivity.noActivity')}
        </p>
      ) : (
        <ul className="space-y-3">
          {sorted.map((event) => {
            const { icon: Icon, className } = iconConfig[event.type];
            const { key, values } = getRelativeTime(event.time, now);
            return (
              <li key={`${event.type}-${event.time}`} className="flex items-center gap-3">
                <Icon
                  className={cn('h-4 w-4 flex-shrink-0', className)}
                  aria-hidden="true"
                />
                <span className="flex-1 text-sm">
                  {t(`recentActivity.${event.type}`)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {values ? t(key, values) : t(key)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
