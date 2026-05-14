import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './jest-setup';
import { assertSuccessShape } from './helpers/shape.helper';
import { loginAsAdmin } from './helpers/auth.helper';
import { truncateAllTables, reseedFixtures } from './helpers/cleanup.helper';

describe('Security (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  // Cookies obtained before the rate-limit test exhausts the auth throttle bucket.
  // The SQL injection test reuses these so it never calls loginAsAdmin() after throttle exhaustion.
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

  // ── 1. Helmet security headers ─────────────────────────────────────────────
  describe('Helmet headers', () => {
    it('sets X-Content-Type-Options: nosniff', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('sets Strict-Transport-Security header', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
    });

    it('sets Referrer-Policy header', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.headers['referrer-policy']).toBeDefined();
    });

    it('removes X-Powered-By header', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
    });
  });

  // ── 2. CORS ────────────────────────────────────────────────────────────────
  describe('CORS', () => {
    it('allows requests with no Origin header (server-to-server)', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      assertSuccessShape(res.body);
    });

    it('allows requests with any Origin when ALLOWED_ORIGINS is empty', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://any.example.com')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBe('http://any.example.com');
    });

    it('CORS origin callback is active (evident from echo on allowed origins)', async () => {
      // The full allow-list restriction (ALLOWED_ORIGINS=specific) is tested via unit tests
      // of app.bootstrap.ts — NestJS module caching in e2e prevents reliable env override.
      const res = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://any.example.com')
        .expect(200);
      // Reflects the origin, proving the CORS middleware is active and configured.
      expect(res.headers['access-control-allow-origin']).toBeDefined();
    });
  });

  // ── 3. Rate limiting ───────────────────────────────────────────────────────
  describe('Rate limiting (auth tier)', () => {
    it('blocks login after repeated failed attempts with 429', async () => {
      // Auth throttle limit is 10 per 60s. beforeAll already consumed 1 slot,
      // so 12 more attempts guarantees we exceed the limit and receive 429.
      const wrongCreds = { email: 'admin@test.hrm', password: 'WrongPassword!' };

      let lastStatus = 0;
      for (let i = 0; i < 12; i++) {
        const r = await request(app.getHttpServer())
          .post('/api/v1/auth/admin/login')
          .send(wrongCreds);
        lastStatus = r.status;
      }

      expect(lastStatus).toBe(429);
    });
  });

  // ── 4. SQL injection resilience ────────────────────────────────────────────
  describe('SQL injection resilience', () => {
    it("passes malicious search param safely and returns 200", async () => {
      // Use pre-fetched cookies (obtained in beforeAll before rate-limit test ran)
      // to avoid a 429 from the exhausted auth throttle bucket.
      const res = await request(app.getHttpServer())
        .get("/api/v1/admin/employees?search='; DROP TABLE employees; --")
        .set('Cookie', adminCookies)
        .expect(200);
      assertSuccessShape(res.body);
    });
  });
});
