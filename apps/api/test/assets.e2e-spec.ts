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
import { generateId } from '../src/common/id/generate-id';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Assets (e2e)', () => {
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

  it('GET /admin/assets → 200 + list (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'asset.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/assets')
      .set('Cookie', adminCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.list_retrieved);
  });

  it('POST /admin/assets → 201 + created asset', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/assets')
      .set('Cookie', adminCookies)
      .send({
        name: 'Test Laptop',
        serial_number: SEEDS.asset.serial_number,
        category: 'Electronics',
        condition: 'excellent',
      })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('POST /admin/assets with duplicate serial → 409 + error', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/assets')
      .set('Cookie', adminCookies)
      .send({
        name: 'Duplicate Asset',
        serial_number: SEEDS.asset.serial_number,
        category: 'Electronics',
        condition: 'good',
      })
      .expect(409);
    assertErrorShape(res.body, true);
  });

  it('PATCH /admin/assets/:id/assign → assigns to employee', async () => {
    const assetRes = await request(app.getHttpServer())
      .get('/api/v1/admin/assets')
      .set('Cookie', adminCookies)
      .expect(200);

    const asset = assetRes.body.data[0];
    if (!asset) return; // skip if no assets

    const res = await request(app.getHttpServer())
      .post(`/api/v1/admin/assets/${asset.id}/assign`)
      .set('Cookie', adminCookies)
      .send({ employee_id: SEEDS.employee.id })
      .expect(201);
    assertSuccessShape(res.body);
  });

  it('DELETE /admin/assets/:id (available) → 204', async () => {
    const newAssetId = generateId();
    await prisma.asset.create({
      data: {
        id: newAssetId,
        assetId: 'AST000099',
        name: 'To Delete',
        serialNumber: `SN-DELETE-${Date.now()}`,
        category: 'Electronics',
        status: 'available',
        condition: 'excellent',
      },
    });

    await request(app.getHttpServer())
      .delete(`/api/v1/admin/assets/${newAssetId}`)
      .set('Cookie', adminCookies)
      .expect(204);
  });

  it('GET /employee/assets → 200 + own assets', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/assets')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
