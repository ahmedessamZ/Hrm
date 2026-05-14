import { PrismaClient } from '@prisma/client';
import { generateId, type IdStrategy } from '../src/common/id/generate-id';

import { seedAdmin, seedAdminRole } from './seeders/admin';
import { seedPermissions, seedRoles, seedRolePermissions } from './seeders/rbac';
import { seedDepartmentsAndPositions } from './seeders/departments-positions';
import { seedDefaultWorkPlan } from './seeders/work-plan';
import { seedJobStages, seedJobCategories, seedJobOpenings } from './seeders/recruitment';
import { seedSettings } from './seeders/settings';
import { seedTestEmployee } from './seeders/test-employee';

const prisma = new PrismaClient();
const newId = (): string => generateId((process.env['ID_STRATEGY'] ?? 'uuid') as IdStrategy);

async function main(): Promise<void> {
  await seedAdmin(prisma, newId);
  await seedPermissions(prisma, newId);
  await seedRoles(prisma, newId);
  await seedRolePermissions(prisma, newId);
  await seedAdminRole(prisma, newId);
  await seedDepartmentsAndPositions(prisma, newId);
  await seedDefaultWorkPlan(prisma, newId);
  await seedJobStages(prisma, newId);
  await seedJobCategories(prisma, newId);
  await seedJobOpenings(prisma, newId);
  await seedSettings(prisma, newId);
  await seedTestEmployee(prisma, newId);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
