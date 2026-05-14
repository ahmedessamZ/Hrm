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

describe('Employee Profile Endpoints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let employeeCookies: string[];
  let adminCookies: string[];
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

    // Ensure department + position exist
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

    // Create a test employee directly in DB
    const hash = await bcrypt.hash('EmpPass123!', 12);
    const emp = await prisma.employee.create({
      data: {
        id: randomUUID(),
        employeeId: 'EMP-9999',
        name: 'Profile Test Employee',
        email: 'profile-test@company.com',
        password: hash,
        phone: '+201234000000',
        gender: 'female',
        level: 'mid',
        contractType: 'permanent',
        companyDateOfJoining: new Date('2024-01-01'),
        departmentId: dept.id,
        positionId: pos.id,
      },
    });
    employeeId = emp.id;

    // Login as this employee — capture cookies
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ email: 'profile-test@company.com', password: 'EmpPass123!' });
    employeeCookies = loginRes.headers['set-cookie'] as unknown as string[];

    // Get admin cookies
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: SEEDS.admin.email, password: SEEDS.admin.password });
    adminCookies = adminLogin.headers['set-cookie'] as unknown as string[];
  }, 30000);

  afterAll(async () => {
    await prisma.employee.delete({ where: { id: employeeId } }).catch(() => {});
    await app.close();
  });

  describe('GET /api/v1/employee/profile', () => {
    it('should return own profile', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile')
        .set('Cookie', employeeCookies);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe(true);
      expect(res.body.data.email).toBe('profile-test@company.com');
      expect(res.body.data.employee_id).toBe('EMP-9999');
      expect(res.body.data.password).toBeUndefined();
    });

    it('should return 401 without token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile');
      expect(res.status).toBe(401);
    });

    it('should return 403 for admin token on employee route', async () => {
      if (!adminCookies.length) return;
      const res = await request(app.getHttpServer())
        .get('/api/v1/employee/profile')
        .set('Cookie', adminCookies);
      expect(res.status).toBe(403);
    });
  });

  describe('PUT /api/v1/employee/profile', () => {
    it('should update whitelisted fields only', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/v1/employee/profile')
        .set('Cookie', employeeCookies)
        .send({
          phone: '+20999888777',
          address: '123 Test St',
          // These should be silently ignored (not in UpdateProfileSchema)
          status: 'terminated',
          name: 'Hacked Name',
          email: 'hacked@evil.com',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.phone).toBe('+20999888777');
      expect(res.body.data.address).toBe('123 Test St');
      expect(res.body.data.status).toBe('active');
      expect(res.body.data.name).toBe('Profile Test Employee');
      expect(res.body.data.email).toBe('profile-test@company.com');
    });
  });

  describe('POST /api/v1/employee/profile/avatar', () => {
    it('should upload avatar', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/employee/profile/avatar')
        .set('Cookie', employeeCookies)
        .attach('file', Buffer.from('fake-jpeg-data'), {
          filename: 'avatar.jpg',
          contentType: 'image/jpeg',
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('url');
      expect(res.body.data.mime_type).toBe('image/jpeg');
    });

    it('should reject non-image files', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/employee/profile/avatar')
        .set('Cookie', employeeCookies)
        .attach('file', Buffer.from('not-an-image'), {
          filename: 'doc.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(400);
    });
  });
});
