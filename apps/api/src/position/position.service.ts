import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import type { CreatePositionDto, UpdatePositionDto } from '@hrm/dto';
import { PositionQuery } from './interfaces/position-query.interface';
import { serializePosition } from './serializers/position.serializer';

const POSITION_INCLUDE = {
  department: { select: { id: true, name: true } },
  _count: {
    select: {
      employees: { where: { deletedAt: null } },
    },
  },
} as const;

@Injectable()
export class PositionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  /**
   * Lists positions under a department after asserting the department exists
   * and is not soft-deleted (returns 404 otherwise). Inactive departments are
   * still listable — deactivation hides them from the default dept list, but
   * their historical positions remain visible to admins.
   */
  async findByDepartment(departmentId: string, query: PositionQuery) {
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, deletedAt: null },
      select: { id: true },
    });
    if (!dept) throw new NotFoundException({ messageKey: 'department.not_found' });
    return this.findAll({ ...query, department_id: departmentId });
  }

  async findAll(query: PositionQuery) {
    const { search, department_id, is_active, sort_by, sort_order, page, per_page } = query;

    const where: Prisma.PositionWhereInput = { deletedAt: null };

    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }
    if (department_id) {
      where.departmentId = department_id;
    }

    if (is_active === 'all') {
      // no filter
    } else if (is_active === false) {
      where.isActive = false;
    } else {
      where.isActive = true;
    }

    const sortFieldMap: Record<string, string> = {
      name: 'name',
      created_at: 'createdAt',
    };
    const orderBy = { [sortFieldMap[sort_by] || 'createdAt']: sort_order };

    const [rows, total] = await Promise.all([
      this.prisma.position.findMany({
        where,
        include: POSITION_INCLUDE,
        orderBy,
        skip: (page - 1) * per_page,
        take: per_page,
      }),
      this.prisma.position.count({ where }),
    ]);

    return {
      messageKey: 'position.list_retrieved',
      data: rows.map((row) => serializePosition(row as never)),
      meta: {
        page,
        limit: per_page,
        total,
        totalPages: Math.ceil(total / per_page) || 1,
      },
    };
  }

  async findOne(id: string) {
    const row = await this.prisma.position.findFirst({
      where: { id, deletedAt: null },
      include: POSITION_INCLUDE,
    });
    if (!row) throw new NotFoundException({ messageKey: 'position.not_found' });

    return {
      messageKey: 'position.retrieved',
      data: serializePosition(row as never),
    };
  }

  async create(dto: CreatePositionDto) {
    await this.assertDepartmentUsable(dto.department_id);
    await this.assertNameUniqueInDepartment(dto.name, dto.department_id);

    const row = await this.prisma.position.create({
      data: {
        id: this.idGen.generate(),
        name: dto.name,
        description: dto.description ?? null,
        departmentId: dto.department_id,
        isActive: dto.is_active ?? true,
      },
      include: POSITION_INCLUDE,
    });

    return {
      messageKey: 'position.created',
      data: serializePosition(row as never),
    };
  }

  async update(id: string, dto: UpdatePositionDto) {
    const existing = await this.prisma.position.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'position.not_found' });

    const targetDepartmentId = dto.department_id ?? existing.departmentId;
    if (dto.department_id && dto.department_id !== existing.departmentId) {
      await this.assertDepartmentUsable(dto.department_id);
    }

    if (
      (dto.name && dto.name.toLowerCase() !== existing.name.toLowerCase()) ||
      (dto.department_id && dto.department_id !== existing.departmentId)
    ) {
      await this.assertNameUniqueInDepartment(
        dto.name ?? existing.name,
        targetDepartmentId,
        id,
      );
    }

    const row = await this.prisma.position.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.department_id !== undefined && { departmentId: dto.department_id }),
        ...(dto.is_active !== undefined && { isActive: dto.is_active }),
      },
      include: POSITION_INCLUDE,
    });

    return {
      messageKey: 'position.updated',
      data: serializePosition(row as never),
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.position.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'position.not_found' });

    const employeesCount = await this.prisma.employee.count({
      where: { positionId: id, deletedAt: null },
    });

    if (employeesCount > 0) {
      throw new ConflictException({
        messageKey: 'position.has_employees',
        errors: { employees_count: employeesCount },
      });
    }

    await this.prisma.position.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return {
      messageKey: 'position.deleted',
      data: null,
    };
  }

  private async assertDepartmentUsable(departmentId: string): Promise<void> {
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, deletedAt: null },
      select: { id: true, isActive: true },
    });
    if (!dept) {
      throw new ConflictException({
        messageKey: 'department.not_found',
        errors: { department_id: ['Department does not exist or has been deleted'] },
      });
    }
    if (!dept.isActive) {
      throw new ConflictException({
        messageKey: 'position.department_inactive',
        errors: { department_id: ['Department is inactive and cannot accept new positions'] },
      });
    }
  }

  private async assertNameUniqueInDepartment(
    name: string,
    departmentId: string,
    excludeId?: string,
  ): Promise<void> {
    const conflict = await this.prisma.position.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        departmentId,
        deletedAt: null,
        ...(excludeId && { NOT: { id: excludeId } }),
      },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictException({
        messageKey: 'position.name_exists_in_dept',
        errors: { name: ['A position with this name already exists in the department'] },
      });
    }
  }
}
