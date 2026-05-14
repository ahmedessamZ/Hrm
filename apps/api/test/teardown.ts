import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { truncateAllTables } from './helpers/cleanup.helper';

export default async function globalTeardown(): Promise<void> {
  const testEnvPath = path.resolve(__dirname, '../.env.test');
  const testEnv = dotenv.parse(fs.readFileSync(testEnvPath));
  dotenv.config({ path: testEnvPath });
  process.env.DATABASE_URL = testEnv.DATABASE_URL;

  const prisma = new PrismaClient({
    datasources: { db: { url: testEnv.DATABASE_URL } },
  });

  try {
    await truncateAllTables(prisma as unknown as import('../src/prisma/prisma.service').PrismaService);
  } finally {
    await prisma.$disconnect();
  }
}
