export const ROLES = {
  /**
   * Bypass role: any admin with `super_admin` skips every `PermissionsGuard`
   * and `RolesGuard` check. Use sparingly — there should typically be a single
   * super-admin per deployment (the seeded `SEED_ADMIN_EMAIL` account).
   */
  SUPER_ADMIN:        'super_admin',
  HR_MANAGER:         'hr_manager',
  HR_STAFF:           'hr_staff',
  RECRUITER:          'recruiter',
  DEPARTMENT_MANAGER: 'department_manager',
  TEAM_LEAD:          'team_lead',
  EMPLOYEE:           'employee',
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];
