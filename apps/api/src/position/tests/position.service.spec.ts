import { ConflictException, NotFoundException } from '@nestjs/common';
import { PositionService } from '../position.service';

describe('PositionService', () => {
  let service: PositionService;
  let prisma: Record<string, any>;

  const makePositionRow = (overrides: Partial<Record<string, any>> = {}) => ({
    id: overrides.id ?? 'pos-1',
    name: overrides.name ?? 'Backend Developer',
    description: overrides.description ?? null,
    departmentId: overrides.departmentId ?? 'dept-1',
    isActive: overrides.isActive ?? true,
    createdAt: overrides.createdAt ?? new Date('2026-04-19T10:00:00Z'),
    updatedAt: overrides.updatedAt ?? new Date('2026-04-19T10:00:00Z'),
    deletedAt: overrides.deletedAt ?? null,
    department: overrides.department ?? { id: 'dept-1', name: 'Engineering' },
    _count: overrides._count ?? { employees: 0 },
  });

  beforeEach(() => {
    prisma = {
      position: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      department: {
        findFirst: jest.fn(),
      },
      employee: {
        count: jest.fn().mockResolvedValue(0),
      },
    };

    service = new PositionService(prisma as never, { generate: () => 'generated-id' } as never);
  });

  const baseQuery = {
    search: undefined,
    department_id: undefined,
    is_active: undefined,
    sort_by: 'created_at' as const,
    sort_order: 'desc' as const,
    page: 1,
    per_page: 15,
  };

  describe('findAll', () => {
    it('paginates and excludes soft-deleted rows', async () => {
      prisma.position.findMany.mockResolvedValue([makePositionRow()]);
      prisma.position.count.mockResolvedValue(1);

      const result = await service.findAll(baseQuery);
      expect(prisma.position.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null, isActive: true }),
          skip: 0,
          take: 15,
        }),
      );
      expect(result.meta).toEqual({ page: 1, limit: 15, total: 1, totalPages: 1 });
    });

    it('filters by department_id', async () => {
      await service.findAll({ ...baseQuery, department_id: 'dept-abc' });
      expect(prisma.position.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ departmentId: 'dept-abc' }),
        }),
      );
    });

    it("applies no is_active filter when 'all'", async () => {
      await service.findAll({ ...baseQuery, is_active: 'all' } as never);
      const call = prisma.position.findMany.mock.calls[0][0];
      expect(call.where.isActive).toBeUndefined();
    });
  });

  describe('findOne', () => {
    it('returns 404 when missing', async () => {
      prisma.position.findFirst.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByDepartment', () => {
    it('returns 404 when department is missing or soft-deleted', async () => {
      prisma.department.findFirst.mockResolvedValue(null);
      await expect(service.findByDepartment('ghost', baseQuery)).rejects.toThrow(NotFoundException);
    });

    it('lists positions scoped to the department when it exists', async () => {
      prisma.department.findFirst.mockResolvedValue({ id: 'dept-1' });
      prisma.position.findMany.mockResolvedValue([makePositionRow()]);
      prisma.position.count.mockResolvedValue(1);

      await service.findByDepartment('dept-1', baseQuery);

      expect(prisma.position.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ departmentId: 'dept-1' }),
        }),
      );
    });
  });

  describe('create', () => {
    it('creates when department is active and name unique', async () => {
      prisma.department.findFirst.mockResolvedValueOnce({ id: 'dept-1', isActive: true });
      prisma.position.findFirst.mockResolvedValue(null);
      prisma.position.create.mockResolvedValue(makePositionRow());

      const result = await service.create({
        name: 'Backend Developer',
        department_id: 'dept-1',
      } as never);

      expect(result.messageKey).toBe('position.created');
    });

    it('rejects duplicate name within same department (409)', async () => {
      prisma.department.findFirst.mockResolvedValueOnce({ id: 'dept-1', isActive: true });
      prisma.position.findFirst.mockResolvedValueOnce({ id: 'other' });

      await expect(
        service.create({ name: 'dup', department_id: 'dept-1' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects missing department (409)', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.create({ name: 'x', department_id: 'ghost' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects inactive department (409)', async () => {
      prisma.department.findFirst.mockResolvedValueOnce({ id: 'dept-1', isActive: false });

      await expect(
        service.create({ name: 'x', department_id: 'dept-1' } as never),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          errors: expect.objectContaining({ department_id: expect.any(Array) }),
        }),
      });
    });
  });

  describe('update', () => {
    it('rejects duplicate name in target department (409)', async () => {
      prisma.position.findFirst
        .mockResolvedValueOnce(makePositionRow({ id: 'p1', name: 'Old', departmentId: 'dept-1' })) // existing
        .mockResolvedValueOnce({ id: 'other' }); // conflict

      await expect(
        service.update('p1', { name: 'Taken' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('updates and returns serialized result', async () => {
      prisma.position.findFirst
        .mockResolvedValueOnce(makePositionRow({ id: 'p1', name: 'Old' }))
        .mockResolvedValueOnce(null); // uniqueness ok
      prisma.position.update.mockResolvedValue(makePositionRow({ id: 'p1', name: 'New' }));

      const result = await service.update('p1', { name: 'New' } as never);
      expect(result.data.name).toBe('New');
    });
  });

  describe('remove', () => {
    it('returns 404 for missing position', async () => {
      prisma.position.findFirst.mockResolvedValueOnce(null);
      await expect(service.remove('ghost')).rejects.toThrow(NotFoundException);
    });

    it('blocks with 409 when employees are assigned', async () => {
      prisma.position.findFirst.mockResolvedValueOnce(makePositionRow({ id: 'p1' }));
      prisma.employee.count.mockResolvedValue(4);

      try {
        await service.remove('p1');
        fail('expected ConflictException');
      } catch (e: any) {
        expect(e.response.errors).toEqual({ employees_count: 4 });
      }
    });

    it('soft-deletes when no employees', async () => {
      prisma.position.findFirst.mockResolvedValueOnce(makePositionRow({ id: 'p1' }));
      prisma.employee.count.mockResolvedValue(0);
      prisma.position.update.mockResolvedValue({
        ...makePositionRow({ id: 'p1' }),
        deletedAt: new Date(),
      });

      const result = await service.remove('p1');
      expect(prisma.position.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'p1' },
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
      expect(result.messageKey).toBe('position.deleted');
    });
  });
});
