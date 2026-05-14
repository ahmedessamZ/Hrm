import type { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

export async function seedAdmin(prisma: PrismaClient, newId: () => string): Promise<void> {
  const email = process.env['SEED_ADMIN_EMAIL'];
  const password = process.env['SEED_ADMIN_PASSWORD'];

  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env');
  }

  const hash = await bcrypt.hash(password, 12);

  const admin = await prisma.admin.upsert({
    where: { email },
    update: { password: hash },
    create: {
      id: newId(),
      email,
      password: hash,
      name: 'Super Admin',
      status: 'active',
    },
  });

  console.log(`Seeded admin: ${admin.email} (id: ${admin.id})`);
}

export async function seedAdminRole(prisma: PrismaClient, newId: () => string): Promise<void> {
  // Find the seeded admin specifically by email (NOT findFirst — older DBs may
  // have multiple admin rows and we don't want to attach super_admin to whoever
  // happened to come back first).
  const email = process.env['SEED_ADMIN_EMAIL'];
  if (!email) return;
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) return;

  const superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });
  if (!superAdminRole) return;

  await prisma.adminRole.upsert({
    where: { adminId_roleId: { adminId: admin.id, roleId: superAdminRole.id } },
    update: {},
    create: { id: newId(), adminId: admin.id, roleId: superAdminRole.id },
  });
  console.log(`Assigned super_admin role to seed admin (${email})`);
}
