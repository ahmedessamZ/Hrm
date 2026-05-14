import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/prisma/prisma.service';
import { SEEDS } from './helpers/seeds';

describe('Analytics Endpoints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let employeeCookies: string[];
  let employeeId: string;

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

    prisma = app.get(PrismaService);

    // Admin login
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password });
    adminCookies = adminLogin.headers['set-cookie'] as unknown as string[];

    // Create a test employee and log in as them
    const dept = await prisma.department.upsert({
      where: { name: 'Engineering' },
      update: {},
      create: { id: randomUUID(), name: 'Engineering' },
    });
    const pos = await prisma.position.upsert({
      where: { name_departmentId: { name: 'Backend Developer', departmentId: dept.id } },
      update: {},
      create: { id: randomUUID(), name: 'Backend Developer', departmentId: dept.id },
    });
    const hash = await bcrypt.hash('EmpAnalytics1!', 12);
    const emp = await prisma.employee.create({
      data: {
        id: randomUUID(),
        employeeId: 'EMP-ANLYT',
        name: 'Analytics E2E Employee',
        email: 'analytics-e2e@company.com',
        password: hash,
        phone: '+201234560001',
        gender: 'male',
        level: 'mid',
        contractType: 'permanent',
        companyDateOfJoining: new Date('2024-01-01'),
        departmentId: dept.id,
        positionId: pos.id,
      },
    });
    employeeId = emp.id;

    const empLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: 'analytics-e2e@company.com', password: 'EmpAnalytics1!' });
    employeeCookies = empLogin.headers['set-cookie'] as unknown as string[];
  }, 30000);

  afterAll(async () => {
    await prisma.employee.delete({ where: { id: employeeId } }).catch(() => {});
    await app.close();
  });

  // ── GET /api/v1/admin/analytics/overview ────────────────────────────────────

  describe('GET /api/v1/admin/analytics/overview', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/admin/analytics/overview');
      expect(res.status).toBe(401);
      expect(res.body.status).toBe(false);
    });

    it('returns 403 when authenticated as employee', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/analytics/overview')
        .set('Cookie', employeeCookies);
      expect(res.status).toBe(403);
      expect(res.body.status).toBe(false);
    });

    it('returns 200 with correct shape when authenticated as admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/analytics/overview')
        .set('Cookie', adminCookies);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe(true);
      expect(res.body.message).toBe('Analytics overview retrieved');

      const data = res.body.data;
      expect(typeof data.headcount).toBe('number');
      expect(typeof data.is_working_day).toBe('boolean');
      expect(typeof data.active_today).toBe('number');
      expect(typeof data.absent_today).toBe('number');
      expect(typeof data.pending_requests).toBe('number');
      expect(typeof data.open_positions).toBe('number');
      expect(Array.isArray(data.upcoming_birthdays)).toBe(true);
      expect(typeof data.attendance_rate_this_month).toBe('number');
    });

    it('absent_today is 0 when is_working_day is false', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/analytics/overview')
        .set('Cookie', adminCookies);

      const data = res.body.data;
      if (!data.is_working_day) {
        expect(data.absent_today).toBe(0);
      }
    });
  });

  // ── GET /api/v1/employee/dashboard ──────────────────────────────────────────

  describe('GET /api/v1/employee/dashboard', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/employee/dashboard');
      expect(res.status).toBe(401);
      expect(res.body.status).toBe(false);
    });

    it('returns 403 when authenticated as admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/dashboard')
        .set('Cookie', adminCookies);
      expect(res.status).toBe(403);
      expect(res.body.status).toBe(false);
    });

    it('returns 200 with correct shape when authenticated as employee', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/dashboard')
        .set('Cookie', employeeCookies);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe(true);
      expect(res.body.message).toBe('Dashboard summary retrieved');

      const data = res.body.data;
      expect(data).toHaveProperty('today_attendance');
      expect(typeof data.today_attendance.is_checked_in).toBe('boolean');
      expect(typeof data.pending_requests_count).toBe('number');
      expect(Array.isArray(data.balance_summary)).toBe(true);
      expect(typeof data.unread_notifications).toBe('number');
    });

    it('today_attendance.is_checked_in is false for a fresh employee with no check-in', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/dashboard')
        .set('Cookie', employeeCookies);

      expect(res.body.data.today_attendance.is_checked_in).toBe(false);
      expect(res.body.data.today_attendance.check_in_time).toBeNull();
      expect(res.body.data.today_attendance.check_out_time).toBeNull();
      expect(res.body.data.today_attendance.duration_minutes).toBeNull();
    });
  });
});
