import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape } from './helpers/shape.helper';
import { loginAsAdmin, loginAsEmployee } from './helpers/auth.helper';
import { SEEDS } from './helpers/seeds';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Notifications (e2e)', () => {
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

  it('POST /admin/notifications/broadcast (all) → 201 + sent', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/notifications/broadcast')
      .set('Cookie', adminCookies)
      .send({
        title: 'Test Broadcast',
        body: 'This is a test notification',
        type: 'announcement',
        target_type: 'all',
      })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('POST /admin/notifications/broadcast (department) → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/notifications/broadcast')
      .set('Cookie', adminCookies)
      .send({
        title: 'Dept Notification',
        body: 'Department-specific notification',
        type: 'reminder',
        target_type: 'department',
        target_ids: [SEEDS.department.id],
      })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('GET /employee/notifications → 200 + list (Arabic)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'notification.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/notifications')
      .set('Cookie', empCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.list_retrieved);
  });

  it('GET /employee/notifications/unread-count → 200 + count', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/notifications/unread-count')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(typeof res.body.data.unread_count).toBe('number');
  });

  it('PATCH /employee/notifications/read-all → 200 + all marked read', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/v1/employee/notifications/read-all')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });
});
