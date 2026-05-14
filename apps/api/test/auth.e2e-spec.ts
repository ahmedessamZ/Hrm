import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape, assertErrorShape } from './helpers/shape.helper';
import { SEEDS } from './helpers/seeds';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';
import { generateId } from '../src/common/id/generate-id';
import * as bcrypt from 'bcryptjs';

const I18N_DIR = path.resolve(__dirname, '../src/i18n');

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  // ── Admin Login ────────────────────────────────────────────────────────────

  it('admin login success → 201 + success shape + cookies set', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);

    assertSuccessShape(res.body);
    const cookies = res.headers['set-cookie'] as string | string[] | undefined;
    expect(cookies).toBeDefined();
    const cookieStr = Array.isArray(cookies) ? cookies.join(';') : cookies;
    expect(cookieStr).toContain('hrm_admin_access_token');
    expect(cookieStr).toContain('hrm_admin_refresh_token');
  });

  it('admin login success → Arabic message matches ar/auth.json login_successful', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_DIR, 'ar/auth.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .set('Accept-Language', 'ar')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);

    expect(res.body.message).toBe(arJson.login_successful);
  });

  it('admin login success → English message matches en/auth.json login_successful', async () => {
    const enJson = JSON.parse(fs.readFileSync(path.join(I18N_DIR, 'en/auth.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .set('Accept-Language', 'en')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);

    expect(res.body.message).toBe(enJson.login_successful);
  });

  it('admin login with wrong password → 401 + error shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: 'WrongPassword!' })
      .expect(401);

    assertErrorShape(res.body, false);
  });

  it('admin login with non-existent email → 401 + error shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: 'nobody@test.hrm', password: 'SomePass123!' })
      .expect(401);

    assertErrorShape(res.body, false);
  });

  // ── Employee Login ─────────────────────────────────────────────────────────

  it('employee login success → 201 + success shape + cookies set', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);

    assertSuccessShape(res.body);
    const cookies = res.headers['set-cookie'] as string | string[] | undefined;
    expect(Array.isArray(cookies) ? cookies.join(';') : cookies).toContain('hrm_employee_access_token');
  });

  it('suspended employee login → 403 + error shape', async () => {
    const suspendedId = generateId();
    await prisma.employee.create({
      data: {
        id: suspendedId,
        employeeId: 'EMP-SUSP-001',
        name: 'Suspended Employee',
        email: 'suspended@test.hrm',
        password: await bcrypt.hash('TestPass@123', 10),
        phone: '+201000000099',
        gender: 'female',
        contractType: 'fulltime',
        companyDateOfJoining: new Date('2023-01-01'),
        departmentId: SEEDS.department.id,
        positionId: SEEDS.position.id,
        status: 'suspended',
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: 'suspended@test.hrm', password: 'TestPass@123' })
      .expect(403);

    assertErrorShape(res.body, false);

    await prisma.employee.delete({ where: { id: suspendedId } });
  });

  // ── Token Refresh ──────────────────────────────────────────────────────────

  it('admin token refresh with valid refresh cookie → 201 + new cookies', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);

    const cookies = loginRes.headers['set-cookie'] as string | string[] | undefined;

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/refresh')
      .set('Cookie', !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies])
      .expect(201);

    assertSuccessShape(refreshRes.body);
    const newCookies = refreshRes.headers['set-cookie'] as string | string[] | undefined;
    expect(newCookies).toBeDefined();
    expect(Array.isArray(newCookies) ? newCookies.join(';') : newCookies).toContain('hrm_admin_access_token');
  });

  it('admin token refresh with invalid token → 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/refresh')
      .set('Cookie', ['hrm_admin_refresh_token=invalid.token; Path=/; HttpOnly'])
      .expect(401);

    assertErrorShape(res.body, false);
  });

  it('employee token refresh with valid refresh cookie → 201 + new cookies', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);

    const cookies = loginRes.headers['set-cookie'] as string | string[] | undefined;

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/refresh')
      .set('Cookie', !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies])
      .expect(201);

    assertSuccessShape(refreshRes.body);
    const newCookies = refreshRes.headers['set-cookie'] as string | string[] | undefined;
    expect(Array.isArray(newCookies) ? newCookies.join(';') : newCookies).toContain('hrm_employee_access_token');
  });

  // ── Logout ─────────────────────────────────────────────────────────────────

  it('admin logout clears admin auth cookies → 201 + cookies cleared', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);

    const cookies = loginRes.headers['set-cookie'] as string | string[] | undefined;

    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/logout')
      .set('Cookie', !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies])
      .expect(201);

    assertSuccessShape(logoutRes.body);
    const setCookie = (logoutRes.headers['set-cookie'] ?? []) as string | string[];
    const cookieStr = Array.isArray(setCookie) ? setCookie.join(';') : setCookie;
    // Cookies cleared via Max-Age=0 or expires in the past
    expect(cookieStr).toMatch(/hrm_admin_access_token=;|Max-Age=0/);
  });

  // ── Protected route auth ───────────────────────────────────────────────────

  it('access protected route without token → 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees')
      .expect(401);

    assertErrorShape(res.body, false);
  });

  it('access protected route with tampered JWT → 401', async () => {
    // Malformed JWT: valid base64url header+payload but wrong signature
    const fakeToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlLWlkIiwidHlwZSI6ImFkbWluIn0.wrong-signature';

    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees')
      .set('Cookie', [`hrm_admin_access_token=${fakeToken}; Path=/; HttpOnly`])
      .expect(401);

    assertErrorShape(res.body, false);
  });

  // ── Forgot / Reset password ────────────────────────────────────────────────

  it('forgot-password with valid email → 201 + success shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/forgot-password')
      .send({ email: SEEDS.admin.email })
      .expect(201);

    assertSuccessShape(res.body);
  });

  it('reset-password with valid token → 201 + success shape', async () => {
    const rawToken = 'known-test-reset-token-abc123';
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await prisma.passwordResetToken.upsert({
      where: { email_userType: { email: SEEDS.admin.email, userType: 'admin' } },
      update: { tokenHash, expiresAt: new Date(Date.now() + 3_600_000) },
      create: {
        id: generateId(),
        email: SEEDS.admin.email,
        userType: 'admin',
        tokenHash,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/reset-password')
      .send({ token: rawToken, password: 'NewTestAdmin@123', passwordConfirmation: 'NewTestAdmin@123' })
      .expect(201);

    assertSuccessShape(res.body);

    // Restore original password for subsequent tests
    await prisma.admin.update({
      where: { id: SEEDS.admin.id },
      data: { password: await bcrypt.hash(SEEDS.admin.password, 10) },
    });
  });

  it('reset-password with expired token → 422 + error shape', async () => {
    const rawToken = 'expired-test-reset-token-xyz';
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await prisma.passwordResetToken.upsert({
      where: { email_userType: { email: SEEDS.admin.email, userType: 'admin' } },
      update: { tokenHash, expiresAt: new Date(Date.now() - 1000) }, // already expired
      create: {
        id: generateId(),
        email: SEEDS.admin.email,
        userType: 'admin',
        tokenHash,
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/reset-password')
      .send({ token: rawToken, password: 'NewTestAdmin@123', passwordConfirmation: 'NewTestAdmin@123' })
      .expect(422);

    assertErrorShape(res.body, false);
  });

  // ── Concurrent admin + employee sessions in one cookie jar ─────────────────

  it('admin and employee cookies coexist and route to the right endpoints', async () => {
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);
    const adminCookies = adminLoginRes.headers['set-cookie'] as string | string[] | undefined;
    const adminArr = !adminCookies ? [] : Array.isArray(adminCookies) ? adminCookies : [adminCookies];

    const employeeLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);
    const employeeCookies = employeeLoginRes.headers['set-cookie'] as string | string[] | undefined;
    const employeeArr = !employeeCookies ? [] : Array.isArray(employeeCookies) ? employeeCookies : [employeeCookies];

    // Merge both pairs into one Cookie header — simulates a browser holding both sessions
    const both = [...adminArr, ...employeeArr];

    // Admin endpoint with both cookies present: extractor prefers admin → 200
    const adminRes = await request(app.getHttpServer())
      .get('/api/v1/admin/employees')
      .set('Cookie', both);
    expect(adminRes.status).not.toBe(401);
    expect(adminRes.status).not.toBe(403);

    // Employee endpoint with both cookies present: extractor prefers employee → 200
    const empRes = await request(app.getHttpServer())
      .get('/api/v1/employee/profile')
      .set('Cookie', both)
      .expect(200);
    expect(empRes.body.status).toBe(true);
  });

  it('admin logout only clears admin cookies; employee session remains usable', async () => {
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);
    const adminCookies = adminLoginRes.headers['set-cookie'] as string | string[] | undefined;
    const adminArr = !adminCookies ? [] : Array.isArray(adminCookies) ? adminCookies : [adminCookies];

    const employeeLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);
    const employeeCookies = employeeLoginRes.headers['set-cookie'] as string | string[] | undefined;
    const employeeArr = !employeeCookies ? [] : Array.isArray(employeeCookies) ? employeeCookies : [employeeCookies];

    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/logout')
      .set('Cookie', [...adminArr, ...employeeArr])
      .expect(201);

    const cleared = (logoutRes.headers['set-cookie'] ?? []) as string | string[];
    const clearedStr = Array.isArray(cleared) ? cleared.join(';') : cleared;
    expect(clearedStr).toContain('hrm_admin_access_token=');
    expect(clearedStr).not.toContain('hrm_employee_access_token=');

    // Employee endpoint with only employee cookies still works
    const empRes = await request(app.getHttpServer())
      .get('/api/v1/employee/profile')
      .set('Cookie', employeeArr)
      .expect(200);
    expect(empRes.body.status).toBe(true);
  });

  it('admin refresh refuses to issue an admin JWT for an employee refresh token', async () => {
    // Log in as employee and shove the employee refresh value into the admin cookie name —
    // simulates a cookie-confusion attack. The endpoint must reject it.
    const employeeLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);
    const employeeCookies = (employeeLoginRes.headers['set-cookie'] ?? []) as string | string[];
    const employeeArr = Array.isArray(employeeCookies) ? employeeCookies : [employeeCookies];
    const refreshValue = employeeArr
      .find((c) => c.startsWith('hrm_employee_refresh_token='))
      ?.split(';')[0]
      ?.replace('hrm_employee_refresh_token=', '');
    expect(refreshValue).toBeDefined();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/refresh')
      .set('Cookie', [`hrm_admin_refresh_token=${refreshValue}; Path=/; HttpOnly`])
      .expect(401);
    assertErrorShape(res.body, false);
  });

  // ── /auth/admin/me ─────────────────────────────────────────────────────────

  it('/auth/admin/me with admin cookie → 200 + admin profile', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
      .expect(201);
    const cookies = loginRes.headers['set-cookie'] as string | string[] | undefined;
    const cookieArr = !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies];

    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/admin/me')
      .set('Cookie', cookieArr)
      .expect(200);
    expect(res.body.status).toBe(true);
    expect(res.body.data).toBeDefined();
  });

  it('/auth/admin/me with employee cookie → 403 (AdminGuard)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
      .expect(201);
    const cookies = loginRes.headers['set-cookie'] as string | string[] | undefined;
    const cookieArr = !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies];

    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/admin/me')
      .set('Cookie', cookieArr)
      .expect(403);
    assertErrorShape(res.body, false);
  });

  it('/auth/admin/me without cookie → 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/admin/me')
      .expect(401);
    assertErrorShape(res.body, false);
  });
});
