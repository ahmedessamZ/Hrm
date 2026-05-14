import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import {
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
} from '../prisma/seed-data';

@Injectable()
export class SeedService {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async seedAll(): Promise<void> {
    await this.seedPermissions();
    await this.seedRoles();
    await this.seedRolePermissions();
  }

  async seedPermissions(): Promise<void> {
    for (const perm of DEFAULT_PERMISSIONS) {
      await this.prisma.permission.upsert({
        where:  { key: perm.key },
        update: {},
        create: { id: this.idGen.generate(), key: perm.key, displayName: perm.displayName, group: perm.group },
      });
    }
    this.logger.log(`Permissions seeded — ${DEFAULT_PERMISSIONS.length} upserted`);
  }

  async seedRoles(): Promise<void> {
    for (const role of DEFAULT_ROLES) {
      await this.prisma.role.upsert({
        where:  { name: role.name },
        update: {},
        create: {
          id:          this.idGen.generate(),
          name:        role.name,
          displayName: role.displayName,
          description: role.description,
          target:      role.target,
          isSystem:    role.isSystem,
        },
      });
    }
    this.logger.log(`Roles seeded — ${DEFAULT_ROLES.length} upserted`);
  }

  async seedRolePermissions(): Promise<void> {
    // Fetch all roles and permissions once
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({ select: { id: true, name: true } }),
      this.prisma.permission.findMany({ select: { id: true, key: true } }),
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
        mappings.push({ id: this.idGen.generate(), roleId, permissionId });
      }
    }

    const result = await this.prisma.rolePermission.createMany({
      data:           mappings,
      skipDuplicates: true,
    });

    this.logger.log(`Role-permission mappings seeded — ${result.count} created`);
  }
}
