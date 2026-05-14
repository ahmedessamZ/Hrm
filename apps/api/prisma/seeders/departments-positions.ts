import type { PrismaClient } from '@prisma/client';

const DEPARTMENTS: { name: string; positions: string[] }[] = [
  { name: 'Engineering',     positions: ['Backend Developer', 'Frontend Developer', 'DevOps Engineer', 'QA Engineer', 'Mobile Developer'] },
  { name: 'Product',         positions: ['Product Manager', 'Product Designer', 'Business Analyst'] },
  { name: 'Design',          positions: ['UI/UX Designer', 'Graphic Designer', 'Motion Designer'] },
  { name: 'Marketing',       positions: ['Marketing Manager', 'Content Writer', 'SEO Specialist', 'Social Media Manager'] },
  { name: 'Sales',           positions: ['Sales Manager', 'Account Executive', 'Business Development Representative'] },
  { name: 'Finance',         positions: ['Financial Analyst', 'Accountant', 'Finance Manager'] },
  { name: 'Human Resources', positions: ['HR Manager', 'Recruiter', 'HR Specialist'] },
  { name: 'Operations',      positions: ['Operations Manager', 'Project Manager', 'Office Manager'] },
];

export async function seedDepartmentsAndPositions(prisma: PrismaClient, newId: () => string): Promise<void> {
  let totalDepts = 0;
  let totalPositions = 0;

  for (const { name, positions } of DEPARTMENTS) {
    const dept = await prisma.department.upsert({
      where:  { name },
      update: {},
      create: { id: newId(), name },
    });
    totalDepts++;

    for (const posName of positions) {
      await prisma.position.upsert({
        where:  { name_departmentId: { name: posName, departmentId: dept.id } },
        update: {},
        create: { id: newId(), name: posName, departmentId: dept.id },
      });
      totalPositions++;
    }
  }

  console.log(`Departments seeded — ${totalDepts} upserted`);
  console.log(`Positions seeded — ${totalPositions} upserted`);
}
