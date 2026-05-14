import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import { AppModule } from './app.module';
import { configureApp } from './app.bootstrap';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { loadEncryptionKey } from './common/utils/encryption.util';
import { EnvConfig } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Retrieve validated config from DI context (required in standalone bootstrap scope)
  const configService = app.get<ConfigService<EnvConfig>>(ConfigService);

  // Load AES-256-GCM key once at boot (M17). Throws if ENCRYPTION_KEY is missing
  // or doesn't decode to 32 bytes — env Zod schema already enforces shape, this
  // populates the in-process cache used by encrypt()/decrypt().
  loadEncryptionKey(configService as ConfigService);

  // Global API prefix: /api/v1
  app.setGlobalPrefix(configService.get('API_PREFIX', { infer: true }) as string);

  // Global interceptors — LoggingInterceptor must be first (wraps outermost Observable)
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Helmet + CORS + cookieParser — shared with createTestApp() via app.bootstrap.ts
  configureApp(app, configService);

  // Serve uploaded files locally (M04 storage abstraction)
  const storageDriver = configService.get('STORAGE_DRIVER', { infer: true });
  if (storageDriver === 'local') {
    const localRoot = configService.get('STORAGE_LOCAL_ROOT', { infer: true }) as string;
    app.useStaticAssets(path.resolve(localRoot), { prefix: '/uploads' });
  }

  const port = configService.get('API_PORT', { infer: true }) as number;
  await app.listen(port);
}

bootstrap();
