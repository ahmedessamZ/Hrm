import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { generateId } from '../../src/common/id/generate-id';
import { SEEDS } from './seeds';
import * as bcrypt from 'bcryptjs';

export async function loginAsAdmin(app: INestApplication): Promise<string[]> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/admin/login')
    .send({ email: SEEDS.admin.email, password: SEEDS.admin.password })
    .expect(201);

  const cookies = res.headers['set-cookie'] as string | string[] | undefined;
  if (!cookies) return [];
  return Array.isArray(cookies) ? cookies : [cookies];
}

export async function loginAsEmployee(app: INestApplication): Promise<string[]> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/employee/login')
    .send({ email: SEEDS.employee.email, password: SEEDS.employee.password })
    .expect(201);

  const cookies = res.headers['set-cookie'] as string | string[] | undefined;
  if (!cookies) return [];
  return Array.isArray(cookies) ? cookies : [cookies];
}

export async function loginAsAdminWithPermissions(
  app: INestApplication,
  prisma: PrismaService,
  permissionKeys: string[],
): Promise<{ cookies: string[]; adminId: string; roleId: string }> {
  const roleId = generateId();
  const adminId = generateId();
  const email = `temp-${adminId.slice(0, 8)}@test.hrm`;
  const password = 'TempAdmin@123';

  await prisma.role.create({
    data: {
      id: roleId,
      name: `temp-role-${roleId.slice(0, 8)}`,
      displayName: 'Temp Test Role',
      target: 'admin',
      isSystem: false,
    },
  });

  if (permissionKeys.length > 0) {
    const permissions = await prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
      select: { id: true },
    });

    if (permissions.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissions.map((p) => ({
          id: generateId(),
          roleId,
          permissionId: p.id,
        })),
      });
    }
  }

  await prisma.admin.create({
    data: {
      id: adminId,
      name: 'Temp Admin',
      email,
      password: await bcrypt.hash(password, 10),
      status: 'active',
      adminRoles: { create: { id: generateId(), roleId } },
    },
  });

  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/admin/login')
    .send({ email, password })
    .expect(201);

  const cookies = res.headers['set-cookie'] as string | string[] | undefined;
  return {
    cookies: !cookies ? [] : Array.isArray(cookies) ? cookies : [cookies],
    adminId,
    roleId,
  };
}

export async function cleanupTempAdmin(
  prisma: PrismaService,
  adminId: string,
  roleId: string,
): Promise<void> {
  await prisma.admin.delete({ where: { id: adminId } }).catch(() => {});
  await prisma.role.delete({ where: { id: roleId } }).catch(() => {});
}
