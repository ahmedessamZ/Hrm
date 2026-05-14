'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  portalCheckIn,
  portalCheckOut,
  portalGetDashboard,
  portalGetDuration,
  portalGetStats,
  portalGetToday,
  portalListAttendance,
  portalQrCheckIn,
} from '@/lib/api/portal/attendance';

export function usePortalDashboard() {
  return useQuery({
    queryKey: ['portal', 'dashboard'],
    queryFn: portalGetDashboard,
    staleTime: 60_000,
  });
}

export function usePortalToday() {
  return useQuery({
    queryKey: ['portal', 'attendance', 'today'],
    queryFn: portalGetToday,
    refetchInterval: 60_000, // sync with server every minute
    staleTime: 30_000,
  });
}

const POLL_FAIL_THRESHOLD = 3;

export function usePortalDuration() {
  const [failCount, setFailCount] = useState(0);
  const [lastSuccessAt, setLastSuccessAt] = useState<Date | null>(null);
  const pollingActive = failCount < POLL_FAIL_THRESHOLD;

  const query = useQuery({
    queryKey: ['portal', 'attendance', 'duration'],
    queryFn: portalGetDuration,
    refetchInterval: pollingActive ? 60_000 : false,
    staleTime: 10_000,
    // Retry disabled so each individual poll failure counts immediately
    retry: false,
  });

  // Track new successes — dataUpdatedAt changes each time fresh data arrives
  useEffect(() => {
    if (query.dataUpdatedAt > 0) {
      setFailCount(0);
      setLastSuccessAt(new Date(query.dataUpdatedAt));
    }
  }, [query.dataUpdatedAt]);

  // Track new errors — errorUpdatedAt changes each time a new error is stored
  useEffect(() => {
    if (query.errorUpdatedAt > 0) {
      setFailCount((c) => c + 1);
    }
  }, [query.errorUpdatedAt]);

  function resumePolling() {
    setFailCount(0);
  }

  return { ...query, pollingActive, lastSuccessAt, resumePolling };
}

export function usePortalStats(month?: string) {
  return useQuery({
    queryKey: ['portal', 'attendance', 'stats', month],
    queryFn: () => portalGetStats(month),
  });
}

export function usePortalAttendanceList(params?: {
  page?: number;
  per_page?: number;
  is_late?: boolean;
  date_from?: string;
  date_to?: string;
}) {
  return useQuery({
    queryKey: ['portal', 'attendance', 'list', params],
    queryFn: () => portalListAttendance(params),
  });
}

export function usePortalCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portalCheckIn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'attendance'] });
    },
  });
}

export function usePortalCheckOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portalCheckOut,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'attendance'] });
    },
  });
}

export function usePortalQrCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => portalQrCheckIn(code),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'attendance'] });
    },
  });
}
