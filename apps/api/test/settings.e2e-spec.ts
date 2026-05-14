import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape } from './helpers/shape.helper';
import { loginAsAdmin } from './helpers/auth.helper';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Settings (e2e)', () => {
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

  it('GET /admin/settings → 200 + all settings (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'setting.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/settings')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);

    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.retrieved);
    expect(typeof res.body.data).toBe('object');
  });

  it('PATCH /admin/settings → 200 + updated settings', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/v1/admin/settings')
      .set('Cookie', adminCookies)
      .send({ company_name: 'Test Company Updated' })
      .expect(200);

    assertSuccessShape(res.body);
    expect(res.body.data.company_name).toBe('Test Company Updated');
  });

  it('PATCH /admin/settings (restore name) → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/v1/admin/settings')
      .set('Cookie', adminCookies)
      .send({ company_name: 'Test Company' })
      .expect(200);

    assertSuccessShape(res.body);
  });

  it('GET /api/v1/settings/public → 200 (public endpoint, no auth)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/settings/public')
      .expect(200);
    assertSuccessShape(res.body);
  });
});
