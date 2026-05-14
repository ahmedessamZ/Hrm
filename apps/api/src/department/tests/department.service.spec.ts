import { ConflictException, NotFoundException } from '@nestjs/common';
import { DepartmentService } from '../department.service';

describe('DepartmentService', () => {
  let service: DepartmentService;
  let prisma: Record<string, any>;

  const makeDepartmentRow = (overrides: Partial<Record<string, any>> = {}) => ({
    id: overrides.id ?? 'dept-1',
    name: overrides.name ?? 'Engineering',
    description: overrides.description ?? null,
    parentId: overrides.parentId ?? null,
    isActive: overrides.isActive ?? true,
    createdAt: overrides.createdAt ?? new Date('2026-04-19T10:00:00Z'),
    updatedAt: overrides.updatedAt ?? new Date('2026-04-19T10:00:00Z'),
    deletedAt: overrides.deletedAt ?? null,
    parent: overrides.parent ?? null,
    _count: overrides._count ?? { employees: 0, positions: 0 },
    ...(overrides.children !== undefined && { children: overrides.children }),
  });

  beforeEach(() => {
    prisma = {
      department: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      employee: {
        count: jest.fn().mockResolvedValue(0),
      },
      position: {
        count: jest.fn().mockResolvedValue(0),
      },
    };

    service = new DepartmentService(prisma as never, { generate: () => 'generated-id' } as never);
  });

  const baseQuery = {
    search: undefined,
    parent_id: undefined,
    include_children: false,
    is_active: undefined,
    sort_by: 'created_at' as const,
    sort_order: 'desc' as const,
    page: 1,
    per_page: 15,
  };

  describe('findAll', () => {
    it('paginates and excludes soft-deleted rows', async () => {
      prisma.department.findMany.mockResolvedValue([makeDepartmentRow()]);
      prisma.department.count.mockResolvedValue(1);

      const result = await service.findAll(baseQuery);

      expect(prisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null, isActive: true }),
          skip: 0,
          take: 15,
        }),
      );
      expect(result.meta).toEqual({ page: 1, limit: 15, total: 1, totalPages: 1 });
      expect(result.data).toHaveLength(1);
    });

    it('applies case-insensitive search on name', async () => {
      await service.findAll({ ...baseQuery, search: 'eng' });
      expect(prisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'eng', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('returns only active by default', async () => {
      await service.findAll(baseQuery);
      const call = prisma.department.findMany.mock.calls[0][0];
      expect(call.where.isActive).toBe(true);
    });

    it('returns only inactive when is_active=false', async () => {
      await service.findAll({ ...baseQuery, is_active: false });
      expect(prisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ isActive: false }),
        }),
      );
    });

    it("applies no is_active filter when 'all'", async () => {
      await service.findAll({ ...baseQuery, is_active: 'all' } as never);
      const call = prisma.department.findMany.mock.calls[0][0];
      expect(call.where.isActive).toBeUndefined();
    });

    it("filters root-only when parent_id='null'", async () => {
      await service.findAll({ ...baseQuery, parent_id: 'null' } as never);
      expect(prisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ parentId: null }),
        }),
      );
    });

    it('filters by parent_id (US3)', async () => {
      const parentId = '11111111-1111-1111-1111-111111111111';
      await service.findAll({ ...baseQuery, parent_id: parentId });
      expect(prisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ parentId }),
        }),
      );
    });

    it('includes children when include_children=true (US3)', async () => {
      prisma.department.findMany.mockResolvedValue([
        makeDepartmentRow({
          children: [
            { id: 'c1', name: 'Backend', _count: { employees: 6, positions: 3 } },
          ],
        }),
      ]);
      prisma.department.count.mockResolvedValue(1);

      const result = await service.findAll({ ...baseQuery, include_children: true });
      expect(result.data[0].children).toEqual([
        { id: 'c1', name: 'Backend', employees_count: 6, positions_count: 3 },
      ]);
    });
  });

  describe('findOne', () => {
    it('returns 404 when missing or soft-deleted', async () => {
      prisma.department.findFirst.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns department detail', async () => {
      prisma.department.findFirst.mockResolvedValue(makeDepartmentRow());
      const result = await service.findOne('dept-1');
      expect(result.data.id).toBe('dept-1');
      expect(result.data.parent).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a department and serializes the result', async () => {
      prisma.department.findFirst.mockResolvedValue(null);
      prisma.department.create.mockResolvedValue(makeDepartmentRow({ id: 'new' }));

      const result = await service.create({ name: 'Engineering' } as never);

      expect(result.messageKey).toBe('department.created');
      expect(result.data.id).toBe('new');
    });

    it('rejects duplicate name case-insensitive', async () => {
      prisma.department.findFirst.mockResolvedValueOnce({ id: 'other' });
      await expect(service.create({ name: 'engineering' } as never)).rejects.toMatchObject({
        response: expect.objectContaining({
          errors: expect.objectContaining({ name: expect.any(Array) }),
        }),
      });
    });

    it('accepts a valid parent_id (US3)', async () => {
      prisma.department.findFirst
        .mockResolvedValueOnce(null) // name uniqueness check
        .mockResolvedValueOnce({ id: 'parent' }); // parent exists check
      prisma.department.create.mockResolvedValue(makeDepartmentRow({ parentId: 'parent' }));

      await expect(
        service.create({ name: 'Child', parent_id: 'parent' } as never),
      ).resolves.toBeDefined();
    });

    it('rejects soft-deleted parent (US3)', async () => {
      prisma.department.findFirst
        .mockResolvedValueOnce(null) // name uniqueness check
        .mockResolvedValueOnce(null); // parent NOT found

      await expect(
        service.create({ name: 'Child', parent_id: 'gone' } as never),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('rejects duplicate name conflict excluding self', async () => {
      prisma.department.findFirst
        .mockResolvedValueOnce(makeDepartmentRow({ id: 'self', name: 'Old' })) // existing
        .mockResolvedValueOnce({ id: 'other' }); // uniqueness conflict

      await expect(
        service.update('self', { name: 'Taken' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects setting parent_id to own id (US3)', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(
        makeDepartmentRow({ id: 'self' }),
      );

      await expect(
        service.update('self', { parent_id: 'self' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects setting parent_id to a descendant (US3)', async () => {
      // Hierarchy: A -> B -> C. Attempt: set A.parent = C (would cycle)
      prisma.department.findFirst
        .mockResolvedValueOnce(makeDepartmentRow({ id: 'A' })) // existing
        .mockResolvedValueOnce({ id: 'C' }) // parent exists
        .mockResolvedValueOnce({ parentId: 'B' }) // ancestor walk from C
        .mockResolvedValueOnce({ parentId: 'A' }) // B's parent is A
        .mockResolvedValueOnce({ parentId: null }); // A's parent is null

      await expect(
        service.update('A', { parent_id: 'C' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('updates name and returns serialized result', async () => {
      prisma.department.findFirst
        .mockResolvedValueOnce(makeDepartmentRow({ id: 'd1', name: 'Old' })) // existing
        .mockResolvedValueOnce(null); // uniqueness ok
      prisma.department.update.mockResolvedValue(makeDepartmentRow({ id: 'd1', name: 'New' }));

      const result = await service.update('d1', { name: 'New' } as never);
      expect(result.data.name).toBe('New');
    });
  });

  describe('remove', () => {
    it('returns 404 for missing department', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(null);
      await expect(service.remove('ghost')).rejects.toThrow(NotFoundException);
    });

    it('blocks with 409 when employees exist', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(makeDepartmentRow({ id: 'd1' }));
      prisma.employee.count.mockResolvedValue(5);

      try {
        await service.remove('d1');
        fail('expected ConflictException');
      } catch (e: any) {
        expect(e).toBeInstanceOf(ConflictException);
        expect(e.response.errors).toEqual({ employees_count: 5 });
      }
    });

    it('blocks with 409 when children exist (US3)', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(makeDepartmentRow({ id: 'd1' }));
      prisma.employee.count.mockResolvedValue(0);
      prisma.department.count.mockResolvedValue(2); // 2 children
      prisma.position.count.mockResolvedValue(0);

      try {
        await service.remove('d1');
        fail('expected ConflictException');
      } catch (e: any) {
        expect(e.response.errors).toEqual({ children_count: 2 });
      }
    });

    it('blocks with 409 when positions exist', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(makeDepartmentRow({ id: 'd1' }));
      prisma.employee.count.mockResolvedValue(0);
      prisma.department.count.mockResolvedValue(0);
      prisma.position.count.mockResolvedValue(3);

      try {
        await service.remove('d1');
        fail('expected ConflictException');
      } catch (e: any) {
        expect(e.response.errors).toEqual({ positions_count: 3 });
      }
    });

    it('soft-deletes when no references exist', async () => {
      prisma.department.findFirst.mockResolvedValueOnce(makeDepartmentRow({ id: 'd1' }));
      prisma.employee.count.mockResolvedValue(0);
      prisma.department.count.mockResolvedValue(0);
      prisma.position.count.mockResolvedValue(0);
      prisma.department.update.mockResolvedValue({ ...makeDepartmentRow({ id: 'd1' }), deletedAt: new Date() });

      const result = await service.remove('d1');

      expect(prisma.department.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'd1' },
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
      expect(result.messageKey).toBe('department.deleted');
      expect(result.data).toBeNull();
    });
  });
});
