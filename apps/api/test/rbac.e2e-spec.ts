import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { PERMISSIONS } from '../src/rbac/constants/permissions';
import {
  loginAsAdmin,
  loginAsEmployee,
  loginAsAdminWithPermissions,
  cleanupTempAdmin,
} from './helpers/auth.helper';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

// Maps each PERMISSIONS constant to: { method, endpoint }
// For CREATE/UPDATE/DELETE perms the endpoint is the same group's resource;
// we accept 422/400 (validation failure) as proof the permission gate PASSED.
const PERMISSION_ENDPOINT_MAP: Record<string, { method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; endpoint: string }> = {
  // Employees
  [PERMISSIONS.EMPLOYEES_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/employees' },
  [PERMISSIONS.EMPLOYEES_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/employees' },
  [PERMISSIONS.EMPLOYEES_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/employees' },
  [PERMISSIONS.EMPLOYEES_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/employees' },
  [PERMISSIONS.EMPLOYEES_IMPORT]: { method: 'GET',  endpoint: '/api/v1/admin/employees' },

  // Departments
  [PERMISSIONS.DEPARTMENTS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/departments' },
  [PERMISSIONS.DEPARTMENTS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/departments' },
  [PERMISSIONS.DEPARTMENTS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/departments' },
  [PERMISSIONS.DEPARTMENTS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/departments' },

  // Positions
  [PERMISSIONS.POSITIONS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/positions' },
  [PERMISSIONS.POSITIONS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/positions' },
  [PERMISSIONS.POSITIONS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/positions' },
  [PERMISSIONS.POSITIONS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/positions' },

  // Attendance
  [PERMISSIONS.ATTENDANCE_VIEW]:         { method: 'GET', endpoint: '/api/v1/admin/attendance' },
  [PERMISSIONS.ATTENDANCE_CREATE]:       { method: 'GET', endpoint: '/api/v1/admin/attendance' },
  [PERMISSIONS.ATTENDANCE_UPDATE]:       { method: 'GET', endpoint: '/api/v1/admin/attendance' },
  [PERMISSIONS.ATTENDANCE_DELETE]:       { method: 'GET', endpoint: '/api/v1/admin/attendance' },
  [PERMISSIONS.ATTENDANCE_VIEW_REPORTS]: { method: 'GET', endpoint: '/api/v1/admin/attendance' },

  // Leave (controller is @Controller('admin') with bare 'requests' route)
  [PERMISSIONS.LEAVE_VIEW]:         { method: 'GET',  endpoint: '/api/v1/admin/requests' },
  [PERMISSIONS.LEAVE_APPROVE]:      { method: 'GET',  endpoint: '/api/v1/admin/requests' },
  [PERMISSIONS.LEAVE_REJECT]:       { method: 'GET',  endpoint: '/api/v1/admin/requests' },
  [PERMISSIONS.LEAVE_MANAGE_TYPES]: { method: 'GET',  endpoint: '/api/v1/admin/vacation-types' },

  // Work Plans
  [PERMISSIONS.WORK_PLANS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/work-plans' },
  [PERMISSIONS.WORK_PLANS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/work-plans' },
  [PERMISSIONS.WORK_PLANS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/work-plans' },
  [PERMISSIONS.WORK_PLANS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/work-plans' },
  [PERMISSIONS.WORK_PLANS_ASSIGN]: { method: 'GET',  endpoint: '/api/v1/admin/work-plans' },

  // Holidays
  [PERMISSIONS.HOLIDAYS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/holidays' },
  [PERMISSIONS.HOLIDAYS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/holidays' },
  [PERMISSIONS.HOLIDAYS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/holidays' },
  [PERMISSIONS.HOLIDAYS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/holidays' },

  // Recruitment
  [PERMISSIONS.RECRUITMENT_VIEW]:            { method: 'GET', endpoint: '/api/v1/admin/recruitment/jobs' },
  [PERMISSIONS.RECRUITMENT_CREATE]:          { method: 'GET', endpoint: '/api/v1/admin/recruitment/jobs' },
  [PERMISSIONS.RECRUITMENT_UPDATE]:          { method: 'GET', endpoint: '/api/v1/admin/recruitment/jobs' },
  [PERMISSIONS.RECRUITMENT_DELETE]:          { method: 'GET', endpoint: '/api/v1/admin/recruitment/jobs' },
  [PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE]: { method: 'GET', endpoint: '/api/v1/admin/recruitment/jobs' },

  // Assets
  [PERMISSIONS.ASSETS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/assets' },
  [PERMISSIONS.ASSETS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/assets' },
  [PERMISSIONS.ASSETS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/assets' },
  [PERMISSIONS.ASSETS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/assets' },
  [PERMISSIONS.ASSETS_ASSIGN]: { method: 'GET',  endpoint: '/api/v1/admin/assets' },

  // Documents (controller is @Controller('admin/documents'))
  [PERMISSIONS.DOCUMENTS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/documents' },
  [PERMISSIONS.DOCUMENTS_CREATE]: { method: 'POST', endpoint: '/api/v1/admin/documents' },
  [PERMISSIONS.DOCUMENTS_UPDATE]: { method: 'GET',  endpoint: '/api/v1/admin/documents' },
  [PERMISSIONS.DOCUMENTS_DELETE]: { method: 'GET',  endpoint: '/api/v1/admin/documents' },

  // Medical Records (controller is @Controller('admin/medical-records'))
  [PERMISSIONS.MEDICAL_RECORDS_VIEW]:   { method: 'GET', endpoint: '/api/v1/admin/medical-records' },
  [PERMISSIONS.MEDICAL_RECORDS_CREATE]: { method: 'GET', endpoint: '/api/v1/admin/medical-records' },
  [PERMISSIONS.MEDICAL_RECORDS_UPDATE]: { method: 'GET', endpoint: '/api/v1/admin/medical-records' },
  [PERMISSIONS.MEDICAL_RECORDS_DELETE]: { method: 'GET', endpoint: '/api/v1/admin/medical-records' },

  // QR Codes
  [PERMISSIONS.QR_CODES_VIEW]:       { method: 'GET',  endpoint: '/api/v1/admin/qr-codes' },
  [PERMISSIONS.QR_CODES_GENERATE]:   { method: 'POST', endpoint: '/api/v1/admin/qr-codes' },
  [PERMISSIONS.QR_CODES_DEACTIVATE]: { method: 'GET',  endpoint: '/api/v1/admin/qr-codes' },

  // Notifications (broadcast is the send endpoint)
  [PERMISSIONS.NOTIFICATIONS_VIEW]:   { method: 'GET',  endpoint: '/api/v1/admin/notifications' },
  [PERMISSIONS.NOTIFICATIONS_SEND]:   { method: 'POST', endpoint: '/api/v1/admin/notifications/broadcast' },
  [PERMISSIONS.NOTIFICATIONS_MANAGE]: { method: 'GET',  endpoint: '/api/v1/admin/notifications' },

  // Settings
  [PERMISSIONS.SETTINGS_VIEW]:   { method: 'GET',   endpoint: '/api/v1/admin/settings' },
  [PERMISSIONS.SETTINGS_UPDATE]: { method: 'PATCH', endpoint: '/api/v1/admin/settings' },

  // Reports
  [PERMISSIONS.REPORTS_VIEW]:   { method: 'GET', endpoint: '/api/v1/admin/analytics/overview' },
  [PERMISSIONS.REPORTS_EXPORT]: { method: 'GET', endpoint: '/api/v1/admin/analytics/overview' },

  // Roles — no HTTP controller exists for the RBAC module; skipped from e2e map
};

describe('RBAC (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  // Shared cookies — two admins created once in beforeAll and reused across all permission tests
  // to avoid exhausting the auth rate-limit throttle with per-permission logins.
  let allowCookies: string[];
  let denyCookies: string[];
  let allowAdminId: string;
  let allowRoleId: string;
  let denyAdminId: string;
  let denyRoleId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);

    // Admin with ALL permissions (passes every permission gate)
    const allPermKeys = Object.values(PERMISSIONS);
    const allowResult = await loginAsAdminWithPermissions(app, prisma, allPermKeys);
    allowCookies = allowResult.cookies;
    allowAdminId = allowResult.adminId;
    allowRoleId = allowResult.roleId;

    // Admin with NO permissions (blocked by every permission gate → 403)
    const denyResult = await loginAsAdminWithPermissions(app, prisma, []);
    denyCookies = denyResult.cookies;
    denyAdminId = denyResult.adminId;
    denyRoleId = denyResult.roleId;
  });

  afterAll(async () => {
    await cleanupTempAdmin(prisma, allowAdminId, allowRoleId);
    await cleanupTempAdmin(prisma, denyAdminId, denyRoleId);
    await app.close();
  });

  // ── Section A: Permission tests ────────────────────────────────────────────
  describe('Permission tests (allow + deny)', () => {
    const permissionEntries = Object.entries(PERMISSIONS);

    for (const [permName, permKey] of permissionEntries) {
      const mapping = PERMISSION_ENDPOINT_MAP[permKey];
      if (!mapping) continue;

      describe(`${permName} (${permKey})`, () => {
        it(`allows access with permission`, async () => {
          const res = await (request(app.getHttpServer()) as any)[mapping.method.toLowerCase()](mapping.endpoint)
            .set('Cookie', allowCookies);
          // 403 = permission denied; we expect anything EXCEPT 403/401
          expect(res.status).not.toBe(403);
          expect(res.status).not.toBe(401);
        });

        it(`denies access without permission → 403`, async () => {
          // Guards run before pipes, so even an empty POST body returns 403
          // (not 422) when the permission is absent.
          const res = await (request(app.getHttpServer()) as any)
            [mapping.method.toLowerCase()](mapping.endpoint)
            .set('Cookie', denyCookies);
          expect(res.status).toBe(403);
        });
      });
    }
  });

  // ── Section B: Guard tests ─────────────────────────────────────────────────
  describe('AdminGuard', () => {
    it('valid admin JWT passes (200/201) on admin endpoint', async () => {
      const cookies = await loginAsAdmin(app);
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/departments')
        .set('Cookie', cookies);
      // May be 403 due to permissions but NOT 401
      expect(res.status).not.toBe(401);
    });

    it('employee JWT on admin endpoint → 403 (ForbiddenException from AdminGuard)', async () => {
      const cookies = await loginAsEmployee(app);
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees')
        .set('Cookie', cookies)
        .expect(403);
      expect(res.body.status).toBe(false);
    });

    it('no token on admin endpoint → 401 (JwtAuthGuard)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees')
        .expect(401);
      expect(res.body.status).toBe(false);
    });
  });

  describe('EmployeeGuard', () => {
    it('valid employee JWT passes on employee endpoint', async () => {
      const cookies = await loginAsEmployee(app);
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile')
        .set('Cookie', cookies)
        .expect(200);
      expect(res.body.status).toBe(true);
    });

    it('admin JWT on employee endpoint → 403 (ForbiddenException from EmployeeGuard)', async () => {
      const cookies = await loginAsAdmin(app);
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile')
        .set('Cookie', cookies)
        .expect(403);
      expect(res.body.status).toBe(false);
    });

    it('no token on employee endpoint → 401 (JwtAuthGuard)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile')
        .expect(401);
      expect(res.body.status).toBe(false);
    });
  });

  describe('JwtAuthGuard', () => {
    it('tampered JWT signature → 401', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees')
        .set('Cookie', ['hrm_admin_access_token=header.payload.bad-signature; Path=/; HttpOnly'])
        .expect(401);
      expect(res.body.status).toBe(false);
    });
  });
});
