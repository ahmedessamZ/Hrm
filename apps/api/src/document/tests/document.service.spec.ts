import {
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DocumentService } from '../document.service';
import { DocumentSerializer } from '../serializers/document.serializer';
import { DocumentEmployeeSerializer } from '../serializers/document-employee.serializer';

const makeMockPrisma = () =>
  ({
    document: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    folder: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(async (queries: Promise<unknown>[]) =>
      Promise.all(queries),
    ),
  } as any);

const makeMockStorage = () =>
  ({
    upload: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    get: jest.fn(),
  } as any);

const makeMockEmployees = () =>
  ({
    findById: jest.fn().mockResolvedValue({ id: 'emp-1', name: 'Ahmed' }),
  } as any);

function makeService(
  prisma = makeMockPrisma(),
  storage = makeMockStorage(),
  employees = makeMockEmployees(),
) {
  return {
    service: new DocumentService(
      prisma,
      storage,
      employees,
      new DocumentSerializer(),
      new DocumentEmployeeSerializer(),
      { generate: () => 'generated-id' } as never,
    ),
    prisma,
    storage,
    employees,
  };
}

const baseFile = {
  id: 'file-1',
  originalName: 'contract.pdf',
  mimeType: 'application/pdf',
  size: 1024,
  disk: 'local',
  path: 'document/abc.pdf',
  collection: 'document',
  metadata: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

const baseDocRow = {
  id: 'doc-1',
  title: 'Contract',
  description: null,
  folderId: null,
  fileId: 'file-1',
  assignedTo: null,
  isPrivate: false,
  createdBy: 'admin-1',
  metadata: null,
  lastAccessedAt: null,
  deletedAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  folder: null,
  file: baseFile,
  assignee: null,
  creator: { id: 'admin-1', name: 'HR Manager' },
};

const allowedUpload: Express.Multer.File = {
  fieldname: 'file',
  originalname: 'contract.pdf',
  encoding: '7bit',
  mimetype: 'application/pdf',
  size: 2048,
  buffer: Buffer.from('pdf-bytes'),
  destination: '',
  filename: '',
  path: '',
  stream: undefined as never,
};

describe('DocumentService', () => {
  beforeEach(() => jest.clearAllMocks());

  // ======================================================================
  // Admin: create
  // ======================================================================
  describe('create', () => {
    it('rejects when no file provided (422)', async () => {
      const { service } = makeService();
      await expect(
        service.create({ title: 'X' } as any, undefined, 'admin-1'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('rejects disallowed MIME (422)', async () => {
      const { service } = makeService();
      const bad: Express.Multer.File = {
        ...allowedUpload,
        mimetype: 'application/x-sh',
        originalname: 'evil.sh',
      };
      await expect(
        service.create({ title: 'X' } as any, bad, 'admin-1'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('rejects oversize file (422)', async () => {
      const { service } = makeService();
      const big: Express.Multer.File = {
        ...allowedUpload,
        size: 21 * 1024 * 1024,
      };
      await expect(
        service.create({ title: 'X' } as any, big, 'admin-1'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('rejects when folder_id does not exist (404)', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findFirst.mockResolvedValue(null);
      await expect(
        service.create(
          { title: 'X', folder_id: 'folder-missing' } as any,
          allowedUpload,
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects when assigned_to employee does not exist (404 via EmployeeService)', async () => {
      const { service, employees } = makeService();
      employees.findById.mockRejectedValue(new NotFoundException());
      await expect(
        service.create(
          { title: 'X', assigned_to: 'emp-missing' } as any,
          allowedUpload,
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('uploads via storage and inserts DB row on happy path', async () => {
      const { service, prisma, storage } = makeService();
      storage.upload.mockResolvedValue({ id: 'file-1' });
      prisma.document.create.mockResolvedValue(baseDocRow);

      const result = await service.create(
        { title: 'Contract' } as any,
        allowedUpload,
        'admin-1',
      );

      expect(storage.upload).toHaveBeenCalledWith(
        allowedUpload.buffer,
        'application/pdf',
        'document',
        'contract.pdf',
      );
      expect(result.id).toBe('doc-1');
    });

    it('compensates storage when DB insert fails', async () => {
      const { service, prisma, storage } = makeService();
      storage.upload.mockResolvedValue({ id: 'file-1' });
      prisma.document.create.mockRejectedValue(new Error('DB down'));

      await expect(
        service.create({ title: 'X' } as any, allowedUpload, 'admin-1'),
      ).rejects.toThrow('DB down');
      expect(storage.delete).toHaveBeenCalledWith('file-1');
    });
  });

  // ======================================================================
  // Admin: list / findById / update
  // ======================================================================
  describe('list', () => {
    it('computes pagination math correctly', async () => {
      const { service, prisma } = makeService();
      prisma.document.findMany.mockResolvedValue([baseDocRow, baseDocRow]);
      prisma.document.count.mockResolvedValue(47);

      const result = await service.list({
        page: 2,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      } as any);

      expect(result.meta).toEqual({
        page: 2,
        limit: 15,
        total: 47,
        totalPages: 4,
      });
      expect(prisma.document.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 15, take: 15 }),
      );
    });

    it('excludes soft-deleted by default; includes when include_deleted=true', async () => {
      const { service, prisma } = makeService();
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.list({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
        include_deleted: false,
      } as any);
      expect(prisma.document.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null }),
        }),
      );

      jest.clearAllMocks();
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.list({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
        include_deleted: true,
      } as any);
      expect(prisma.document.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({ deletedAt: null }),
        }),
      );
    });

    it('adds case-insensitive search on title OR description', async () => {
      const { service, prisma } = makeService();
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.list({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
        search: 'contract',
      } as any);

      const call = prisma.document.findMany.mock.calls[0][0];
      expect(call.where.OR).toEqual([
        { title: { contains: 'contract', mode: 'insensitive' } },
        { description: { contains: 'contract', mode: 'insensitive' } },
      ]);
    });

    // M024 follow-up to Q3 — Trash pseudo-folder uses deleted_only flag
    it('returns ONLY soft-deleted documents when deleted_only=true', async () => {
      const { service, prisma } = makeService();
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.list({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
        include_deleted: false,
        deleted_only: true,
      } as any);

      const where = prisma.document.findMany.mock.calls[0][0].where;
      expect(where.deletedAt).toEqual({ not: null });
    });

    it('deleted_only=false + include_deleted=false keeps default deletedAt:null filter', async () => {
      const { service, prisma } = makeService();
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.list({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
        include_deleted: false,
        deleted_only: false,
      } as any);

      const where = prisma.document.findMany.mock.calls[0][0].where;
      expect(where.deletedAt).toBeNull();
    });
    // Note: the mutual-exclusion check (deleted_only=true + include_deleted=true)
    // is enforced at the DTO level via .refine() and surfaces as a 422 from
    // ZodValidationPipe before reaching the service. It is therefore covered by
    // the DTO-layer schema test (validation pipe), not at the service layer.
  });

  describe('findById (admin)', () => {
    it('returns document when found (excluding soft-deleted by default)', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      const result = await service.findById('doc-1');
      expect(result.id).toBe('doc-1');
      expect(prisma.document.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'doc-1', deletedAt: null }),
        }),
      );
    });

    it('throws 404 when not found', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null);
      await expect(service.findById('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ======================================================================
  // Admin: update (file-cannot-be-replaced rule)
  // ======================================================================
  describe('update', () => {
    it('rejects multipart/form-data with 422 (file cannot be replaced)', async () => {
      const { service } = makeService();
      await expect(
        service.update(
          'doc-1',
          { title: 'New' } as any,
          'multipart/form-data; boundary=---xyz',
        ),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('accepts JSON content-type and proceeds to update', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      prisma.document.update.mockResolvedValue(baseDocRow);
      const result = await service.update(
        'doc-1',
        { title: 'Renamed' } as any,
        'application/json',
      );
      expect(result.id).toBe('doc-1');
    });
  });

  // ======================================================================
  // Admin: softDelete / restore
  // ======================================================================
  describe('softDelete', () => {
    it('sets deleted_at on existing active document', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      prisma.document.update.mockResolvedValue({
        ...baseDocRow,
        deletedAt: new Date(),
      });
      await service.softDelete('doc-1');
      expect(prisma.document.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
    });

    it('throws 404 on missing or already-soft-deleted document', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null);
      await expect(service.softDelete('doc-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('restore', () => {
    it('clears deleted_at on a soft-deleted document', async () => {
      const { service, prisma } = makeService();
      prisma.document.findUnique.mockResolvedValue({
        ...baseDocRow,
        deletedAt: new Date(),
      });
      prisma.document.update.mockResolvedValue(baseDocRow);
      const result = await service.restore('doc-1');
      expect(result.deleted_at).toBeNull();
    });

    it('throws 404 when target does not exist', async () => {
      const { service, prisma } = makeService();
      prisma.document.findUnique.mockResolvedValue(null);
      await expect(service.restore('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws 404 when target is NOT soft-deleted (spec clarification)', async () => {
      const { service, prisma } = makeService();
      prisma.document.findUnique.mockResolvedValue({ ...baseDocRow }); // deletedAt: null
      await expect(service.restore('doc-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ======================================================================
  // Admin: downloadForAdmin
  // ======================================================================
  describe('downloadForAdmin', () => {
    it('returns buffer + updates last_accessed_at best-effort', async () => {
      const { service, prisma, storage } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      storage.get.mockResolvedValue({
        file: baseFile,
        buffer: Buffer.from('bytes'),
      });
      prisma.document.update.mockResolvedValue(baseDocRow);

      const result = await service.downloadForAdmin('doc-1');
      expect(result.buffer).toEqual(Buffer.from('bytes'));
      // last_accessed_at update is fire-and-forget; allow microtask to flush
      await Promise.resolve();
      expect(prisma.document.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { lastAccessedAt: expect.any(Date) },
        }),
      );
    });

    it('does not fail the download if last_accessed_at update throws', async () => {
      const { service, prisma, storage } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      storage.get.mockResolvedValue({
        file: baseFile,
        buffer: Buffer.from('bytes'),
      });
      prisma.document.update.mockRejectedValue(new Error('DB blip'));

      const result = await service.downloadForAdmin('doc-1');
      expect(result.buffer).toEqual(Buffer.from('bytes'));
      // Microtask flush — rejection is swallowed
      await Promise.resolve();
    });

    it('throws 404 if document is soft-deleted', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null);
      await expect(service.downloadForAdmin('doc-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('translates storage driver errors to 500 (Unable to retrieve file from storage)', async () => {
      const { service, prisma, storage } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      storage.get.mockRejectedValue(new Error('S3 timeout'));

      await expect(service.downloadForAdmin('doc-1')).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });

    it('passes through orphan-FK NotFoundException from StorageService.get()', async () => {
      const { service, prisma, storage } = makeService();
      prisma.document.findFirst.mockResolvedValue(baseDocRow);
      storage.get.mockRejectedValue(new NotFoundException('File not found'));

      await expect(service.downloadForAdmin('doc-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // ======================================================================
  // Employee-scope (US3)
  // ======================================================================
  describe('findByIdForEmployee', () => {
    it('returns doc when assigned_to = user', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        assignedTo: 'emp-1',
        folderId: null,
        folder: null,
      });
      const result = await service.findByIdForEmployee('emp-1', 'doc-1');
      expect(result.id).toBe('doc-1');
    });

    it('returns doc when shared (assigned_to NULL) and not private and no private ancestor', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        assignedTo: null,
        isPrivate: false,
        folderId: null,
        folder: null,
      });
      const result = await service.findByIdForEmployee('emp-1', 'doc-1');
      expect(result.id).toBe('doc-1');
    });

    it('throws 404 when doc is assigned to another employee', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null); // Prisma filter rejects
      await expect(
        service.findByIdForEmployee('emp-1', 'doc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 404 when doc is soft-deleted', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null);
      await expect(
        service.findByIdForEmployee('emp-1', 'doc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 404 when immediate parent folder is private', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        folderId: 'folder-private',
        folder: { id: 'folder-private', isPrivate: true, parentId: null },
      });
      prisma.folder.findUnique.mockResolvedValue({
        id: 'folder-private',
        parentId: null,
        isPrivate: true,
        deletedAt: null,
      });
      await expect(
        service.findByIdForEmployee('emp-1', 'doc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 404 when ancestor folder (grandparent) is private', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        folderId: 'folder-leaf',
        folder: { id: 'folder-leaf', isPrivate: false, parentId: 'folder-mid' },
      });
      prisma.folder.findUnique
        .mockResolvedValueOnce({
          id: 'folder-leaf',
          parentId: 'folder-mid',
          isPrivate: false,
          deletedAt: null,
        })
        .mockResolvedValueOnce({
          id: 'folder-mid',
          parentId: 'folder-top',
          isPrivate: false,
          deletedAt: null,
        })
        .mockResolvedValueOnce({
          id: 'folder-top',
          parentId: null,
          isPrivate: true, // ← private ancestor 2 levels up
          deletedAt: null,
        });
      await expect(
        service.findByIdForEmployee('emp-1', 'doc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns doc when no ancestor is private', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        folderId: 'folder-leaf',
        folder: { id: 'folder-leaf', isPrivate: false, parentId: 'folder-top' },
      });
      prisma.folder.findUnique
        .mockResolvedValueOnce({
          id: 'folder-leaf',
          parentId: 'folder-top',
          isPrivate: false,
          deletedAt: null,
        })
        .mockResolvedValueOnce({
          id: 'folder-top',
          parentId: null,
          isPrivate: false,
          deletedAt: null,
        });
      const result = await service.findByIdForEmployee('emp-1', 'doc-1');
      expect(result.id).toBe('doc-1');
    });
  });

  describe('listForEmployee', () => {
    it('excludes documents under private folders (transitive)', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([
        { id: 'f1', parentId: null, isPrivate: false },
        { id: 'f2', parentId: 'f1', isPrivate: true }, // itself private
        { id: 'f3', parentId: 'f2', isPrivate: false }, // under private → also excluded
      ]);
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.listForEmployee('emp-1', {
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      } as any);

      const call = prisma.document.findMany.mock.calls[0][0];
      expect(call.where.NOT.folderId.in).toEqual(
        expect.arrayContaining(['f2', 'f3']),
      );
    });

    it('scopes by assigned_to = user OR shared-and-not-private', async () => {
      const { service, prisma } = makeService();
      prisma.folder.findMany.mockResolvedValue([]);
      prisma.document.findMany.mockResolvedValue([]);
      prisma.document.count.mockResolvedValue(0);

      await service.listForEmployee('emp-1', {
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      } as any);

      const call = prisma.document.findMany.mock.calls[0][0];
      expect(call.where.OR).toEqual([
        { assignedTo: 'emp-1' },
        { AND: [{ assignedTo: null }, { isPrivate: false }] },
      ]);
      expect(call.where.deletedAt).toBeNull();
    });
  });

  describe('downloadForEmployee', () => {
    it('streams and touches last_accessed_at on success', async () => {
      const { service, prisma, storage } = makeService();
      prisma.document.findFirst.mockResolvedValue({
        ...baseDocRow,
        assignedTo: 'emp-1',
        folderId: null,
        folder: null,
      });
      storage.get.mockResolvedValue({
        file: baseFile,
        buffer: Buffer.from('bytes'),
      });
      prisma.document.update.mockResolvedValue(baseDocRow);

      const result = await service.downloadForEmployee('emp-1', 'doc-1');
      expect(result.buffer).toEqual(Buffer.from('bytes'));
      await Promise.resolve();
      expect(prisma.document.update).toHaveBeenCalled();
    });

    it('throws 404 when inaccessible', async () => {
      const { service, prisma } = makeService();
      prisma.document.findFirst.mockResolvedValue(null);
      await expect(
        service.downloadForEmployee('emp-1', 'doc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
