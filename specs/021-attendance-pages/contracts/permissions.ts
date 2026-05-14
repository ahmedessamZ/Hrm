/**
 * Phase 1 contract — permission keys M21 consumes from M03 RBAC.
 *
 * These string constants mirror `apps/api/src/rbac/constants/permissions.ts`.
 * The frontend does NOT import API server code — these strings are the
 * stable wire-level keys that flow through `AdminProfile.permissions[]`.
 *
 * The actual implementation in `apps/web/lib/hooks/usePermission.ts` will
 * either redeclare this constant or import it from `@hrm/types` if/when
 * M03 publishes the keys to the shared package. For now, M21 declares them
 * locally to avoid an out-of-scope edit to `@hrm/types`.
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

// ─── Permission helper (signature only) ───────────────────────────────────

/**
 * Implementation lives in apps/web/lib/hooks/usePermission.ts.
 *
 *   const { can, has } = usePermission();
 *   {can('attendance.create') && <Button>Manual Entry</Button>}
 *   {has('attendance.update', 'attendance.delete') && <RowActions />}
 */
export interface PermissionHelpers {
  can: (key: string) => boolean;
  /** Returns true if the user has at least one of the given permissions. */
  has: (...keys: string[]) => boolean;
}
