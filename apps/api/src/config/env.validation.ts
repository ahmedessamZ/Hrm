import { z } from 'zod';

// Validates that ENCRYPTION_KEY decodes to exactly 32 bytes (AES-256 needs 32 bytes).
// Accepts either base64 (44 chars including '=' padding) or hex (64 chars [0-9a-f]).
const decodesTo32Bytes = (value: string): boolean => {
  // Try hex first (deterministic shape)
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    return true;
  }
  // Try base64
  try {
    const buf = Buffer.from(value, 'base64');
    return buf.length === 32;
  } catch {
    return false;
  }
};

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(3001),
  API_PREFIX: z.string().default('api/v1'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection string'),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),

  // Deployment timezone (M06) — all "today"/"current time" date math in the API runs in this zone.
  // PaaS model: one timezone per deployment. Examples: 'Africa/Cairo', 'Asia/Riyadh', 'Asia/Dubai', 'UTC'.
  TZ: z.string().default('UTC'),

  // JWT (M02)
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_EXPIRES_IN: z.coerce.number().int().positive().default(604800),

  // SMTP / Email (M02)
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  MAIL_FROM: z.string().default('noreply@hrm.local'),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),

  // Seed (M02)
  SEED_ADMIN_EMAIL: z.string().email().default('admin@hrm.local'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('ChangeMe123!'),

  // Storage (M04)
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_ROOT: z.string().default('./uploads'),
  APP_URL: z.string().url().default('http://localhost:3001'),
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_URL_BASE: z.string().optional(),

  // Encryption (M17) — used to encrypt sensitive settings at rest (e.g. jira_api_token).
  // 32 raw bytes provided as base64 (44 chars w/ padding) or hex (64 chars).
  // Optional at boot — a runtime error is thrown only when a Jira endpoint is hit without it.
  ENCRYPTION_KEY: z
    .string()
    .refine(decodesTo32Bytes, {
      message: 'ENCRYPTION_KEY must decode to 32 bytes (base64 or hex)',
    })
    .optional(),

  // CORS — comma-separated list of allowed origins (e.g. "https://app.example.com,https://admin.example.com").
  // Empty string (default) allows all origins; required in production.
  ALLOWED_ORIGINS: z.string().default(''),

  // Identity (refactor) — primary key generation strategy. Per-deployment.
  // 'uuid' (default): RFC 4122 v4 via crypto.randomUUID().
  // 'ulid'         : 26-char Crockford base32, time-sortable.
  ID_STRATEGY: z.enum(['uuid', 'ulid']).default('uuid'),

});

export type EnvConfig = z.infer<typeof envSchema>;
