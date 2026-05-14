export const PERMISSIONS = {
  // Employees (5)
  EMPLOYEES_VIEW:   'employees.view',
  EMPLOYEES_CREATE: 'employees.create',
  EMPLOYEES_UPDATE: 'employees.update',
  EMPLOYEES_DELETE: 'employees.delete',
  EMPLOYEES_IMPORT: 'employees.import',

  // Departments (4)
  DEPARTMENTS_VIEW:   'departments.view',
  DEPARTMENTS_CREATE: 'departments.create',
  DEPARTMENTS_UPDATE: 'departments.update',
  DEPARTMENTS_DELETE: 'departments.delete',

  // Positions (4)
  POSITIONS_VIEW:   'positions.view',
  POSITIONS_CREATE: 'positions.create',
  POSITIONS_UPDATE: 'positions.update',
  POSITIONS_DELETE: 'positions.delete',

  // Attendance (5)
  ATTENDANCE_VIEW:         'attendance.view',
  ATTENDANCE_CREATE:       'attendance.create',
  ATTENDANCE_UPDATE:       'attendance.update',
  ATTENDANCE_DELETE:       'attendance.delete',
  ATTENDANCE_VIEW_REPORTS: 'attendance.view-reports',

  // Leave (4)
  LEAVE_VIEW:         'leave.view',
  LEAVE_APPROVE:      'leave.approve',
  LEAVE_REJECT:       'leave.reject',
  LEAVE_MANAGE_TYPES: 'leave.manage-types',

  // Work Plans (5)
  WORK_PLANS_VIEW:   'work-plans.view',
  WORK_PLANS_CREATE: 'work-plans.create',
  WORK_PLANS_UPDATE: 'work-plans.update',
  WORK_PLANS_DELETE: 'work-plans.delete',
  WORK_PLANS_ASSIGN: 'work-plans.assign',

  // Holidays (4)
  HOLIDAYS_VIEW:   'holidays.view',
  HOLIDAYS_CREATE: 'holidays.create',
  HOLIDAYS_UPDATE: 'holidays.update',
  HOLIDAYS_DELETE: 'holidays.delete',

  // Recruitment (5)
  RECRUITMENT_VIEW:            'recruitment.view',
  RECRUITMENT_CREATE:          'recruitment.create',
  RECRUITMENT_UPDATE:          'recruitment.update',
  RECRUITMENT_DELETE:          'recruitment.delete',
  RECRUITMENT_MANAGE_PIPELINE: 'recruitment.manage-pipeline',

  // Assets (5)
  ASSETS_VIEW:   'assets.view',
  ASSETS_CREATE: 'assets.create',
  ASSETS_UPDATE: 'assets.update',
  ASSETS_DELETE: 'assets.delete',
  ASSETS_ASSIGN: 'assets.assign',

  // Documents (4)
  DOCUMENTS_VIEW:   'documents.view',
  DOCUMENTS_CREATE: 'documents.create',
  DOCUMENTS_UPDATE: 'documents.update',
  DOCUMENTS_DELETE: 'documents.delete',

  // Medical Records (4)
  MEDICAL_RECORDS_VIEW:   'medical-records.view',
  MEDICAL_RECORDS_CREATE: 'medical-records.create',
  MEDICAL_RECORDS_UPDATE: 'medical-records.update',
  MEDICAL_RECORDS_DELETE: 'medical-records.delete',

  // QR Attendance (3)
  QR_CODES_VIEW:       'qr-codes.view',
  QR_CODES_GENERATE:   'qr-codes.generate',
  QR_CODES_DEACTIVATE: 'qr-codes.deactivate',

  // Notifications (3)
  NOTIFICATIONS_VIEW:   'notifications.view',
  NOTIFICATIONS_SEND:   'notifications.send',
  NOTIFICATIONS_MANAGE: 'notifications.manage',

  // Settings (2)
  SETTINGS_VIEW:   'settings.view',
  SETTINGS_UPDATE: 'settings.update',

  // Reports (2)
  REPORTS_VIEW:   'reports.view',
  REPORTS_EXPORT: 'reports.export',

  // Roles (4)
  ROLES_VIEW:   'roles.view',
  ROLES_CREATE: 'roles.create',
  ROLES_UPDATE: 'roles.update',
  ROLES_DELETE: 'roles.delete',

  // Azure AD (2)
  AZURE_USERS_VIEW:   'azure-users.view',
  AZURE_USERS_MANAGE: 'azure-users.manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
