import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { HolidayService } from '../holiday.service';
import { HolidaySerializer } from '../serializers/holiday.serializer';
import { HolidayEmployeeSerializer } from '../serializers/holiday-employee.serializer';

type AnyObj = Record<string, unknown>;

const makeMockPrisma = () =>
  ({
    holiday: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    department: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    employee: {
      // Default: employee exists with no department (company-wide-only result).
      findUnique: jest.fn().mockResolvedValue({ departmentId: null }),
    },
    $queryRaw: jest.fn(),
  }) as any;

function makeService(prisma = makeMockPrisma()) {
  return {
    service: new HolidayService(
      prisma,
      new HolidaySerializer(),
      new HolidayEmployeeSerializer(),
      { generate: () => 'generated-id' } as never,
    ),
    prisma,
  };
}

const baseHoliday = {
  id: 'h-1',
  name: 'New Year',
  date: new Date('2025-01-01T00:00:00.000Z'),
  endDate: null,
  description: null,
  type: 'public',
  isRecurring: true,
  isPaid: true,
  departments: null,
  color: '#3B82F6',
  isActive: true,
  createdAt: new Date('2025-01-01'),
  updatedAt: new Date('2025-01-01'),
};

describe('HolidayService', () => {
  beforeEach(() => jest.clearAllMocks());

  // ── list (admin) ─────────────────────────────────────────────────────────
  describe('list', () => {
    it('returns paginated admin list without department filter', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([baseHoliday]);
      prisma.holiday.count.mockResolvedValue(1);

      const result = await service.list({ page: 1, per_page: 20, include_inactive: false });
      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
      expect(prisma.holiday.findMany).toHaveBeenCalled();
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('excludes inactive by default, includes when include_inactive=true', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([]);
      prisma.holiday.count.mockResolvedValue(0);

      await service.list({ page: 1, per_page: 20, include_inactive: false });
      expect(prisma.holiday.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ isActive: true }) }),
      );

      jest.clearAllMocks();
      prisma.holiday.findMany.mockResolvedValue([]);
      prisma.holiday.count.mockResolvedValue(0);

      await service.list({ page: 1, per_page: 20, include_inactive: true });
      const call = prisma.holiday.findMany.mock.calls[0][0];
      expect(call.where).not.toHaveProperty('isActive');
    });

    it('applies year filter as OR(recurring, date-in-year)', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([]);
      prisma.holiday.count.mockResolvedValue(0);

      await service.list({ page: 1, per_page: 20, year: 2025, include_inactive: false });
      const call = prisma.holiday.findMany.mock.calls[0][0];
      expect(call.where.OR).toEqual(
        expect.arrayContaining([
          { isRecurring: true },
          expect.objectContaining({ date: expect.any(Object) }),
        ]),
      );
    });

    it('uses $queryRaw when department_id is present', async () => {
      const { service, prisma } = makeService();
      prisma.$queryRaw
        .mockResolvedValueOnce([{ ...toRaw(baseHoliday) }])
        .mockResolvedValueOnce([{ count: 1n }]);

      const result = await service.list({
        page: 1,
        per_page: 20,
        department_id: '00000000-0000-0000-0000-000000000001',
        include_inactive: false,
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
      expect(prisma.holiday.findMany).not.toHaveBeenCalled();
    });

    it('batches department hydration via a single findMany', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        { ...baseHoliday, id: 'h-a', departments: ['d-1', 'd-2'] },
        { ...baseHoliday, id: 'h-b', departments: ['d-2', 'd-3'] },
      ]);
      prisma.holiday.count.mockResolvedValue(2);
      prisma.department.findMany.mockResolvedValue([
        { id: 'd-1', name: 'Eng' },
        { id: 'd-2', name: 'Design' },
        { id: 'd-3', name: 'Ops' },
      ]);

      const result = await service.list({ page: 1, per_page: 20, include_inactive: false });
      expect(prisma.department.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.department.findMany).toHaveBeenCalledWith({
        where: { id: { in: expect.arrayContaining(['d-1', 'd-2', 'd-3']) } },
      });
      expect(result.data[0].departments).toHaveLength(2);
      expect(result.data[1].departments).toHaveLength(2);
    });
  });

  // ── findById ─────────────────────────────────────────────────────────────
  describe('findById', () => {
    it('throws NotFoundException when missing', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue(null);
      await expect(service.findById('x')).rejects.toThrow(NotFoundException);
    });

    it('returns inactive holiday (detail endpoint does not filter on is_active)', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue({ ...baseHoliday, isActive: false });
      const res = await service.findById('h-1');
      expect(res.is_active).toBe(false);
    });

    it('hydrates departments array', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue({
        ...baseHoliday,
        departments: ['d-1'],
      });
      prisma.department.findMany.mockResolvedValue([{ id: 'd-1', name: 'Eng' }]);
      const res = await service.findById('h-1');
      expect(res.departments).toEqual([{ id: 'd-1', name: 'Eng' }]);
    });
  });

  // ── create ───────────────────────────────────────────────────────────────
  describe('create', () => {
    it('throws UnprocessableEntityException per-index when department UUID not found', async () => {
      const { service, prisma } = makeService();
      prisma.department.findMany.mockResolvedValueOnce([{ id: 'd-1' }]);
      try {
        await service.create({
          name: 'Eng Day',
          date: '2025-06-15',
          type: 'company',
          is_recurring: false,
          is_paid: true,
          color: '#3B82F6',
          is_active: true,
          departments: ['d-1', 'd-missing'],
        } as any);
        fail('Expected UnprocessableEntityException');
      } catch (e: any) {
        expect(e).toBeInstanceOf(UnprocessableEntityException);
        expect(e.response.errors).toEqual({ 'departments.1': ['Department not found'] });
      }
    });

    it('returns meta.warning when a scope-duplicate exists', async () => {
      const { service, prisma } = makeService();
      const created = { ...baseHoliday, id: 'h-new' };
      prisma.holiday.create.mockResolvedValue(created);
      prisma.holiday.findMany.mockResolvedValue([
        { ...baseHoliday, id: 'h-other', departments: null },
      ]);

      const res = await service.create({
        name: 'New Year',
        date: '2025-01-01',
        type: 'public',
        is_recurring: true,
        is_paid: true,
        color: '#3B82F6',
        is_active: true,
      } as any);

      expect(res.warning).toBeDefined();
      expect(res.warning).toMatch(/already exists/);
    });

    it('omits meta.warning when no scope-duplicate', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.create.mockResolvedValue({ ...baseHoliday, id: 'h-new' });
      prisma.holiday.findMany.mockResolvedValue([]);

      const res = await service.create({
        name: 'New Year',
        date: '2025-01-01',
        type: 'public',
        is_recurring: true,
        is_paid: true,
        color: '#3B82F6',
        is_active: true,
      } as any);

      expect(res.warning).toBeUndefined();
    });

    it('considers departments-ordering irrelevant for duplicate detection', async () => {
      const { service, prisma } = makeService();
      prisma.department.findMany.mockResolvedValueOnce([{ id: 'd-1' }, { id: 'd-2' }]);
      prisma.holiday.create.mockResolvedValue({
        ...baseHoliday,
        id: 'h-new',
        departments: ['d-1', 'd-2'],
      });
      prisma.holiday.findMany.mockResolvedValue([
        { ...baseHoliday, id: 'h-other', departments: ['d-2', 'd-1'] },
      ]);

      const res = await service.create({
        name: 'X',
        date: '2025-01-01',
        type: 'company',
        is_recurring: true,
        is_paid: true,
        color: '#3B82F6',
        is_active: true,
        departments: ['d-1', 'd-2'],
      } as any);

      expect(res.warning).toBeDefined();
    });
  });

  // ── update ───────────────────────────────────────────────────────────────
  describe('update', () => {
    it('throws NotFoundException when missing', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue(null);
      await expect(service.update('x', {} as any)).rejects.toThrow(NotFoundException);
    });

    it('throws 422 when end_date is before date (post-merge)', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue({
        ...baseHoliday,
        date: new Date('2025-01-10T00:00:00.000Z'),
        endDate: null,
      });
      await expect(
        service.update('h-1', { end_date: '2025-01-05' } as any),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 422 when recurring=true and end_date crosses years', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue({
        ...baseHoliday,
        date: new Date('2025-12-28T00:00:00.000Z'),
        isRecurring: true,
      });
      await expect(
        service.update('h-1', { end_date: '2026-01-02' } as any),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('can set departments to null to make holiday company-wide', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue({
        ...baseHoliday,
        departments: ['d-1', 'd-2'],
      });
      prisma.holiday.update.mockResolvedValue({ ...baseHoliday, departments: null });

      const res = await service.update('h-1', { departments: null } as any);
      expect(res.departments).toBeNull();
      expect(prisma.holiday.update).toHaveBeenCalled();
    });
  });

  // ── delete ───────────────────────────────────────────────────────────────
  describe('delete', () => {
    it('throws NotFoundException when missing', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue(null);
      await expect(service.delete('x')).rejects.toThrow(NotFoundException);
    });

    it('deletes and returns the id', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findUnique.mockResolvedValue(baseHoliday);
      prisma.holiday.delete.mockResolvedValue(baseHoliday);
      const res = await service.delete('h-1');
      expect(res).toEqual({ id: 'h-1' });
    });
  });

  // ── listForEmployee (Feb 29 + upcoming + multi-day) ──────────────────────
  describe('listForEmployee', () => {
    it('defaults year to current year when not provided', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([]);
      const res = await service.listForEmployee('emp-1', { upcoming: false } as any);
      expect(res.data).toEqual([]);
      expect(prisma.holiday.findMany).toHaveBeenCalled();
    });

    it('resolves recurring Feb 29 → Feb 28 in non-leap year', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          id: 'h-leap',
          name: 'Leap',
          date: new Date('2024-02-29T00:00:00.000Z'),
          isRecurring: true,
        },
      ]);
      const res = await service.listForEmployee('emp-1', {
        year: 2025,
        upcoming: false,
      } as any);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].date).toBe('2025-02-28');
    });

    it('keeps recurring Feb 29 as Feb 29 in a leap year', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          id: 'h-leap',
          name: 'Leap',
          date: new Date('2024-02-29T00:00:00.000Z'),
          isRecurring: true,
        },
      ]);
      const res = await service.listForEmployee('emp-1', {
        year: 2028,
        upcoming: false,
      } as any);
      expect(res.data[0].date).toBe('2028-02-29');
    });

    it('upcoming=true includes in-progress multi-day holiday via end_date', async () => {
      const today = new Date();
      const dateStr = (d: Date): Date =>
        new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const yesterday = dateStr(new Date(today.getTime() - 24 * 3600 * 1000));
      const tomorrow = dateStr(new Date(today.getTime() + 24 * 3600 * 1000));

      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          id: 'h-ongoing',
          name: 'Ongoing',
          date: yesterday,
          endDate: tomorrow,
          isRecurring: false,
        },
      ]);
      const res = await service.listForEmployee('emp-1', {
        year: today.getUTCFullYear(),
        upcoming: true,
      } as any);
      expect(res.data).toHaveLength(1);
    });

    it('upcoming=true excludes strictly past holiday', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          id: 'h-past',
          name: 'Past',
          date: new Date('2000-01-15T00:00:00.000Z'),
          endDate: null,
          isRecurring: false,
        },
      ]);
      const res = await service.listForEmployee('emp-1', {
        year: 2000,
        upcoming: true,
      } as any);
      expect(res.data).toEqual([]);
    });
  });

  // ── getHolidayDatesForRange (M07 contract) ───────────────────────────────
  describe('getHolidayDatesForRange', () => {
    it('returns single date for a single-day one-time holiday inside window', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2025-06-15T00:00:00.000Z'),
          isRecurring: false,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-06-01T00:00:00.000Z'),
        new Date('2025-06-30T00:00:00.000Z'),
      );
      expect(res).toHaveLength(1);
      expect(iso(res[0])).toBe('2025-06-15');
    });

    it('expands multi-day one-time holiday inclusively', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2025-06-16T00:00:00.000Z'),
          endDate: new Date('2025-06-18T00:00:00.000Z'),
          isRecurring: false,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-06-01T00:00:00.000Z'),
        new Date('2025-06-30T00:00:00.000Z'),
      );
      expect(res.map(iso)).toEqual(['2025-06-16', '2025-06-17', '2025-06-18']);
    });

    it('truncates multi-day expansion to the requested window', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2025-06-16T00:00:00.000Z'),
          endDate: new Date('2025-06-20T00:00:00.000Z'),
          isRecurring: false,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-06-18T00:00:00.000Z'),
        new Date('2025-06-19T00:00:00.000Z'),
      );
      expect(res.map(iso)).toEqual(['2025-06-18', '2025-06-19']);
    });

    it('emits one date per matching year for a recurring single-day holiday', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2020-01-01T00:00:00.000Z'),
          isRecurring: true,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2024-06-01T00:00:00.000Z'),
        new Date('2027-06-01T00:00:00.000Z'),
      );
      expect(res.map(iso)).toEqual(['2025-01-01', '2026-01-01', '2027-01-01']);
    });

    it('resolves recurring Feb 29 → Feb 28 in a non-leap-year range', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2024-02-29T00:00:00.000Z'),
          isRecurring: true,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-02-01T00:00:00.000Z'),
        new Date('2025-02-28T00:00:00.000Z'),
      );
      expect(res.map(iso)).toEqual(['2025-02-28']);
    });

    it('skips one-time holidays in non-matching years', async () => {
      const { service, prisma } = makeService();
      prisma.holiday.findMany.mockResolvedValue([
        {
          ...baseHoliday,
          date: new Date('2024-06-15T00:00:00.000Z'),
          isRecurring: false,
        },
      ]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-06-01T00:00:00.000Z'),
        new Date('2025-06-30T00:00:00.000Z'),
      );
      expect(res).toEqual([]);
    });

    it('uses $queryRaw when departmentId is provided (does not call findMany)', async () => {
      const { service, prisma } = makeService();
      prisma.$queryRaw.mockResolvedValue([]);
      const res = await service.getHolidayDatesForRange(
        new Date('2025-01-01T00:00:00.000Z'),
        new Date('2025-12-31T00:00:00.000Z'),
        '00000000-0000-0000-0000-000000000001',
      );
      expect(res).toEqual([]);
      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(prisma.holiday.findMany).not.toHaveBeenCalled();
    });
  });
});

function iso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toRaw(h: typeof baseHoliday): AnyObj {
  return {
    id: h.id,
    name: h.name,
    date: h.date,
    end_date: h.endDate,
    description: h.description,
    type: h.type,
    is_recurring: h.isRecurring,
    is_paid: h.isPaid,
    departments: h.departments,
    color: h.color,
    is_active: h.isActive,
    created_at: h.createdAt,
    updated_at: h.updatedAt,
  };
}
