import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape, assertErrorShape } from './helpers/shape.helper';
import { loginAsAdmin, loginAsEmployee } from './helpers/auth.helper';
import { SEEDS } from './helpers/seeds';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Employees (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);
    adminCookies = await loginAsAdmin(app);
  });

  afterAll(async () => {
    await app.close();
  });

  // ── List employees ─────────────────────────────────────────────────────────

  it('GET /admin/employees → 200 + paginated list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /admin/employees (Arabic) → message matches ar/employee.json list_retrieved', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'employee.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    expect(res.body.message).toBe(arJson.list_retrieved);
  });

  it('GET /admin/employees?search=test → 200 + filtered results', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees?search=Test')
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });

  // ── View detail ────────────────────────────────────────────────────────────

  it('GET /admin/employees/:id → 200 + employee object', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/admin/employees/${SEEDS.employee.id}`)
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.data.id).toBe(SEEDS.employee.id);
  });

  it('GET /admin/employees/:id (not found) → 404 + error shape (Arabic)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'employee.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/employees/00000000-0000-0000-0000-000000000000')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(404);
    assertErrorShape(res.body, false);
    expect(res.body.message).toBe(arJson.not_found);
  });

  // ── Create employee ────────────────────────────────────────────────────────

  it('POST /admin/employees with valid data → 201 + created employee', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .send({
        name: 'New Test Employee',
        email: 'newtest@test.hrm',
        password: 'TestPass@123',
        phone: '+201000000002',
        gender: 'female',
        level: 'junior',
        contract_type: 'fulltime',
        company_date_of_joining: '2024-01-01',
        department_id: SEEDS.department.id,
        position_id: SEEDS.position.id,
      })
      .expect(201);
    assertSuccessShape(res.body);
    expect(res.body.data.email).toBe('newtest@test.hrm');
  });

  it('POST /admin/employees with missing required fields → 422 + errors field', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .send({ name: 'Incomplete' })
      .expect(422);
    assertErrorShape(res.body, true);
  });

  it('POST /admin/employees with duplicate email → 409 + error', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .send({
        name: 'Duplicate Email',
        email: SEEDS.employee.email,
        password: 'TestPass@123',
        phone: '+201000000003',
        gender: 'male',
        level: 'junior',
        contract_type: 'fulltime',
        company_date_of_joining: '2024-01-01',
        department_id: SEEDS.department.id,
        position_id: SEEDS.position.id,
      })
      .expect(409);
    assertErrorShape(res.body, false);
  });

  // ── Update employee ────────────────────────────────────────────────────────

  it('PUT /admin/employees/:id with valid data → 200 + updated employee', async () => {
    const res = await request(app.getHttpServer())
      .put(`/api/v1/admin/employees/${SEEDS.employee.id}`)
      .set('Cookie', adminCookies)
      .send({ name: 'Updated Employee Name' })
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.data.name).toBe('Updated Employee Name');
  });

  // ── Delete employee ────────────────────────────────────────────────────────

  it('DELETE /admin/employees/:id → 200 + soft delete', async () => {
    // Create a throw-away employee to delete
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Cookie', adminCookies)
      .send({
        name: 'To Be Deleted',
        email: 'todelete@test.hrm',
        password: 'TestPass@123',
        phone: '+201000000004',
        gender: 'male',
        level: 'entry',
        contract_type: 'fulltime',
        company_date_of_joining: '2024-01-01',
        department_id: SEEDS.department.id,
        position_id: SEEDS.position.id,
      })
      .expect(201);

    const empId: string = createRes.body.data.id;

    const deleteRes = await request(app.getHttpServer())
      .delete(`/api/v1/admin/employees/${empId}`)
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(deleteRes.body);
  });

  // ── Employee portal ────────────────────────────────────────────────────────

  it('GET /employee/profile → 200 + own profile', async () => {
    const empCookies = await loginAsEmployee(app);
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/profile')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.data.id).toBe(SEEDS.employee.id);
  });

  it('PUT /employee/profile with allowed fields → 200', async () => {
    const empCookies = await loginAsEmployee(app);
    const res = await request(app.getHttpServer())
      .put('/api/v1/employee/profile')
      .set('Cookie', empCookies)
      .send({ phone: '+201000000099' })
      .expect(200);
    assertSuccessShape(res.body);
  });
});
