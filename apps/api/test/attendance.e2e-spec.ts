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

describe('Attendance (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let empCookies: string[];

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);
    adminCookies = await loginAsAdmin(app);
    empCookies = await loginAsEmployee(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /admin/attendance → 200 + list (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'attendance.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/attendance')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.list_retrieved);
  });

  it('POST /admin/attendance (manual) → 201 + created record', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/attendance')
      .set('Cookie', adminCookies)
      .send({
        employee_id: SEEDS.employee.id,
        date: today,
        check_in_time: '08:00',
        check_out_time: '17:00',
      })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('POST /employee/attendance/check-in → 201 + checked in', async () => {
    // Delete any existing attendance for today first
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    await prisma.attendance.deleteMany({
      where: {
        employeeId: SEEDS.employee.id,
        date: today,
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/attendance/check-in')
      .set('Cookie', empCookies)
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('POST /employee/attendance/check-in again (already checked in) → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/attendance/check-in')
      .set('Cookie', empCookies)
      .expect(400);
    assertErrorShape(res.body, false);
  });

  it('POST /employee/attendance/check-out → 200 + checked out', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/attendance/check-out')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('POST /employee/attendance/check-out (no open session) → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/attendance/check-out')
      .set('Cookie', empCookies)
      .expect(400);
    assertErrorShape(res.body, false);
  });

  it('GET /employee/attendance/duration → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/attendance/duration')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('GET /employee/attendance/stats → 200 + monthly stats', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/attendance/stats')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });
});
