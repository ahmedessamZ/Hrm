import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { EnvConfig } from './config/env.validation';

/**
 * Applies security middleware (Helmet, CORS, cookieParser) to a NestJS app.
 * Called from both main.ts and createTestApp() so the test environment is
 * always identical to production in terms of headers and CORS behaviour.
 */
export function configureApp(
  app: INestApplication,
  configService: ConfigService<EnvConfig>,
): void {
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          scriptSrc: ["'none'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: { maxAge: 63072000, includeSubDomains: true, preload: true },
    }),
  );

  app.use(cookieParser());

  // Empty ALLOWED_ORIGINS = allow all (dev default).
  // Non-empty = comma-separated allow-list enforced in production.
  const rawOrigins = configService.get('ALLOWED_ORIGINS', { infer: true }) as string;
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // server-to-server / Postman
      if (allowedOrigins.length === 0) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Lang', 'X-Request-ID'],
  });
}
