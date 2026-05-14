import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { seedMinimalFixtures } from './helpers/factory.helper';
import { truncateAllTables } from './helpers/cleanup.helper';
import { DEFAULT_PERMISSIONS, DEFAULT_ROLES, DEFAULT_ROLE_PERMISSIONS } from '../src/rbac/prisma/seed-data';
import { ROLES } from '../src/rbac/constants/roles';
import { generateId } from '../src/common/id/generate-id';
import { SEEDS } from './helpers/seeds';

export default async function globalSetup(): Promise<void> {
  // Force-read .env.test and override DATABASE_URL regardless of what the shell has set.
  // dotenv.config() silently skips already-set vars, which would leave us pointing at the
  // dev database when DATABASE_URL is exported in the shell (e.g. from the main .env).
  const testEnvPath = path.resolve(__dirname, '../.env.test');
  const testEnv = dotenv.parse(fs.readFileSync(testEnvPath));
  // Merge remaining keys without overriding, then force DATABASE_URL from the test file.
  dotenv.config({ path: testEnvPath });
  process.env.DATABASE_URL = testEnv.DATABASE_URL;

  const prisma = new PrismaClient({
    datasources: { db: { url: testEnv.DATABASE_URL } },
  });

  try {
    // Run all pending migrations against the test database.
    // Pass DATABASE_URL explicitly so the subprocess never inherits the dev DB URL.
    execSync('pnpm --filter api db:deploy', {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: testEnv.DATABASE_URL },
    });

    // Wipe any stale data from a previously crashed run before re-seeding.
    // (globalTeardown does the same at the end; this guards against mid-run crashes.)
    await truncateAllTables(prisma as unknown as import('../src/prisma/prisma.service').PrismaService);

    // Seed permission + role reference data (survives truncation; required for RBAC tests)
    for (const perm of DEFAULT_PERMISSIONS) {
      await prisma.permission.upsert({
        where: { key: perm.key },
        update: {},
        create: {
          id: generateId(),
          key: perm.key,
          displayName: perm.displayName,
          group: perm.group,
        },
      });
    }
    for (const role of DEFAULT_ROLES) {
      await prisma.role.upsert({
        where: { name: role.name },
        update: {},
        create: {
          id: generateId(),
          name: role.name,
          displayName: role.displayName,
          description: role.description,
          target: role.target,
          isSystem: role.isSystem,
        },
      });
    }
    // Wire role→permission mappings (hr_manager gets all; other roles get their subset)
    const [allRoles, allPerms] = await Promise.all([
      prisma.role.findMany({ select: { id: true, name: true } }),
      prisma.permission.findMany({ select: { id: true, key: true } }),
    ]);
    const roleMap = new Map(allRoles.map((r) => [r.name, r.id]));
    const permMap = new Map(allPerms.map((p) => [p.key, p.id]));
    for (const [roleName, permKeys] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      const roleId = roleMap.get(roleName);
      if (!roleId) continue;
      const mappings = permKeys
        .map((key) => permMap.get(key))
        .filter(Boolean)
        .map((permissionId) => ({ id: generateId(), roleId, permissionId: permissionId as string }));
      if (mappings.length) await prisma.rolePermission.createMany({ data: mappings, skipDuplicates: true });
    }

    // Seed minimal fixtures (admin, department, position, employee)
    await seedMinimalFixtures(prisma as unknown as import('../src/prisma/prisma.service').PrismaService);

    // Assign test admin to hr_manager role so all permission-gated endpoints work in tests
    const hrManagerRole = await prisma.role.findUnique({ where: { name: ROLES.HR_MANAGER } });
    if (hrManagerRole) {
      await prisma.adminRole.upsert({
        where: { adminId_roleId: { adminId: SEEDS.admin.id, roleId: hrManagerRole.id } },
        update: {},
        create: { id: generateId(), adminId: SEEDS.admin.id, roleId: hrManagerRole.id },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}
