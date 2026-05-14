import { PrismaService } from '../../src/prisma/prisma.service';
import { generateId } from '../../src/common/id/generate-id';
import { SEEDS } from './seeds';
import * as bcrypt from 'bcryptjs';

export async function seedMinimalFixtures(prisma: PrismaService | import('@prisma/client').PrismaClient): Promise<void> {
  const p = prisma as PrismaService;

  await p.admin.upsert({
    where: { id: SEEDS.admin.id },
    update: {},
    create: {
      id: SEEDS.admin.id,
      name: 'Test Admin',
      email: SEEDS.admin.email,
      password: await bcrypt.hash(SEEDS.admin.password, 10),
      status: 'active',
    },
  });

  await p.department.upsert({
    where: { id: SEEDS.department.id },
    update: {},
    create: {
      id: SEEDS.department.id,
      name: SEEDS.department.name,
    },
  });

  await p.position.upsert({
    where: { id: SEEDS.position.id },
    update: {},
    create: {
      id: SEEDS.position.id,
      name: SEEDS.position.title,
      departmentId: SEEDS.department.id,
    },
  });

  await p.workPlan.upsert({
    where: { id: SEEDS.workPlan.id },
    update: {},
    create: {
      id: SEEDS.workPlan.id,
      name: SEEDS.workPlan.name,
      startTime: new Date('1970-01-01T09:00:00.000Z'),
      endTime: new Date('1970-01-01T17:00:00.000Z'),
      workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      isDefault: true,
      isActive: true,
    },
  });

  await p.employee.upsert({
    where: { id: SEEDS.employee.id },
    update: {},
    create: {
      id: SEEDS.employee.id,
      employeeId: 'EMP-0001',
      name: 'Test Employee',
      email: SEEDS.employee.email,
      password: await bcrypt.hash(SEEDS.employee.password, 10),
      phone: '+201000000001',
      gender: 'male',
      contractType: 'fulltime',
      companyDateOfJoining: new Date('2023-01-01'),
      departmentId: SEEDS.department.id,
      positionId: SEEDS.position.id,
      status: 'active',
    },
  });
}

export async function createTestAttendance(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = generateId();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  await prisma.attendance.create({
    data: {
      id,
      employeeId: SEEDS.employee.id,
      date: today,
      checkInTime: new Date(),
      isManual: false,
      lateMinutes: 0,
      ...overrides,
    },
  });
  return id;
}

export async function createTestAsset(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = SEEDS.asset.id;
  await prisma.asset.upsert({
    where: { id },
    update: {},
    create: {
      id,
      assetId: 'AST000001',
      name: 'Test Laptop',
      serialNumber: SEEDS.asset.serial_number,
      category: 'Electronics',
      status: 'available',
      condition: 'excellent',
      ...overrides,
    },
  });
  return id;
}

export async function createTestFolder(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = generateId();
  await prisma.folder.create({
    data: {
      id,
      name: `Test Folder ${id.slice(0, 6)}`,
      createdBy: SEEDS.admin.id,
      ...overrides,
    },
  });
  return id;
}

export async function createTestDocument(
  prisma: PrismaService,
  folderId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const fileId = generateId();
  const docId = generateId();

  await prisma.file.create({
    data: {
      id: fileId,
      originalName: 'test-doc.pdf',
      mimeType: 'application/pdf',
      size: 1024,
      disk: 'local',
      path: `/uploads-test/${fileId}.pdf`,
      collection: 'documents',
    },
  });

  await prisma.document.create({
    data: {
      id: docId,
      title: `Test Document ${docId.slice(0, 6)}`,
      folderId,
      fileId,
      createdBy: SEEDS.admin.id,
      ...overrides,
    },
  });
  return docId;
}

export async function createTestHoliday(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = generateId();
  await prisma.holiday.create({
    data: {
      id,
      name: `Test Holiday ${id.slice(0, 6)}`,
      date: new Date('2026-12-25'),
      type: 'public',
      ...overrides,
    },
  });
  return id;
}

export async function createTestMedicalRecord(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = generateId();
  await prisma.medicalRecord.create({
    data: {
      id,
      employeeId: SEEDS.employee.id,
      insuranceStatus: 'not_applicable',
      insuranceRelation: 'self',
      annualCost: 0,
      monthlyCost: 0,
      ...overrides,
    },
  });
  return id;
}

export async function createTestNotification(
  prisma: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = generateId();
  await prisma.notification.create({
    data: {
      id,
      title: 'Test Notification',
      body: 'Test notification body',
      type: 'announcement',
      targetType: 'all',
      targetIds: [],
      sentById: SEEDS.admin.id,
      recipientsCount: 0,
      ...overrides,
    },
  });
  return id;
}
