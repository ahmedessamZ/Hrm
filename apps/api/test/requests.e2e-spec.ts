import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape, assertErrorShape } from './helpers/shape.helper';
import { loginAsAdmin, loginAsEmployee } from './helpers/auth.helper';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';
import { generateId } from '../src/common/id/generate-id';

const I18N_AR = path.resolve(__dirname, '../src/i18n/ar');

describe('Leave Requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let empCookies: string[];
  let vacationTypeId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await truncateAllTables(prisma);
    await reseedFixtures(prisma);
    adminCookies = await loginAsAdmin(app);
    empCookies = await loginAsEmployee(app);

    // Seed a VacationType with sufficient balance for submit tests
    vacationTypeId = generateId();
    await prisma.vacationType.create({
      data: {
        id: vacationTypeId,
        name: 'Annual Leave Test',
        balance: 30,
        isPaid: true,
        requiresManagerApproval: false,
        requiresHrApproval: false,
      },
    });

    // Balance is computed dynamically from VacationType.balance and request history — no separate table needed
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /employee/vacation-types → 200 + list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/vacation-types')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('POST /employee/requests (vacation, valid) → 201 + request created (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'leave.json'), 'utf-8'));
    const futureStart = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const futureEnd = new Date(Date.now() + 32 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/requests')
      .set('Cookie', empCookies)
      .set('Accept-Language', 'ar')
      .send({
        type: 'vacation',
        vacation_type_id: vacationTypeId,
        reason: 'Test vacation request',
        start_date: futureStart,
        end_date: futureEnd,
      })
      .expect(201);

    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.request_submitted);
  });

  it('POST /employee/requests (vacation, missing fields) → 422 + errors field', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/employee/requests')
      .set('Cookie', empCookies)
      .send({ type: 'vacation' })
      .expect(422);
    assertErrorShape(res.body, true);
  });

  it('GET /employee/requests → 200 + paginated list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/requests')
      .set('Cookie', empCookies)
      .expect(200);
    assertSuccessShape(res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /admin/requests → 200 + paginated list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/requests')
      .set('Cookie', adminCookies)
      .expect(200);
    assertSuccessShape(res.body);
  });

  it('GET /employee/balance → 200 + balance data (Arabic message)', async () => {
    const arJson = JSON.parse(fs.readFileSync(path.join(I18N_AR, 'leave.json'), 'utf-8'));
    const res = await request(app.getHttpServer())
      .get('/api/v1/employee/balance')
      .set('Cookie', empCookies)
      .set('Accept-Language', 'ar')
      .expect(200);
    assertSuccessShape(res.body);
    expect(res.body.message).toBe(arJson.balance_retrieved);
  });

  it('PUT /employee/requests/:id/cancel (non-existent) → 404', async () => {
    const res = await request(app.getHttpServer())
      .put(`/api/v1/employee/requests/00000000-0000-0000-0000-000000000000/cancel`)
      .set('Cookie', empCookies)
      .send({})
      .expect(404);
    assertErrorShape(res.body, false);
  });
});
