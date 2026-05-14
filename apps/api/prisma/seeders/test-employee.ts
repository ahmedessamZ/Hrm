import type { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

// Dev-only convenience: a default employee for testing the /portal side end-to-end.
// Email/password come from env so they aren't accidental in production deployments;
// if not set, the seeder is a no-op.
export async function seedTestEmployee(prisma: PrismaClient, newId: () => string): Promise<void> {
  const email = process.env['SEED_EMPLOYEE_EMAIL'];
  const password = process.env['SEED_EMPLOYEE_PASSWORD'];
  if (!email || !password) {
    console.log('Skipped employee seed: SEED_EMPLOYEE_EMAIL / SEED_EMPLOYEE_PASSWORD not set');
    return;
  }

  // Pin to the first seeded department + one of its positions.
  const department = await prisma.department.findUnique({ where: { name: 'Engineering' } });
  if (!department) {
    console.log('Skipped employee seed: Engineering department not found (seed departments first)');
    return;
  }
  const position = await prisma.position.findFirst({
    where: { departmentId: department.id, name: 'Backend Developer' },
  });
  if (!position) {
    console.log('Skipped employee seed: Backend Developer position not found');
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  const EMPLOYEE_ID = 'EMP-DEV-001';

  // Find by email OR the well-known employeeId — handles the case where the env
  // email was changed but a row with EMP-DEV-001 already exists from a prior seed.
  const existing = await prisma.employee.findFirst({
    where: { OR: [{ email }, { employeeId: EMPLOYEE_ID }] },
  });

  const employee = existing
    ? await prisma.employee.update({
        where: { id: existing.id },
        data: { email, password: hash, status: 'active' },
      })
    : await prisma.employee.create({
        data: {
          id: newId(),
          employeeId: EMPLOYEE_ID,
          name: 'Dev Employee',
          email,
          password: hash,
          phone: '+201000000001',
          gender: 'male',
          contractType: 'fulltime',
          companyDateOfJoining: new Date('2024-01-01'),
          departmentId: department.id,
          positionId: position.id,
          status: 'active',
        },
      });

  console.log(`Seeded employee: ${employee.email} (id: ${employee.id})`);
}
