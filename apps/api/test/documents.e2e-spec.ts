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

describe('Documents (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let empCookies: string[];
  let folderId: string;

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

  it('POST /admin/folders → 201 + folder created', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/folders')
      .set('Cookie', adminCookies)
      .send({ name: 'Test Folder', color: '#1976D2' })
      .expect(201);
    assertSuccessShape(res.body);
    folderId = res.body.data.id;
  });

  it('POST /admin/folders (nested) → 201 + nested folder', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/folders')
      .set('Cookie', adminCookies)
      .send({ name: 'Nested Folder', parentId: folderId })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('GET /admin/folders → 200 + folder list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/folders')
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('DELETE /admin/folders/:id (empty folder) → 204', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/admin/folders')
      .set('Cookie', adminCookies)
      .send({ name: 'Empty Folder To Delete' })
      .expect(201);

    const id: string = createRes.body.data.id;
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/folders/${id}`)
      .set('Cookie', adminCookies)
      .expect(204);
  });

  it('GET /employee/documents → 200 + own docs (Arabic)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'document.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/documents')
      .set('Cookie', empCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.list_retrieved);
  });
});
