import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  /**
   * Returns all role names for a user.
   * Results are cached on `req` for the duration of the request.
   */
  async getUserRoles(req: Request, userId: string, userType: 'admin' | 'employee'): Promise<string[]> {
    const cacheKey = `rbac:roles:${userId}:${userType}`;
    const cached = (req as unknown as Record<string, unknown>)[cacheKey] as string[] | undefined;
    if (cached) return cached;

    let roles: string[];

    if (userType === 'admin') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: userId },
        include: { adminRoles: { include: { role: true } } },
      });
      roles = admin?.adminRoles.map((ar) => ar.role.name) ?? [];
    } else {
      const employee = await this.prisma.employee.findUnique({
        where: { id: userId },
        include: { employeeRoles: { include: { role: true } } },
      });
      roles = employee?.employeeRoles.map((er) => er.role.name) ?? [];
    }

    (req as unknown as Record<string, unknown>)[cacheKey] = roles;
    return roles;
  }

  /**
   * Returns all permission keys for a user (flattened across all assigned roles).
   * Results are cached on `req` for the duration of the request.
   */
  async getUserPermissions(req: Request, userId: string, userType: 'admin' | 'employee'): Promise<string[]> {
    const cacheKey = `rbac:permissions:${userId}:${userType}`;
    const cached = (req as unknown as Record<string, unknown>)[cacheKey] as string[] | undefined;
    if (cached) return cached;

    let permissionKeys: string[];

    if (userType === 'admin') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: userId },
        include: {
          adminRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      });
      permissionKeys = [
        ...new Set(
          admin?.adminRoles.flatMap((ar) =>
            ar.role.rolePermissions.map((rp) => rp.permission.key),
          ) ?? [],
        ),
      ];
    } else {
      const employee = await this.prisma.employee.findUnique({
        where: { id: userId },
        include: {
          employeeRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      });
      permissionKeys = [
        ...new Set(
          employee?.employeeRoles.flatMap((er) =>
            er.role.rolePermissions.map((rp) => rp.permission.key),
          ) ?? [],
        ),
      ];
    }

    (req as unknown as Record<string, unknown>)[cacheKey] = permissionKeys;
    return permissionKeys;
  }

  /**
   * Checks whether a user has a specific permission key.
   */
  async hasPermission(
    req: Request,
    userId: string,
    userType: 'admin' | 'employee',
    permissionKey: string,
  ): Promise<boolean> {
    const permissions = await this.getUserPermissions(req, userId, userType);
    return permissions.includes(permissionKey);
  }

  /**
   * Assigns a role (by name) to a user.
   */
  async assignRole(userId: string, userType: 'admin' | 'employee', roleName: string): Promise<void> {
    const role = await this.prisma.role.findUnique({ where: { name: roleName } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    if (role.target !== userType) {
      throw new BadRequestException(`Role '${roleName}' is for ${role.target} users, not ${userType}`);
    }

    if (userType === 'admin') {
      await this.prisma.adminRole.create({
        data: { id: this.idGen.generate(), adminId: userId, roleId: role.id },
      });
    } else {
      await this.prisma.employeeRole.create({
        data: { id: this.idGen.generate(), employeeId: userId, roleId: role.id },
      });
    }
  }

  /**
   * Removes a role (by name) from a user.
   */
  async removeRole(userId: string, userType: 'admin' | 'employee', roleName: string): Promise<void> {
    const role = await this.prisma.role.findUnique({ where: { name: roleName } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    if (userType === 'admin') {
      await this.prisma.adminRole.deleteMany({
        where: { adminId: userId, roleId: role.id },
      });
    } else {
      await this.prisma.employeeRole.deleteMany({
        where: { employeeId: userId, roleId: role.id },
      });
    }
  }

}
