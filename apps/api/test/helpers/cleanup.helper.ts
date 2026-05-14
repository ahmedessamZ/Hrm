import { PrismaService } from '../../src/prisma/prisma.service';
import { seedMinimalFixtures } from './factory.helper';
import { ROLES } from '../../src/rbac/constants/roles';
import { generateId } from '../../src/common/id/generate-id';
import { SEEDS } from './seeds';

export async function truncateAllTables(
  prisma: PrismaService | import('@prisma/client').PrismaClient,
): Promise<void> {
  const p = prisma as PrismaService;

  // Delete in FK-safe order — children before parents
  await p.passwordResetToken.deleteMany({});
  await p.refreshToken.deleteMany({});
  await p.notificationRead.deleteMany({});
  await p.notification.deleteMany({});
  await p.medicalRecord.deleteMany({});
  await p.requestAttachment.deleteMany({});
  await p.request.deleteMany({});
  await p.vacationType.deleteMany({});
  await p.attendanceType.deleteMany({});
  await p.attendanceAudit.deleteMany({});
  await p.attendance.deleteMany({});
  await p.employeeWorkPlan.deleteMany({});
  await p.workPlan.deleteMany({});
  await p.document.deleteMany({}).catch(() => {});
  await p.folder.deleteMany({}).catch(() => {});
  await p.file.deleteMany({});
  await p.asset.deleteMany({});
  await p.holiday.deleteMany({});
  await p.deviceToken.deleteMany({});
  await p.qrCode.deleteMany({});
  await p.adminRole.deleteMany({});

  // Delete temp admins/roles created by tests (keep SEEDS admin intact if re-seeded)
  await p.admin.deleteMany({ where: { email: { contains: '@test.hrm' }, NOT: { email: 'admin@test.hrm' } } }).catch(() => {});
  await p.role.deleteMany({ where: { isSystem: false } }).catch(() => {});

  await p.employee.deleteMany({});
  await p.position.deleteMany({});
  await p.department.deleteMany({});
  await p.admin.deleteMany({});
  // Permissions and system roles survive — they are static reference data
}

export async function reseedFixtures(
  prisma: PrismaService,
): Promise<void> {
  await seedMinimalFixtures(prisma);
  // Re-assign test admin to hr_manager so permission-gated endpoints work after truncation
  const hrManagerRole = await prisma.role.findUnique({ where: { name: ROLES.HR_MANAGER } });
  if (hrManagerRole) {
    await prisma.adminRole.upsert({
      where: { adminId_roleId: { adminId: SEEDS.admin.id, roleId: hrManagerRole.id } },
      update: {},
      create: { id: generateId(), adminId: SEEDS.admin.id, roleId: hrManagerRole.id },
    });
  }
}
