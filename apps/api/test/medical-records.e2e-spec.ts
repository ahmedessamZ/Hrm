import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape, assertErrorShape } from './helpers/shape.helper';
import { loginAsAdmin } from './helpers/auth.helper';
import { SEEDS } from './helpers/seeds';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Medical Records (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let recordId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);
    adminCookies = await loginAsAdmin(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /admin/medical-records → 201 + created (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'medical_record.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/medical-records')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .send({
        employee_id: SEEDS.employee.id,
        insurance_status: 'pending',
        insurance_relation: 'self',
        annual_cost: 1200,
        monthly_cost: 100,
      })
      .expect(201);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.created);
    recordId = res.body.data.id;
  });

  it('POST /admin/medical-records (missing required field) → 422', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/medical-records')
      .set('Cookie', adminCookies)
      .send({ employee_id: SEEDS.employee.id })
      .expect(422);
    assertErrorShape(res.body, true);
  });

  it('PATCH /admin/medical-records/:id → 200 + updated', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/admin/medical-records/${recordId}`)
      .set('Cookie', adminCookies)
      .send({ insurance_status: 'done', monthly_cost: 150 })
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('DELETE /admin/medical-records/:id → 200 + deleted', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/admin/medical-records/${recordId}`)
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });
});
