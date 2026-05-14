import type { PrismaClient } from '@prisma/client';

export async function seedDefaultWorkPlan(prisma: PrismaClient, newId: () => string): Promise<void> {
  const existing = await prisma.workPlan.findFirst({ where: { isDefault: true } });
  if (existing) {
    console.log(`Default work plan already exists: ${existing.name} (id: ${existing.id})`);
    return;
  }

  const plan = await prisma.workPlan.create({
    data: {
      id: newId(),
      name: 'Standard Shift',
      startTime: new Date(Date.UTC(1970, 0, 1, 9, 0, 0)),
      endTime: new Date(Date.UTC(1970, 0, 1, 17, 0, 0)),
      workingDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
      gracePeriodMinutes: 15,
      permissionMinutes: 0,
      isDefault: true,
      isActive: true,
    },
  });
  console.log(`Seeded default work plan: ${plan.name} (id: ${plan.id})`);
}
