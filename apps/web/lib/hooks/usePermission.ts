'use client';

import { useAuthStore } from '@/stores/auth';

/**
 * Permission helper for the HR Dashboard.
 *
 * Reads `permissions` from `useAuthStore.user`. Returns `{ can, has }` helpers.
 *
 * NOTE — fallback behavior (M21 plan-time follow-up):
 *   M02's `AdminProfile` does NOT currently surface a `permissions: string[]` field on
 *   `/auth/admin/me`. Until a focused M02/M03 follow-up adds it, `user.permissions` is `undefined`
 *   and these helpers fall back to **permissive defaults** (return `true` for every key).
 *   The backend remains the authoritative enforcement layer — gated UI may still render,
 *   but unauthorized API calls 403 and surface via the global toast pipeline.
 *
 *   When the follow-up ships and the auth store starts holding a real `permissions` array,
 *   these helpers begin gating UI without any callsite changes.
 */
export function usePermission() {
  const permissions = useAuthStore((s) => s.user?.permissions);

  const can = (key: string): boolean => {
    if (!permissions) return true; // permissive fallback — see note above
    return permissions.includes(key);
  };

  const has = (...keys: string[]): boolean => {
    if (!permissions) return true;
    return keys.some((k) => permissions.includes(k));
  };

  return { can, has, permissions: permissions ?? null };
}

/**
 * Permission constants M21 consumes. Mirrors `apps/api/src/rbac/constants/permissions.ts`.
 * Frontend never imports server code; these strings are the wire-level keys.
 */
export const M21_PERMISSIONS = {
  ATTENDANCE_VIEW:         'attendance.view',
  ATTENDANCE_VIEW_REPORTS: 'attendance.view-reports',
  ATTENDANCE_CREATE:       'attendance.create',
  ATTENDANCE_UPDATE:       'attendance.update',
  ATTENDANCE_DELETE:       'attendance.delete',

  WORK_PLANS_VIEW:    'work-plans.view',
  WORK_PLANS_CREATE:  'work-plans.create',
  WORK_PLANS_UPDATE:  'work-plans.update',
  WORK_PLANS_DELETE:  'work-plans.delete',
  WORK_PLANS_ASSIGN:  'work-plans.assign',
} as const;

export type M21Permission =
  (typeof M21_PERMISSIONS)[keyof typeof M21_PERMISSIONS];
