import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EmployeeIdService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      // Acquire advisory lock to prevent concurrent duplicate generation
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('empid:EMP'))`;

      // Find the highest existing employee_id (sort by numeric part as integer)
      const result = await tx.$queryRaw<{ max_num: number }[]>`
        SELECT COALESCE(MAX(CAST(SUBSTRING(employee_id FROM 5) AS INTEGER)), 0) AS max_num
        FROM employees
        WHERE employee_id LIKE 'EMP-%'
      `;

      const maxNum = result[0]?.max_num ?? 0;
      const nextNum = maxNum + 1;

      return `EMP-${String(nextNum).padStart(4, '0')}`;
    });
  }
}
