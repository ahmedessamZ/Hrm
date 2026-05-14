// Shared Zod validation schemas — populated by each module.
// Schemas are used for both backend pipe validation and frontend form validation.
export * from './auth/index'; // M02

// M04 — Employee schemas (flat exports for ts-jest compatibility)
export * from './employee/create-employee.schema';
export * from './employee/update-employee.schema';
export * from './employee/update-profile.schema';
export * from './employee/change-password.schema';
export * from './employee/employee-query.schema';
export * from './employee/import-employees.schema';

// M05 — Department schemas
export * from './department/create-department.schema';
export * from './department/update-department.schema';
export * from './department/department-query.schema';

// M05 — Position schemas
export * from './position/create-position.schema';
export * from './position/update-position.schema';
export * from './position/position-query.schema';

// M10 — Asset schemas
export * from './asset/create-asset.schema';
export * from './asset/update-asset.schema';
export * from './asset/query-asset.schema';
export * from './asset/assign-asset.schema';

// M06 — Attendance & Work Plan schemas
export * from './attendance/create-attendance.schema';
export * from './attendance/update-attendance.schema';
export * from './attendance/attendance-query.schema';
export * from './attendance/employee-attendance-query.schema';
export * from './attendance/employee-stats-query.schema';
export * from './work-plan/create-work-plan.schema';
export * from './work-plan/update-work-plan.schema';
export * from './work-plan/work-plan-query.schema';
export * from './work-plan/assign-work-plan.schema';

// M07 — Leave & Request schemas
export * from './leave/index';

// M08 — Holiday schemas
export * from './holiday/index';

// M11 — Document schemas
export * from './document/create-folder.schema';
export * from './document/update-folder.schema';
export * from './document/folder-query.schema';
export * from './document/create-document.schema';
export * from './document/update-document.schema';
export * from './document/document-query.schema';
// M09 — Recruitment schemas
export * from './recruitment/index';

// M12 — Medical Insurance schemas
export * from './medical-record/create-medical-record.schema';
export * from './medical-record/update-medical-record.schema';
export * from './medical-record/query-medical-record.schema';

// M13 — Notification schemas
export * from './notification/index';

// M14 — Settings & Branding schemas
export * from './setting/index';

// M16 — QR Codes
export * from './qr-code/generate-qr-code.schema';
export * from './qr-code/qr-check-in.schema';
export * from './qr-code/query-qr-code.schema';

// M17 — Jira Integration schemas
export * from './jira/index';

// M033 — Azure AD Integration schemas
export * from './azure/index';
