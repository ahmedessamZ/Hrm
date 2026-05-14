import type { PrismaClient } from '@prisma/client';
import {
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
} from '../../src/rbac/prisma/seed-data';

export async function seedPermissions(prisma: PrismaClient, newId: () => string): Promise<void> {
  for (const perm of DEFAULT_PERMISSIONS) {
    await prisma.permission.upsert({
      where:  { key: perm.key },
      update: {},
      create: { id: newId(), key: perm.key, displayName: perm.displayName, group: perm.group },
    });
  }
  console.log(`Permissions seeded — ${DEFAULT_PERMISSIONS.length} upserted`);
}

export async function seedRoles(prisma: PrismaClient, newId: () => string): Promise<void> {
  for (const role of DEFAULT_ROLES) {
    await prisma.role.upsert({
      where:  { name: role.name },
      update: {},
      create: {
        id:          newId(),
        name:        role.name,
        displayName: role.displayName,
        description: role.description,
        target:      role.target,
        isSystem:    role.isSystem,
      },
    });
  }
  console.log(`Roles seeded — ${DEFAULT_ROLES.length} upserted`);
}

export async function seedRolePermissions(prisma: PrismaClient, newId: () => string): Promise<void> {
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({ select: { id: true, name: true } }),
    prisma.permission.findMany({ select: { id: true, key: true } }),
  ]);

  const roleMap = new Map(roles.map((r) => [r.name, r.id]));
  const permMap = new Map(permissions.map((p) => [p.key, p.id]));

  const mappings: { id: string; roleId: string; permissionId: string }[] = [];

  for (const [roleName, permKeys] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    const roleId = roleMap.get(roleName);
    if (!roleId) continue;
    for (const key of permKeys) {
      const permissionId = permMap.get(key);
      if (!permissionId) continue;
      mappings.push({ id: newId(), roleId, permissionId });
    }
  }

  const result = await prisma.rolePermission.createMany({
    data:           mappings,
    skipDuplicates: true,
  });
  console.log(`Seeded ${result.count} role-permission mappings`);
}
