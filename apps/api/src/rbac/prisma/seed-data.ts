import { PERMISSIONS } from '../constants/permissions';
import { ROLES } from '../constants/roles';

export interface PermissionSeedItem {
  key: string;
  displayName: string;
  group: string;
}

export interface RoleSeedItem {
  name: string;
  displayName: string;
  description: string;
  target: string;
  isSystem: boolean;
}

export const DEFAULT_PERMISSIONS: PermissionSeedItem[] = [
  // Employees
  { key: PERMISSIONS.EMPLOYEES_VIEW,   displayName: 'View Employees',   group: 'employees' },
  { key: PERMISSIONS.EMPLOYEES_CREATE, displayName: 'Create Employees', group: 'employees' },
  { key: PERMISSIONS.EMPLOYEES_UPDATE, displayName: 'Update Employees', group: 'employees' },
  { key: PERMISSIONS.EMPLOYEES_DELETE, displayName: 'Delete Employees', group: 'employees' },
  { key: PERMISSIONS.EMPLOYEES_IMPORT, displayName: 'Import Employees', group: 'employees' },

  // Departments
  { key: PERMISSIONS.DEPARTMENTS_VIEW,   displayName: 'View Departments',   group: 'departments' },
  { key: PERMISSIONS.DEPARTMENTS_CREATE, displayName: 'Create Departments', group: 'departments' },
  { key: PERMISSIONS.DEPARTMENTS_UPDATE, displayName: 'Update Departments', group: 'departments' },
  { key: PERMISSIONS.DEPARTMENTS_DELETE, displayName: 'Delete Departments', group: 'departments' },

  // Positions
  { key: PERMISSIONS.POSITIONS_VIEW,   displayName: 'View Positions',   group: 'positions' },
  { key: PERMISSIONS.POSITIONS_CREATE, displayName: 'Create Positions', group: 'positions' },
  { key: PERMISSIONS.POSITIONS_UPDATE, displayName: 'Update Positions', group: 'positions' },
  { key: PERMISSIONS.POSITIONS_DELETE, displayName: 'Delete Positions', group: 'positions' },

  // Attendance
  { key: PERMISSIONS.ATTENDANCE_VIEW,         displayName: 'View Attendance',        group: 'attendance' },
  { key: PERMISSIONS.ATTENDANCE_CREATE,       displayName: 'Create Attendance',      group: 'attendance' },
  { key: PERMISSIONS.ATTENDANCE_UPDATE,       displayName: 'Update Attendance',      group: 'attendance' },
  { key: PERMISSIONS.ATTENDANCE_DELETE,       displayName: 'Delete Attendance',      group: 'attendance' },
  { key: PERMISSIONS.ATTENDANCE_VIEW_REPORTS, displayName: 'View Attendance Reports',group: 'attendance' },

  // Leave
  { key: PERMISSIONS.LEAVE_VIEW,         displayName: 'View Leave',         group: 'leave' },
  { key: PERMISSIONS.LEAVE_APPROVE,      displayName: 'Approve Leave',      group: 'leave' },
  { key: PERMISSIONS.LEAVE_REJECT,       displayName: 'Reject Leave',       group: 'leave' },
  { key: PERMISSIONS.LEAVE_MANAGE_TYPES, displayName: 'Manage Leave Types', group: 'leave' },

  // Work Plans
  { key: PERMISSIONS.WORK_PLANS_VIEW,   displayName: 'View Work Plans',   group: 'work-plans' },
  { key: PERMISSIONS.WORK_PLANS_CREATE, displayName: 'Create Work Plans', group: 'work-plans' },
  { key: PERMISSIONS.WORK_PLANS_UPDATE, displayName: 'Update Work Plans', group: 'work-plans' },
  { key: PERMISSIONS.WORK_PLANS_DELETE, displayName: 'Delete Work Plans', group: 'work-plans' },
  { key: PERMISSIONS.WORK_PLANS_ASSIGN, displayName: 'Assign Work Plans', group: 'work-plans' },

  // Holidays
  { key: PERMISSIONS.HOLIDAYS_VIEW,   displayName: 'View Holidays',   group: 'holidays' },
  { key: PERMISSIONS.HOLIDAYS_CREATE, displayName: 'Create Holidays', group: 'holidays' },
  { key: PERMISSIONS.HOLIDAYS_UPDATE, displayName: 'Update Holidays', group: 'holidays' },
  { key: PERMISSIONS.HOLIDAYS_DELETE, displayName: 'Delete Holidays', group: 'holidays' },

  // Recruitment
  { key: PERMISSIONS.RECRUITMENT_VIEW,            displayName: 'View Recruitment',            group: 'recruitment' },
  { key: PERMISSIONS.RECRUITMENT_CREATE,          displayName: 'Create Recruitment',          group: 'recruitment' },
  { key: PERMISSIONS.RECRUITMENT_UPDATE,          displayName: 'Update Recruitment',          group: 'recruitment' },
  { key: PERMISSIONS.RECRUITMENT_DELETE,          displayName: 'Delete Recruitment',          group: 'recruitment' },
  { key: PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE, displayName: 'Manage Recruitment Pipeline', group: 'recruitment' },

  // Assets
  { key: PERMISSIONS.ASSETS_VIEW,   displayName: 'View Assets',   group: 'assets' },
  { key: PERMISSIONS.ASSETS_CREATE, displayName: 'Create Assets', group: 'assets' },
  { key: PERMISSIONS.ASSETS_UPDATE, displayName: 'Update Assets', group: 'assets' },
  { key: PERMISSIONS.ASSETS_DELETE, displayName: 'Delete Assets', group: 'assets' },
  { key: PERMISSIONS.ASSETS_ASSIGN, displayName: 'Assign Assets', group: 'assets' },

  // Documents
  { key: PERMISSIONS.DOCUMENTS_VIEW,   displayName: 'View Documents',   group: 'documents' },
  { key: PERMISSIONS.DOCUMENTS_CREATE, displayName: 'Create Documents', group: 'documents' },
  { key: PERMISSIONS.DOCUMENTS_UPDATE, displayName: 'Update Documents', group: 'documents' },
  { key: PERMISSIONS.DOCUMENTS_DELETE, displayName: 'Delete Documents', group: 'documents' },

  // Medical Records
  { key: PERMISSIONS.MEDICAL_RECORDS_VIEW,   displayName: 'View Medical Records',   group: 'medical-records' },
  { key: PERMISSIONS.MEDICAL_RECORDS_CREATE, displayName: 'Create Medical Records', group: 'medical-records' },
  { key: PERMISSIONS.MEDICAL_RECORDS_UPDATE, displayName: 'Update Medical Records', group: 'medical-records' },
  { key: PERMISSIONS.MEDICAL_RECORDS_DELETE, displayName: 'Delete Medical Records', group: 'medical-records' },

  // QR Codes
  { key: PERMISSIONS.QR_CODES_VIEW,       displayName: 'View QR Codes',       group: 'qr-codes' },
  { key: PERMISSIONS.QR_CODES_GENERATE,   displayName: 'Generate QR Codes',   group: 'qr-codes' },
  { key: PERMISSIONS.QR_CODES_DEACTIVATE, displayName: 'Deactivate QR Codes', group: 'qr-codes' },

  // Notifications
  { key: PERMISSIONS.NOTIFICATIONS_VIEW,   displayName: 'View Notifications',   group: 'notifications' },
  { key: PERMISSIONS.NOTIFICATIONS_SEND,   displayName: 'Send Notifications',   group: 'notifications' },
  { key: PERMISSIONS.NOTIFICATIONS_MANAGE, displayName: 'Manage Notifications', group: 'notifications' },

  // Settings
  { key: PERMISSIONS.SETTINGS_VIEW,   displayName: 'View Settings',   group: 'settings' },
  { key: PERMISSIONS.SETTINGS_UPDATE, displayName: 'Update Settings', group: 'settings' },

  // Reports
  { key: PERMISSIONS.REPORTS_VIEW,   displayName: 'View Reports',   group: 'reports' },
  { key: PERMISSIONS.REPORTS_EXPORT, displayName: 'Export Reports', group: 'reports' },

  // Roles
  { key: PERMISSIONS.ROLES_VIEW,   displayName: 'View Roles',   group: 'roles' },
  { key: PERMISSIONS.ROLES_CREATE, displayName: 'Create Roles', group: 'roles' },
  { key: PERMISSIONS.ROLES_UPDATE, displayName: 'Update Roles', group: 'roles' },
  { key: PERMISSIONS.ROLES_DELETE, displayName: 'Delete Roles', group: 'roles' },

  // Azure AD (2)
  { key: PERMISSIONS.AZURE_USERS_VIEW,   displayName: 'View Azure Users',   group: 'azure-ad' },
  { key: PERMISSIONS.AZURE_USERS_MANAGE, displayName: 'Manage Azure Users', group: 'azure-ad' },
];

export const DEFAULT_ROLES: RoleSeedItem[] = [
  {
    name:        ROLES.SUPER_ADMIN,
    displayName: 'Super Admin',
    description: 'Unrestricted access — bypasses every permission and role guard',
    target:      'admin',
    isSystem:    true,
  },
  {
    name:        ROLES.HR_MANAGER,
    displayName: 'HR Manager',
    description: 'Full access to all HR admin permissions',
    target:      'admin',
    isSystem:    true,
  },
  {
    name:        ROLES.HR_STAFF,
    displayName: 'HR Staff',
    description: 'Day-to-day HR operations (no settings/roles)',
    target:      'admin',
    isSystem:    true,
  },
  {
    name:        ROLES.RECRUITER,
    displayName: 'Recruiter',
    description: 'Recruitment module only',
    target:      'admin',
    isSystem:    true,
  },
  {
    name:        ROLES.DEPARTMENT_MANAGER,
    displayName: 'Department Manager',
    description: 'View own department, approve own dept requests',
    target:      'employee',
    isSystem:    true,
  },
  {
    name:        ROLES.TEAM_LEAD,
    displayName: 'Team Lead',
    description: 'View own team, approve own team requests',
    target:      'employee',
    isSystem:    true,
  },
  {
    name:        ROLES.EMPLOYEE,
    displayName: 'Employee',
    description: 'Self-service only (portal access)',
    target:      'employee',
    isSystem:    true,
  },
];

// Maps role slug → array of permission keys assigned to that role.
// `super_admin` is intentionally NOT mapped here — the guard bypass makes
// individual permission rows unnecessary, and keeping the row set empty
// prevents drift if new permissions are added later.
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS), // ALL permissions — used by /auth/me to populate the user's `permissions` array for UI gating

  [ROLES.HR_MANAGER]: Object.values(PERMISSIONS), // ALL 59 permissions

  [ROLES.HR_STAFF]: [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.EMPLOYEES_CREATE,
    PERMISSIONS.EMPLOYEES_UPDATE,
    PERMISSIONS.DEPARTMENTS_VIEW,
    PERMISSIONS.POSITIONS_VIEW,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_UPDATE,
    PERMISSIONS.LEAVE_VIEW,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.LEAVE_REJECT,
    PERMISSIONS.WORK_PLANS_VIEW,
    PERMISSIONS.HOLIDAYS_VIEW,
    PERMISSIONS.RECRUITMENT_VIEW,
    PERMISSIONS.ASSETS_VIEW,
    PERMISSIONS.ASSETS_CREATE,
    PERMISSIONS.ASSETS_UPDATE,
    PERMISSIONS.ASSETS_ASSIGN,
    PERMISSIONS.DOCUMENTS_VIEW,
    PERMISSIONS.DOCUMENTS_CREATE,
    PERMISSIONS.DOCUMENTS_UPDATE,
    PERMISSIONS.MEDICAL_RECORDS_VIEW,
    PERMISSIONS.MEDICAL_RECORDS_CREATE,
    PERMISSIONS.MEDICAL_RECORDS_UPDATE,
    PERMISSIONS.NOTIFICATIONS_VIEW,
    PERMISSIONS.REPORTS_VIEW,
  ],

  [ROLES.RECRUITER]: [
    PERMISSIONS.RECRUITMENT_VIEW,
    PERMISSIONS.RECRUITMENT_CREATE,
    PERMISSIONS.RECRUITMENT_UPDATE,
    PERMISSIONS.RECRUITMENT_DELETE,
    PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE,
  ],

  [ROLES.DEPARTMENT_MANAGER]: [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.DEPARTMENTS_VIEW,
    PERMISSIONS.POSITIONS_VIEW,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.LEAVE_VIEW,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.WORK_PLANS_VIEW,
    PERMISSIONS.HOLIDAYS_VIEW,
    PERMISSIONS.ASSETS_VIEW,
    PERMISSIONS.DOCUMENTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
    PERMISSIONS.REPORTS_VIEW,
  ],

  [ROLES.TEAM_LEAD]: [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.DEPARTMENTS_VIEW,
    PERMISSIONS.POSITIONS_VIEW,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.LEAVE_VIEW,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.WORK_PLANS_VIEW,
    PERMISSIONS.HOLIDAYS_VIEW,
    PERMISSIONS.ASSETS_VIEW,
    PERMISSIONS.DOCUMENTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],

  [ROLES.EMPLOYEE]: [], // No permissions — portal access handled separately
};
