import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import type { CreateDepartmentDto, UpdateDepartmentDto } from '@hrm/dto';
import { DepartmentQuery } from './interfaces/department-query.interface';
import { serializeDepartment } from './serializers/department.serializer';
import { serializeDepartmentList } from './serializers/department-list.serializer';

const DEPARTMENT_BASE_INCLUDE = {
  parent: { select: { id: true, name: true } },
  _count: {
    select: {
      employees: { where: { deletedAt: null } },
      positions: { where: { deletedAt: null } },
    },
  },
} as const;

const DEPARTMENT_WITH_CHILDREN_INCLUDE = {
  ...DEPARTMENT_BASE_INCLUDE,
  children: {
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          employees: { where: { deletedAt: null } },
          positions: { where: { deletedAt: null } },
        },
      },
    },
  },
} as const;

const MAX_HIERARCHY_DEPTH = 50;

@Injectable()
export class DepartmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll(query: DepartmentQuery) {
    const { search, parent_id, include_children, is_active, sort_by, sort_order, page, per_page } = query;

    const where: Prisma.DepartmentWhereInput = { deletedAt: null };

    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    if (parent_id === 'null') {
      where.parentId = null;
    } else if (parent_id) {
      where.parentId = parent_id;
    }

    // `is_active` semantics:
    //   undefined → only active (default)
    //   true      → only active (explicit)
    //   false     → only inactive
    //   'all'     → no filter (both)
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

    const include = include_children ? DEPARTMENT_WITH_CHILDREN_INCLUDE : DEPARTMENT_BASE_INCLUDE;

    const [rows, total] = await Promise.all([
      this.prisma.department.findMany({
        where,
        include,
        orderBy,
        skip: (page - 1) * per_page,
        take: per_page,
      }),
      this.prisma.department.count({ where }),
    ]);

    return {
      messageKey: 'department.list_retrieved',
      data: rows.map((row) => serializeDepartmentList(row as never)),
      meta: {
        page,
        limit: per_page,
        total,
        totalPages: Math.ceil(total / per_page) || 1,
      },
    };
  }

  async findOne(id: string, includeChildren = false) {
    const include = includeChildren ? DEPARTMENT_WITH_CHILDREN_INCLUDE : DEPARTMENT_BASE_INCLUDE;

    const row = await this.prisma.department.findFirst({
      where: { id, deletedAt: null },
      include,
    });
    if (!row) throw new NotFoundException({ messageKey: 'department.not_found' });

    return {
      messageKey: 'department.retrieved',
      data: serializeDepartment(row as never),
    };
  }

  async create(dto: CreateDepartmentDto) {
    await this.assertNameUnique(dto.name);

    if (dto.parent_id) {
      await this.assertParentExists(dto.parent_id);
    }

    const row = await this.prisma.department.create({
      data: {
        id: this.idGen.generate(),
        name: dto.name,
        description: dto.description ?? null,
        parentId: dto.parent_id ?? null,
        isActive: dto.is_active ?? true,
      },
      include: DEPARTMENT_BASE_INCLUDE,
    });

    return {
      messageKey: 'department.created',
      data: serializeDepartment(row as never),
    };
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    const existing = await this.prisma.department.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'department.not_found' });

    if (dto.name && dto.name.toLowerCase() !== existing.name.toLowerCase()) {
      await this.assertNameUnique(dto.name, id);
    }

    if (dto.parent_id !== undefined) {
      if (dto.parent_id === null) {
        // Accepted — clears parent
      } else {
        if (dto.parent_id === id) {
          throw new ConflictException({
            message: 'Cannot set parent to self or descendant',
            errors: { parent_id: ['Cannot set parent to self or descendant'] },
          });
        }
        await this.assertParentExists(dto.parent_id);
        const ancestors = await this.getAncestorIds(dto.parent_id);
        if (ancestors.includes(id)) {
          throw new ConflictException({
            message: 'Cannot set parent to self or descendant',
            errors: { parent_id: ['Cannot set parent to self or descendant'] },
          });
        }
      }
    }

    const row = await this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.parent_id !== undefined && { parentId: dto.parent_id }),
        ...(dto.is_active !== undefined && { isActive: dto.is_active }),
      },
      include: DEPARTMENT_BASE_INCLUDE,
    });

    return {
      messageKey: 'department.updated',
      data: serializeDepartment(row as never),
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.department.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'department.not_found' });

    const [employeesCount, childrenCount, positionsCount] = await Promise.all([
      this.prisma.employee.count({ where: { departmentId: id, deletedAt: null } }),
      this.prisma.department.count({ where: { parentId: id, deletedAt: null } }),
      this.prisma.position.count({ where: { departmentId: id, deletedAt: null } }),
    ]);

    if (employeesCount > 0 || childrenCount > 0 || positionsCount > 0) {
      const errors: Record<string, number> = {};
      if (employeesCount > 0) errors.employees_count = employeesCount;
      if (childrenCount > 0) errors.children_count = childrenCount;
      if (positionsCount > 0) errors.positions_count = positionsCount;

      throw new ConflictException({
        message: 'Cannot delete department — references exist',
        errors,
      });
    }

    await this.prisma.department.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return {
      messageKey: 'department.deleted',
      data: null,
    };
  }

  private async assertNameUnique(name: string, excludeId?: string): Promise<void> {
    const conflict = await this.prisma.department.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        deletedAt: null,
        ...(excludeId && { NOT: { id: excludeId } }),
      },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictException({
        messageKey: 'department.name_exists',
        errors: { name: ['A department with this name already exists'] },
      });
    }
  }

  /**
   * Asserts that a proposed parent department exists and is not soft-deleted.
   *
   * NOTE: This throws `ConflictException` (409), not `UnprocessableEntityException` (422),
   * which differs from how `employee.service.ts` handles invalid FK references.
   * Rationale: the Zod schema has already validated that `parent_id` is a well-formed UUID,
   * so this is a referential / state conflict (the parent may have been deleted between
   * the client rendering the dropdown and the submit), not an input-format error. 409
   * is consistent with the sibling delete-protection and circular-reference checks in
   * this service, and is documented in the M05 spec.
   */
  private async assertParentExists(parentId: string): Promise<void> {
    const parent = await this.prisma.department.findFirst({
      where: { id: parentId, deletedAt: null },
      select: { id: true },
    });
    if (!parent) {
      throw new ConflictException({
        message: 'Parent department not found',
        errors: { parent_id: ['Parent department does not exist or has been deleted'] },
      });
    }
  }

  /**
   * Walks the parent chain upward and returns the list of ancestor ids
   * (excluding the starting id). Bounded by MAX_HIERARCHY_DEPTH.
   */
  private async getAncestorIds(startId: string): Promise<string[]> {
    const ancestors: string[] = [];
    let currentId: string | null = startId;
    const seen = new Set<string>();

    for (let depth = 0; depth < MAX_HIERARCHY_DEPTH && currentId; depth++) {
      if (seen.has(currentId)) break; // safety guard against pre-existing cycles
      seen.add(currentId);

      const row: { parentId: string | null } | null = await this.prisma.department.findFirst({
        where: { id: currentId, deletedAt: null },
        select: { parentId: true },
      });

      const parentId: string | null = row?.parentId ?? null;
      if (!parentId) break;

      ancestors.push(parentId);
      currentId = parentId;
    }

    return ancestors;
  }
}
