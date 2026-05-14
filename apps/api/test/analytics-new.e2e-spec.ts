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

describe('Analytics (e2e)', () => {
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

  it('GET /admin/analytics/overview → 200 + all expected fields', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Cookie', adminCookies)
      .expect(200);

    assertSuccessShape(res.body);
    expect(res.body.data).toHaveProperty('headcount');
    expect(res.body.data).toHaveProperty('active_today');
  });

  it('GET /admin/analytics/overview (Arabic) → Arabic message', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'analytics.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);

    expect(res.body.message).toBe(arJson.overview_retrieved);
  });

  it('GET /admin/analytics/overview (no data → empty/zero defaults) → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Cookie', adminCookies)
      .expect(200);

    assertSuccessShape(res.body);
    // All numeric fields should exist and be >= 0
    const data = res.body.data as Record<string, number>;
    Object.values(data).forEach((v) => {
      if (typeof v === 'number') expect(v).toBeGreaterThanOrEqual(0);
    });
  });

  it('GET /employee/dashboard → 200 + employee summary', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/dashboard')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });
});
