import type { UserStatus } from './user-status';

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  /**
   * RBAC permission keys this admin has (e.g. `'attendance.view'`,
   * `'work-plans.create'`). Optional because M02/M03 don't yet populate it on
   * `/auth/me`; consumers should treat `undefined` as "permission information
   * not available — backend remains the enforcement layer". Once the M02/M03
   * follow-up ships, this becomes the canonical source for UI gating via
   * `usePermission()`.
   */
  permissions?: string[];
}

export interface AdminListItem {
  id: string;
  name: string;
  email: string;
}

export interface EmployeeProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  status: UserStatus;
  avatarUrl?: string | null;
  department?: { id: string; name: string } | null;
  position?: { id: string; name: string } | null;
}
