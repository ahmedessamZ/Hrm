import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AssetService } from '../asset.service';

describe('AssetService', () => {
  let service: AssetService;
  let prisma: Record<string, any>;
  let employeeService: { findById: jest.Mock };

  const makeAssetRow = (overrides: Partial<Record<string, any>> = {}) => ({
    id: overrides.id ?? 'asset-1',
    assetId: overrides.assetId ?? 'AST000001',
    name: overrides.name ?? 'MacBook Pro 14',
    description: overrides.description ?? null,
    serialNumber: overrides.serialNumber ?? 'SN-001',
    brand: overrides.brand ?? 'Apple',
    model: overrides.model ?? 'MacBook Pro 14-inch',
    location: overrides.location ?? null,
    warrantyMonths: overrides.warrantyMonths ?? null,
    isActive: overrides.isActive ?? true,
    category: overrides.category ?? 'Laptop',
    status: overrides.status ?? 'available',
    condition: overrides.condition ?? 'excellent',
    purchaseDate: overrides.purchaseDate ?? null,
    purchaseCost: overrides.purchaseCost ?? null,
    warrantyExpiresAt: overrides.warrantyExpiresAt ?? null,
    assignedTo: overrides.assignedTo ?? null,
    assignedAt: overrides.assignedAt ?? null,
    createdAt: overrides.createdAt ?? new Date('2026-04-22T10:00:00Z'),
    updatedAt: overrides.updatedAt ?? new Date('2026-04-22T10:00:00Z'),
    assignee: overrides.assignee ?? null,
  });

  beforeEach(() => {
    const assetDelegate = {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn(),
    };

    prisma = {
      asset: assetDelegate,
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (arg: unknown) => {
        if (Array.isArray(arg)) return Promise.all(arg);
        // Callback form — build a minimal tx that delegates to the main mock
        const tx = {
          $queryRaw: prisma.$queryRaw,
          asset: prisma.asset,
        };
        return (arg as (t: typeof tx) => Promise<unknown>)(tx);
      }),
    };

    employeeService = { findById: jest.fn() };

    service = new AssetService(prisma as never, employeeService as never, { generate: () => 'generated-id' } as never);
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US1 — create
  // ══════════════════════════════════════════════════════════════════════════
  describe('create (US1)', () => {
    const baseDto = {
      name: 'MacBook',
      serial_number: 'SN-NEW',
      category: 'Laptop',
      condition: 'excellent' as const,
    };

    it('auto-generates asset_id from sequence as AST + zero-padded 6 digits', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 42n }]);
      prisma.asset.create.mockResolvedValue(makeAssetRow({ assetId: 'AST000042' }));

      const result = await service.create(baseDto);

      expect(prisma.$queryRaw).toHaveBeenCalled(); // sequence fetched
      const createCall = prisma.asset.create.mock.calls[0][0];
      expect(createCall.data.assetId).toBe('AST000042');
      expect(result.data.asset_id).toBe('AST000042');
    });

    it('formats nextval=1 as AST000001', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1n }]);
      prisma.asset.create.mockResolvedValue(makeAssetRow({ assetId: 'AST000001' }));
      await service.create(baseDto);
      expect(prisma.asset.create.mock.calls[0][0].data.assetId).toBe('AST000001');
    });

    it('auto-calculates warranty_expires_at when purchase_date + warranty_months both provided', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1n }]);
      prisma.asset.create.mockResolvedValue(makeAssetRow());
      await service.create({
        ...baseDto,
        purchase_date: '2026-01-15',
        warranty_months: 24,
      });
      const { warrantyExpiresAt } = prisma.asset.create.mock.calls[0][0].data;
      expect(warrantyExpiresAt).toBeInstanceOf(Date);
      expect(warrantyExpiresAt.toISOString().split('T')[0]).toBe('2028-01-15');
    });

    it('does not auto-calculate warranty when only one of (purchase_date, warranty_months) is provided', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1n }]);
      prisma.asset.create.mockResolvedValue(makeAssetRow());
      await service.create({ ...baseDto, purchase_date: '2026-01-15' });
      expect(prisma.asset.create.mock.calls[0][0].data.warrantyExpiresAt).toBeNull();
    });

    it('uses explicit warranty_expires_at if provided', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1n }]);
      prisma.asset.create.mockResolvedValue(makeAssetRow());
      await service.create({
        ...baseDto,
        purchase_date: '2026-01-15',
        warranty_months: 12,
        warranty_expires_at: '2030-12-31',
      });
      const { warrantyExpiresAt } = prisma.asset.create.mock.calls[0][0].data;
      expect(warrantyExpiresAt.toISOString().split('T')[0]).toBe('2030-12-31');
    });

    it('throws 409 on duplicate serial_number (Prisma P2002)', async () => {
      prisma.$queryRaw.mockResolvedValue([{ nextval: 1n }]);
      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique', {
        code: 'P2002',
        clientVersion: 'x',
        meta: { target: ['serial_number'] },
      });
      prisma.asset.create.mockRejectedValue(p2002);

      await expect(service.create(baseDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects dto.status=assigned as BadRequest (defense in depth)', async () => {
      await expect(
        service.create({ ...baseDto, status: 'assigned' as never }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US1 — list
  // ══════════════════════════════════════════════════════════════════════════
  describe('list (US1)', () => {
    const baseQuery = {
      search: undefined,
      category: undefined,
      status: undefined,
      condition: undefined,
      assigned_to: undefined,
      sort_by: 'created_at' as const,
      sort_order: 'desc' as const,
      page: 1,
      limit: 15,
    };

    it('always filters is_active=true by default', async () => {
      await service.list(baseQuery);
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.where.isActive).toBe(true);
    });

    it('uses default sort_by=createdAt desc when no explicit sort', async () => {
      await service.list(baseQuery);
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.orderBy).toEqual({ createdAt: 'desc' });
    });

    it('applies custom sort (sort_by=name, sort_order=asc)', async () => {
      await service.list({ ...baseQuery, sort_by: 'name', sort_order: 'asc' });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.orderBy).toEqual({ name: 'asc' });
    });

    it('applies search across name, serial_number, description (case-insensitive)', async () => {
      await service.list({ ...baseQuery, search: 'macbook' });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.where.OR).toEqual([
        { name: { contains: 'macbook', mode: 'insensitive' } },
        { serialNumber: { contains: 'macbook', mode: 'insensitive' } },
        { description: { contains: 'macbook', mode: 'insensitive' } },
      ]);
    });

    it('applies category, status, condition, assigned_to filters as exact matches', async () => {
      await service.list({
        ...baseQuery,
        category: 'Laptop',
        status: 'available',
        condition: 'good',
        assigned_to: '11111111-1111-1111-1111-111111111111',
      });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.where.category).toBe('Laptop');
      expect(call.where.status).toBe('available');
      expect(call.where.condition).toBe('good');
      expect(call.where.assignedTo).toBe('11111111-1111-1111-1111-111111111111');
    });

    it('computes pagination meta correctly', async () => {
      prisma.asset.findMany.mockResolvedValue([makeAssetRow()]);
      prisma.asset.count.mockResolvedValue(47);
      const result = await service.list({ ...baseQuery, page: 2, limit: 20 });
      expect(result.meta).toEqual({ page: 2, limit: 20, total: 47, totalPages: 3 });
    });

    it('skips/takes correctly for pagination', async () => {
      await service.list({ ...baseQuery, page: 3, limit: 10 });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.skip).toBe(20);
      expect(call.take).toBe(10);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US1 — findById
  // ══════════════════════════════════════════════════════════════════════════
  describe('findById (US1)', () => {
    it('returns admin resource on success (with assignee include)', async () => {
      prisma.asset.findFirst.mockResolvedValue(makeAssetRow());
      const result = await service.findById('asset-1');
      expect(result.data.id).toBe('asset-1');
      const call = prisma.asset.findFirst.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'asset-1', isActive: true });
      expect(call.include.assignee).toBeTruthy();
    });

    it('throws 404 for missing id', async () => {
      prisma.asset.findFirst.mockResolvedValue(null);
      await expect(service.findById('nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 404 for soft-deleted rows (where clause includes isActive:true)', async () => {
      prisma.asset.findFirst.mockResolvedValue(null);
      await expect(service.findById('inactive-asset')).rejects.toBeInstanceOf(NotFoundException);
      // The query filters isActive:true — a row with isActive:false doesn't match and returns null → 404.
      expect(prisma.asset.findFirst.mock.calls[0][0].where.isActive).toBe(true);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US1 — update
  // ══════════════════════════════════════════════════════════════════════════
  describe('update (US1)', () => {
    it('rejects explicit assigned_to in PATCH body as BadRequest', async () => {
      await expect(
        service.update('a', { assigned_to: 'x' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects explicit assigned_at in PATCH body as BadRequest', async () => {
      await expect(
        service.update('a', { assigned_at: '2026-01-01T00:00:00Z' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects dto.status=assigned as BadRequest', async () => {
      await expect(
        service.update('a', { status: 'assigned' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws 404 when asset missing or soft-deleted', async () => {
      prisma.asset.findFirst.mockResolvedValue(null);
      await expect(service.update('a', { name: 'new' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 409 on duplicate serial_number excluding self', async () => {
      prisma.asset.findFirst
        .mockResolvedValueOnce(makeAssetRow({ id: 'a', serialNumber: 'OLD' })) // existing
        .mockResolvedValueOnce(makeAssetRow({ id: 'other', serialNumber: 'NEW' })); // dup check
      await expect(service.update('a', { serial_number: 'NEW' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('allows retired → available', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(
        makeAssetRow({ status: 'retired' }),
      );
      prisma.asset.update.mockResolvedValue(makeAssetRow({ status: 'available' }));
      const result = await service.update('a', { status: 'available' });
      expect(result.data.status).toBe('available');
    });

    it('rejects retired → under_repair with 409', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(makeAssetRow({ status: 'retired' }));
      await expect(
        service.update('a', { status: 'under_repair' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects assigned → retired with 409 (must return first)', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(makeAssetRow({ status: 'assigned' }));
      await expect(
        service.update('a', { status: 'retired' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('allows under_repair → retired', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(makeAssetRow({ status: 'under_repair' }));
      prisma.asset.update.mockResolvedValue(makeAssetRow({ status: 'retired' }));
      const result = await service.update('a', { status: 'retired' });
      expect(result.data.status).toBe('retired');
    });

    it('recalculates warranty_expires_at when purchase_date changes', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(
        makeAssetRow({
          purchaseDate: new Date('2026-01-01'),
          warrantyMonths: 12,
          warrantyExpiresAt: new Date('2027-01-01'),
        }),
      );
      prisma.asset.update.mockResolvedValue(makeAssetRow());
      await service.update('a', { purchase_date: '2026-06-01' });
      const data = prisma.asset.update.mock.calls[0][0].data;
      expect(data.warrantyExpiresAt.toISOString().split('T')[0]).toBe('2027-06-01');
    });

    it('recalculates warranty_expires_at when warranty_months changes', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(
        makeAssetRow({
          purchaseDate: new Date('2026-01-01'),
          warrantyMonths: 12,
          warrantyExpiresAt: new Date('2027-01-01'),
        }),
      );
      prisma.asset.update.mockResolvedValue(makeAssetRow());
      await service.update('a', { warranty_months: 36 });
      const data = prisma.asset.update.mock.calls[0][0].data;
      expect(data.warrantyExpiresAt.toISOString().split('T')[0]).toBe('2029-01-01');
    });

    it('honors explicit warranty_expires_at over auto-calc', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(
        makeAssetRow({ purchaseDate: new Date('2026-01-01'), warrantyMonths: 12 }),
      );
      prisma.asset.update.mockResolvedValue(makeAssetRow());
      await service.update('a', {
        purchase_date: '2026-06-01',
        warranty_expires_at: '2099-12-31',
      });
      const data = prisma.asset.update.mock.calls[0][0].data;
      expect(data.warrantyExpiresAt.toISOString().split('T')[0]).toBe('2099-12-31');
    });

    it('does not touch warranty_expires_at when neither purchase_date nor warranty_months changes', async () => {
      prisma.asset.findFirst.mockResolvedValueOnce(
        makeAssetRow({ warrantyExpiresAt: new Date('2027-01-01') }),
      );
      prisma.asset.update.mockResolvedValue(makeAssetRow());
      await service.update('a', { name: 'new name' });
      const data = prisma.asset.update.mock.calls[0][0].data;
      expect(data.warrantyExpiresAt).toBeUndefined();
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US1 — softDelete
  // ══════════════════════════════════════════════════════════════════════════
  describe('softDelete (US1)', () => {
    it('soft-deletes when status is available (sets isActive=false)', async () => {
      prisma.asset.findFirst.mockResolvedValue(makeAssetRow({ status: 'available' }));
      await service.softDelete('a');
      expect(prisma.asset.update).toHaveBeenCalledWith({
        where: { id: 'a' },
        data: { isActive: false },
      });
    });

    it('soft-deletes when status is retired', async () => {
      prisma.asset.findFirst.mockResolvedValue(makeAssetRow({ status: 'retired' }));
      await service.softDelete('a');
      expect(prisma.asset.update).toHaveBeenCalled();
    });

    it('throws 409 when status is assigned', async () => {
      prisma.asset.findFirst.mockResolvedValue(makeAssetRow({ status: 'assigned' }));
      await expect(service.softDelete('a')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.asset.update).not.toHaveBeenCalled();
    });

    it('throws 409 when status is under_repair', async () => {
      prisma.asset.findFirst.mockResolvedValue(makeAssetRow({ status: 'under_repair' }));
      await expect(service.softDelete('a')).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 404 when asset is already soft-deleted (findFirst filters isActive:true)', async () => {
      prisma.asset.findFirst.mockResolvedValue(null);
      await expect(service.softDelete('gone')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 404 when id is unknown', async () => {
      prisma.asset.findFirst.mockResolvedValue(null);
      await expect(service.softDelete('unknown')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US2 — assign
  // ══════════════════════════════════════════════════════════════════════════
  describe('assign (US2)', () => {
    const emp = { id: 'emp-1' };
    const assignDto = { employee_id: 'emp-1' };

    it('assigns successfully when asset is available', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'available', assigned_to: null },
      ]);
      prisma.asset.update.mockResolvedValue(
        makeAssetRow({ status: 'assigned', assignedTo: 'emp-1', assignedAt: new Date() }),
      );

      const result = await service.assign('a', assignDto);
      expect(result.data.status).toBe('assigned');

      const updateCall = prisma.asset.update.mock.calls[0][0];
      expect(updateCall.data.status).toBe('assigned');
      expect(updateCall.data.assignedTo).toBe('emp-1');
      expect(updateCall.data.assignedAt).toBeInstanceOf(Date);
    });

    it('throws 409 when asset is already assigned', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'assigned', assigned_to: 'emp-other' },
      ]);
      await expect(service.assign('a', assignDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 409 when asset is under_repair', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'under_repair', assigned_to: null },
      ]);
      await expect(service.assign('a', assignDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 409 when asset is retired', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'retired', assigned_to: null },
      ]);
      await expect(service.assign('a', assignDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 404 when employee does not exist (and does NOT open a transaction)', async () => {
      employeeService.findById.mockRejectedValue(new NotFoundException('Employee not found'));
      await expect(service.assign('a', assignDto)).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('throws 404 when asset is missing or soft-deleted (FOR UPDATE returns empty)', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([]);
      await expect(service.assign('a', assignDto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('withAssetLock issues SELECT FOR UPDATE with is_active = TRUE', async () => {
      employeeService.findById.mockResolvedValue(emp);
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'available', assigned_to: null },
      ]);
      prisma.asset.update.mockResolvedValue(makeAssetRow({ status: 'assigned' }));

      await service.assign('a', assignDto);

      const rawCallArgs = prisma.$queryRaw.mock.calls[0];
      // Tagged-template call: first arg is the template-strings array
      const template: string[] = rawCallArgs[0];
      const joined = template.join('?');
      expect(joined).toMatch(/FOR UPDATE/);
      expect(joined).toMatch(/is_active\s*=\s*TRUE/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US2 — returnAsset
  // ══════════════════════════════════════════════════════════════════════════
  describe('returnAsset (US2)', () => {
    it('returns successfully when asset is assigned (clears assignedTo and assignedAt)', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'assigned', assigned_to: 'emp-1' },
      ]);
      prisma.asset.update.mockResolvedValue(
        makeAssetRow({ status: 'available', assignedTo: null, assignedAt: null }),
      );

      const result = await service.returnAsset('a');
      expect(result.data.status).toBe('available');

      const updateCall = prisma.asset.update.mock.calls[0][0];
      expect(updateCall.data.status).toBe('available');
      expect(updateCall.data.assignedTo).toBeNull();
      expect(updateCall.data.assignedAt).toBeNull();
    });

    it('throws 409 when asset is available (not currently assigned)', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'available', assigned_to: null },
      ]);
      await expect(service.returnAsset('a')).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 409 when asset is under_repair', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 'a', status: 'under_repair', assigned_to: null },
      ]);
      await expect(service.returnAsset('a')).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws 404 when asset is missing or soft-deleted', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      await expect(service.returnAsset('a')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  US3 — listForEmployee
  // ══════════════════════════════════════════════════════════════════════════
  describe('listForEmployee (US3)', () => {
    const uid = '22222222-2222-2222-2222-222222222222';

    it('filters by assignedTo=user.id AND isActive=true', async () => {
      await service.listForEmployee(uid, { page: 1, limit: 15 });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.where).toEqual({ assignedTo: uid, isActive: true });
    });

    it('selects only the slim resource columns (excludes purchaseCost, status, isActive, assignedTo)', async () => {
      await service.listForEmployee(uid, { page: 1, limit: 15 });
      const call = prisma.asset.findMany.mock.calls[0][0];
      expect(call.select).toEqual({
        id: true,
        name: true,
        description: true,
        serialNumber: true,
        category: true,
        condition: true,
        assignedAt: true,
      });
      expect(call.select.purchaseCost).toBeUndefined();
      expect(call.select.status).toBeUndefined();
      expect(call.select.isActive).toBeUndefined();
      expect(call.select.assignedTo).toBeUndefined();
    });

    it('returns empty list with zero meta when user has no assigned assets', async () => {
      prisma.asset.findMany.mockResolvedValue([]);
      prisma.asset.count.mockResolvedValue(0);
      const result = await service.listForEmployee(uid, { page: 1, limit: 15 });
      expect(result.data).toEqual([]);
      expect(result.meta).toEqual({ page: 1, limit: 15, total: 0, totalPages: 0 });
    });

    it('computes pagination meta correctly', async () => {
      prisma.asset.findMany.mockResolvedValue([
        {
          id: 'x',
          name: 'Laptop',
          description: null,
          serialNumber: 'SN',
          category: 'Laptop',
          condition: 'good',
          assignedAt: new Date('2026-04-20T10:00:00Z'),
        },
      ]);
      prisma.asset.count.mockResolvedValue(13);
      const result = await service.listForEmployee(uid, { page: 2, limit: 5 });
      expect(result.meta).toEqual({ page: 2, limit: 5, total: 13, totalPages: 3 });
    });
  });
});
