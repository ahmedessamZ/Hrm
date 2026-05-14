import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape } from './helpers/shape.helper';
import { loginAsAdmin, loginAsEmployee } from './helpers/auth.helper';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Holidays (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let empCookies: string[];
  let holidayId: string;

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

  it('POST /admin/holidays → 201 + created holiday', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/holidays')
      .set('Cookie', adminCookies)
      .send({
        name: 'Test Holiday',
        date: '2026-12-25',
        type: 'public',
        isPaid: true,
      })
      .expect(201);
    assertSuccessShape(res.body);
    holidayId = res.body.data.id;
  });

  it('GET /admin/holidays?year=2026 → 200 + list (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'holiday.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/holidays?year=2026')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.list_retrieved);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('PUT /admin/holidays/:id → 200 + updated', async () => {
    const res = await request(app.getHttpServer())
      .put(`/api/v1/admin/holidays/${holidayId}`)
      .set('Cookie', adminCookies)
      .send({ name: 'Updated Holiday Name' })
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('DELETE /admin/holidays/:id → 200 + deleted', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/admin/holidays/${holidayId}`)
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('GET /employee/holidays → 200 + upcoming holidays', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/holidays')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
