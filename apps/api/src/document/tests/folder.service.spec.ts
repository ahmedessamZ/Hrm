import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FolderService } from '../folder.service';
import { FolderSerializer } from '../serializers/folder.serializer';

const makeMockPrisma = () =>
  ({
    folder: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    document: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn(async (queries: Promise<unknown>[]) =>
      Promise.all(queries),
    ),
  } as any);

function makeService(prisma = makeMockPrisma()) {
  return {
    service: new FolderService(prisma, new FolderSerializer(), { generate: () => 'generated-id' } as never),
    prisma,
  };
}

const baseFolder = {
  id: 'f-1',
  name: 'HR Policies',
  description: null,
  color: '#1976D2',
  isPrivate: false,
  parentId: null,
  createdBy: 'admin-1',
  deletedAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  creator: { id: 'admin-1', name: 'HR Manager' },
};

describe('FolderService', () => {
  beforeEach(() => jest.clearAllMocks());

  // ======================================================================
  // create
  // ======================================================================
  describe('create', () => {
    it('creates a root folder on happy path', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(null); // no collision
      prisma.folder.create.mockResolvedValue(baseFolder);

      const result = await service.create(
        { name: 'HR Policies' } as any,
        'admin-1',
      );
      expect(result.id).toBe('f-1');
      expect(prisma.folder.create).toHaveBeenCalled();
    });

    it('rejects when parent_id references missing folder (404)', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValueOnce(null); // parent lookup
      await expect(
        service.create(
          { name: 'X', parent_id: 'missing' } as any,
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects case-insensitive duplicate at same parent (409)', async () => {
      const { service, prisma } = makeService();
      // parent exists, and a sibling with collision also exists
      prisma.folder.findFirst
        .mockResolvedValueOnce({ id: 'parent-1' }) // parent exists
        .mockResolvedValueOnce(baseFolder); // collision
      await expect(
        service.create(
          { name: 'hr policies', parent_id: 'parent-1' } as any,
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('allows same name under a different parent', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst
        .mockResolvedValueOnce({ id: 'parent-2' }) // parent exists
        .mockResolvedValueOnce(null); // no collision at this parent
      prisma.folder.create.mockResolvedValue({
        ...baseFolder,
        parentId: 'parent-2',
      });
      const result = await service.create(
        { name: 'HR Policies', parent_id: 'parent-2' } as any,
        'admin-1',
      );
      expect(result.parent_id).toBe('parent-2');
    });

    it('translates P2002 from the partial unique index to 409', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(null); // pre-check passes
      const p2002 = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        { code: 'P2002', clientVersion: '5.0.0' } as any,
      );
      prisma.folder.create.mockRejectedValue(p2002);
      await expect(
        service.create({ name: 'X' } as any, 'admin-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  // ======================================================================
  // findById (with counts)
  // ======================================================================
  describe('findById', () => {
    it('returns folder with children and counts', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(baseFolder);
      // First findMany call → children of f-1 (with full folder rows)
      // Second findMany call → countsFor: select { parentId } rows
      prisma.folder.findMany
        .mockResolvedValueOnce([
          { ...baseFolder, id: 'f-child-1', parentId: 'f-1', name: 'Sub' },
        ])
        .mockResolvedValueOnce([{ parentId: 'f-1' }]); // 1 child of f-1
      prisma.document.findMany.mockResolvedValueOnce([
        { folderId: 'f-1' },
        { folderId: 'f-1' },
        { folderId: 'f-1' },
        { folderId: 'f-1' },
        { folderId: 'f-1' },
      ]); // 5 documents in f-1

      const result = await service.findById('f-1');
      expect(result.children_count).toBe(1);
      expect(result.documents_count).toBe(5);
      expect(result.children).toHaveLength(1);
    });

    it('throws 404 when folder missing', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(null);
      await expect(service.findById('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ======================================================================
  // list (by parent)
  // ======================================================================
  describe('list', () => {
    it('returns root folders when parent_id omitted', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([baseFolder]);

      await service.list({} as any);
      expect(prisma.folder.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ parentId: null, deletedAt: null }),
        }),
      );
    });

    it('returns children when parent_id given', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([]);
      await service.list({ parent_id: 'f-1' } as any);
      expect(prisma.folder.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ parentId: 'f-1' }),
        }),
      );
    });

    // M024 follow-up to Q4 — eager full-tree fetch flag
    it('returns folders across the entire hierarchy when include_descendants=true', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([
        baseFolder,
        { ...baseFolder, id: 'f-2', parentId: 'f-1' },
        { ...baseFolder, id: 'f-3', parentId: 'f-2' },
      ]);
      await service.list({ include_descendants: true } as any);
      const where = prisma.folder.findMany.mock.calls[0][0].where;
      expect(where).toEqual({ deletedAt: null });
      expect(where).not.toHaveProperty('parentId');
    });

    it('include_descendants=true ignores parent_id', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([]);
      await service.list({
        include_descendants: true,
        parent_id: 'f-1',
      } as any);
      const where = prisma.folder.findMany.mock.calls[0][0].where;
      expect(where).not.toHaveProperty('parentId');
    });
  });

  // ======================================================================
  // update (rename, move, circular refs)
  // ======================================================================
  describe('update', () => {
    it('renames folder successfully', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst
        .mockResolvedValueOnce(baseFolder) // existence check
        .mockResolvedValueOnce(null); // no collision
      prisma.folder.update.mockResolvedValue({ ...baseFolder, name: 'Renamed' });

      const result = await service.update('f-1', { name: 'Renamed' } as any);
      expect(result.name).toBe('Renamed');
    });

    it('rejects self-reference with 422', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValueOnce(baseFolder);
      await expect(
        service.update('f-1', { parent_id: 'f-1' } as any),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('rejects descendant reference with 422 (circular)', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst
        .mockResolvedValueOnce(baseFolder) // existence check
        .mockResolvedValueOnce({ id: 'f-descendant' }); // parent-exists check
      // isDescendantOf walk: ancestor f-descendant → parent f-1 (← matches!)
      prisma.folder.findUnique
        .mockResolvedValueOnce({ parentId: 'f-1' }); // f-descendant's parent is f-1

      await expect(
        service.update('f-1', { parent_id: 'f-descendant' } as any),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('rejects rename collision at target parent with 409', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst
        .mockResolvedValueOnce(baseFolder) // existence
        .mockResolvedValueOnce({ id: 'sibling' }); // collision
      await expect(
        service.update('f-1', { name: 'Collision' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  // ======================================================================
  // delete (empty-check includes soft-deleted docs)
  // ======================================================================
  describe('delete', () => {
    it('deletes empty folder', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(baseFolder);
      prisma.folder.count.mockResolvedValue(0);
      prisma.document.count.mockResolvedValue(0);
      prisma.folder.delete.mockResolvedValue(baseFolder);

      await expect(service.delete('f-1')).resolves.toBeUndefined();
      expect(prisma.folder.delete).toHaveBeenCalledWith({
        where: { id: 'f-1' },
      });
    });

    it('rejects with 409 when folder contains child folders', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(baseFolder);
      prisma.folder.count.mockResolvedValue(3);
      prisma.document.count.mockResolvedValue(0);

      await expect(service.delete('f-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects with 409 when folder contains active documents', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(baseFolder);
      prisma.folder.count.mockResolvedValue(0);
      prisma.document.count.mockResolvedValue(2);

      await expect(service.delete('f-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects with 409 when folder only contains SOFT-DELETED documents (spec §Business Rule 2)', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(baseFolder);
      prisma.folder.count.mockResolvedValue(0);
      // document.count() intentionally does NOT filter by deletedAt — so
      // soft-deleted documents count as "non-empty". This is the tricky rule.
      prisma.document.count.mockResolvedValue(1);

      await expect(service.delete('f-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.document.count).toHaveBeenCalledWith({
        where: { folderId: 'f-1' },
      });
    });

    it('throws 404 when folder missing', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(null);
      await expect(service.delete('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
