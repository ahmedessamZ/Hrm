import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { SEEDS } from './helpers/seeds';

describe('Employee Admin Endpoints (e2e)', () => {
  let app: INestApplication;
  let adminCookies: string[];
  let deptId: string;
  let posId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    app.use(cookieParser());
    await app.init();

    // Login as admin — capture cookies
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password });
    adminCookies = adminLogin.headers['set-cookie'] as unknown as string[];

    deptId = SEEDS.department.id;
    posId = SEEDS.position.id;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/admin/employees', () => {
    it('should create an employee with auto-generated EMP-NNNN ID', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/employees')
        .set('Cookie', adminCookies)
        .send({
          name: 'E2E Test Employee',
          email: 'e2e-test@company.com',
          password: 'TempPass123!',
          phone: '+201234567890',
          department_id: deptId,
          position_id: posId,
          gender: 'male',
          level: 'junior',
          contract_type: 'permanent',
          company_date_of_joining: '2024-01-01',
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe(true);
      expect(res.body.data.employee_id).toMatch(/^EMP-\d{4,}$/);
      expect(res.body.data.email).toBe('e2e-test@company.com');
      expect(res.body.data.password).toBeUndefined();
    });

    it('should return 409 for duplicate email', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/employees')
        .set('Cookie', adminCookies)
        .send({
          name: 'Dup Test',
          email: 'e2e-test@company.com',
          password: 'TempPass123!',
          phone: '+201111',
          department_id: deptId,
          position_id: posId,
          gender: 'female',
          level: 'entry',
          contract_type: 'fulltime',
          company_date_of_joining: '2024-01-01',
        });

      expect(res.status).toBe(409);
      expect(res.body.status).toBe(false);
    });

    it('should return 422 for missing required fields', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/employees')
        .set('Cookie', adminCookies)
        .send({ name: 'Incomplete' });

      expect(res.status).toBe(422);
      expect(res.body.status).toBe(false);
    });
  });

  describe('GET /api/v1/admin/employees', () => {
    it('should return paginated list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees')
        .set('Cookie', adminCookies);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe(true);
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should filter by search term', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees?search=e2e-test')
        .set('Cookie', adminCookies);

      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });
  });

  describe('GET /api/v1/admin/employees/:id', () => {
    it('should return 404 for non-existent employee', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees/00000000-0000-0000-0000-000000000000')
        .set('Cookie', adminCookies);

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/v1/admin/employees/:id (soft delete)', () => {
    it('should soft-delete and exclude from list', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/admin/employees')
        .set('Cookie', adminCookies)
        .send({
          name: 'To Delete',
          email: 'delete-me@company.com',
          password: 'TempPass123!',
          phone: '+201999',
          department_id: deptId,
          position_id: posId,
          gender: 'female',
          level: 'entry',
          contract_type: 'fulltime',
          company_date_of_joining: '2024-01-01',
        });

      const empId = createRes.body.data.id;

      const deleteRes = await request(app.getHttpServer())
        .delete(`/api/v1/admin/employees/${empId}`)
        .set('Cookie', adminCookies);
      expect(deleteRes.status).toBe(200);

      const listRes = await request(app.getHttpServer())
        .get('/api/v1/admin/employees?search=delete-me')
        .set('Cookie', adminCookies);
      expect(listRes.body.meta.total).toBe(0);

      const detailRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/employees/${empId}`)
        .set('Cookie', adminCookies);
      expect(detailRes.status).toBe(404);
    });
  });

  describe('GET /api/v1/admin/employees/:id/attendance (stub)', () => {
    it('should return empty paginated response', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/admin/employees')
        .set('Cookie', adminCookies)
        .send({
          name: 'Stub Test',
          email: 'stub-test@company.com',
          password: 'TempPass123!',
          phone: '+201888',
          department_id: deptId,
          position_id: posId,
          gender: 'male',
          level: 'entry',
          contract_type: 'permanent',
          company_date_of_joining: '2024-01-01',
        });

      const empId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .get(`/api/v1/admin/employees/${empId}/attendance`)
        .set('Cookie', adminCookies);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.total).toBe(0);
    });
  });

  describe('Auth guards', () => {
    it('should return 401 without token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/employees');
      expect(res.status).toBe(401);
    });
  });
});
