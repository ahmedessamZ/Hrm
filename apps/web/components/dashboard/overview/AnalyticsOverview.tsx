'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

interface Props {
  children: React.ReactNode;
}

/**
 * Wraps the dashboard overview server components and triggers `router.refresh()`
 * every 5 minutes while the tab is visible — re-runs the page RSC + its
 * `/admin/analytics/overview` fetch so the children render with fresh data.
 * Pauses while the tab is hidden; resumes on visibility change.
 */
export function AnalyticsOverview({ children }: Props) {
  const router = useRouter();

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let lastRefreshedAt = Date.now();

    const start = () => {
      if (intervalId !== null) return;
      intervalId = setInterval(() => {
        if (document.visibilityState === 'visible') {
          router.refresh();
          lastRefreshedAt = Date.now();
        }
      }, REFRESH_INTERVAL_MS);
    };

    const stop = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        // If the tab was hidden for longer than the refetch interval,
        // refresh immediately to catch up.
        if (Date.now() - lastRefreshedAt >= REFRESH_INTERVAL_MS) {
          router.refresh();
          lastRefreshedAt = Date.now();
        }
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [router]);

  return <>{children}</>;
}
