import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { File, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { StorageService } from '../storage/storage.service';
import { EmployeeService } from '../employee/employee.service';
import { DocumentSerializer } from './serializers/document.serializer';
import { DocumentEmployeeSerializer } from './serializers/document-employee.serializer';
import type {
  CreateDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
} from '@hrm/dto';
import type {
  DocumentResource,
  DocumentEmployeeResource,
  PaginationMeta,
} from '@hrm/types';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_STORAGE_COLLECTION,
  MAX_DOCUMENT_SIZE_BYTES,
} from './constants';

interface DocumentListResult {
  data: DocumentResource[];
  meta: PaginationMeta;
}

interface DocumentEmployeeListResult {
  data: DocumentEmployeeResource[];
  meta: PaginationMeta;
}

const DOC_RELATIONS = {
  folder: true,
  file: true,
  assignee: true,
  creator: true,
} as const;

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly employees: EmployeeService,
    private readonly serializer: DocumentSerializer,
    private readonly employeeSerializer: DocumentEmployeeSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  // ==========================================================================
  // Admin-scope methods (US1)
  // ==========================================================================

  async create(
    dto: CreateDocumentDto,
    file: Express.Multer.File | undefined,
    adminId: string,
  ): Promise<DocumentResource> {
    if (!file) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { file: ['File is required'] },
      });
    }
    this.assertFileAllowed(file);

    if (dto.folder_id) {
      await this.assertFolderExists(dto.folder_id);
    }
    if (dto.assigned_to) {
      // Throws 404 if employee missing/soft-deleted
      await this.employees.findById(dto.assigned_to);
    }

    const storedFile = await this.storage.upload(
      file.buffer,
      file.mimetype,
      DOCUMENT_STORAGE_COLLECTION,
      file.originalname,
    );

    try {
      const doc = await this.prisma.document.create({
        data: {
          id: this.idGen.generate(),
          title: dto.title,
          description: dto.description ?? null,
          folderId: dto.folder_id ?? null,
          fileId: storedFile.id,
          assignedTo: dto.assigned_to ?? null,
          isPrivate: dto.is_private ?? false,
          createdBy: adminId,
        },
        include: DOC_RELATIONS,
      });
      return this.serializer.serialize(doc);
    } catch (err) {
      // Compensation — remove orphan file in storage
      this.storage
        .delete(storedFile.id)
        .catch((e) =>
          this.logger.warn(
            `Failed to roll back orphan file ${storedFile.id}: ${e}`,
          ),
        );
      throw err;
    }
  }

  async findById(
    id: string,
    opts: { includeDeleted?: boolean } = {},
  ): Promise<DocumentResource> {
    const doc = await this.prisma.document.findFirst({
      where: {
        id,
        ...(opts.includeDeleted ? {} : { deletedAt: null }),
      },
      include: DOC_RELATIONS,
    });
    if (!doc) throw new NotFoundException({ messageKey: 'document.not_found' });
    return this.serializer.serialize(doc);
  }

  async list(query: DocumentQueryDto): Promise<DocumentListResult> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where = this.buildAdminWhere(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        include: DOC_RELATIONS,
        orderBy: { [this.mapSortColumn(query.sort_by)]: query.sort_order },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.document.count({ where }),
    ]);

    return {
      data: this.serializer.serializeMany(rows),
      meta: {
        page,
        limit: perPage,
        total,
        totalPages: perPage > 0 ? Math.ceil(total / perPage) : 0,
      },
    };
  }

  async update(
    id: string,
    dto: UpdateDocumentDto,
    contentType?: string | string[],
  ): Promise<DocumentResource> {
    // Spec §Validation Rules: file cannot be replaced via update.
    // Reject any multipart upload attempt with 422 — PATCH is JSON-only.
    const ct = Array.isArray(contentType) ? contentType[0] : contentType;
    if (ct && ct.toLowerCase().includes('multipart/form-data')) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: {
          file: [
            'File cannot be replaced via update. Delete and re-create the document to change its file.',
          ],
        },
      });
    }

    const existing = await this.prisma.document.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'document.not_found' });

    if (dto.folder_id !== undefined && dto.folder_id !== null) {
      await this.assertFolderExists(dto.folder_id);
    }
    if (dto.assigned_to !== undefined && dto.assigned_to !== null) {
      await this.employees.findById(dto.assigned_to);
    }

    const data: Prisma.DocumentUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.folder_id !== undefined) {
      data.folder = dto.folder_id
        ? { connect: { id: dto.folder_id } }
        : { disconnect: true };
    }
    if (dto.assigned_to !== undefined) {
      data.assignee = dto.assigned_to
        ? { connect: { id: dto.assigned_to } }
        : { disconnect: true };
    }
    if (dto.is_private !== undefined) data.isPrivate = dto.is_private;

    const doc = await this.prisma.document.update({
      where: { id },
      data,
      include: DOC_RELATIONS,
    });
    return this.serializer.serialize(doc);
  }

  async softDelete(id: string): Promise<void> {
    const existing = await this.prisma.document.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'document.not_found' });

    await this.prisma.document.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async restore(id: string): Promise<DocumentResource> {
    const existing = await this.prisma.document.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'document.not_found' });
    if (!existing.deletedAt) {
      // Per spec Clarification 2026-04-23: restoring a non-soft-deleted doc → 404
      throw new NotFoundException('Document is not in a restorable state');
    }

    const doc = await this.prisma.document.update({
      where: { id },
      data: { deletedAt: null },
      include: DOC_RELATIONS,
    });
    return this.serializer.serialize(doc);
  }

  async downloadForAdmin(
    id: string,
  ): Promise<{ file: File; buffer: Buffer }> {
    const doc = await this.prisma.document.findFirst({
      where: { id, deletedAt: null },
    });
    if (!doc) throw new NotFoundException({ messageKey: 'document.not_found' });

    const result = await this.fetchFromStorage(doc.fileId);
    this.touchLastAccessed(id);
    return result;
  }

  // ==========================================================================
  // Employee-scope methods (US3) — added here so both stories share the service
  // ==========================================================================

  async findByIdForEmployee(
    userId: string,
    id: string,
  ): Promise<DocumentEmployeeResource> {
    const doc = await this.fetchVisibleEmployeeDocument(userId, id);
    return this.employeeSerializer.serialize(doc);
  }

  async listForEmployee(
    userId: string,
    query: DocumentQueryDto,
  ): Promise<DocumentEmployeeListResult> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;

    // Visibility predicate:
    //   (1) not soft-deleted
    //   (2) assigned to user  OR  (unassigned AND not private)
    //   (3) folder (transitively) is not private
    const privateFolderIds = await this.collectPrivateFolderIds();
    const search = this.buildEmployeeSearchFilters(query);

    const where: Prisma.DocumentWhereInput = {
      deletedAt: null,
      OR: [
        { assignedTo: userId },
        { AND: [{ assignedTo: null }, { isPrivate: false }] },
      ],
      ...(privateFolderIds.length > 0
        ? { NOT: { folderId: { in: privateFolderIds } } }
        : {}),
      ...search,
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        include: { folder: true, file: true },
        orderBy: { [this.mapSortColumn(query.sort_by)]: query.sort_order },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.document.count({ where }),
    ]);

    return {
      data: rows.map((r) => this.employeeSerializer.serialize(r)),
      meta: {
        page,
        limit: perPage,
        total,
        totalPages: perPage > 0 ? Math.ceil(total / perPage) : 0,
      },
    };
  }

  async downloadForEmployee(
    userId: string,
    id: string,
  ): Promise<{ file: File; buffer: Buffer }> {
    const doc = await this.fetchVisibleEmployeeDocument(userId, id);
    const result = await this.fetchFromStorage(doc.fileId);
    this.touchLastAccessed(id);
    return result;
  }

  // ==========================================================================
  // Internals
  // ==========================================================================

  private assertFileAllowed(file: Express.Multer.File): void {
    if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: {
          file: [
            `File exceeds the ${MAX_DOCUMENT_SIZE_BYTES} byte limit (20 MB)`,
          ],
        },
      });
    }
    if (!ALLOWED_DOCUMENT_MIME_TYPES.has(file.mimetype)) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { file: [`Disallowed MIME type: ${file.mimetype}`] },
      });
    }
    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { file: [`Disallowed file extension: .${ext}`] },
      });
    }
  }

  private async assertFolderExists(folderId: string): Promise<void> {
    const folder = await this.prisma.folder.findFirst({
      where: { id: folderId, deletedAt: null },
    });
    if (!folder) {
      throw new NotFoundException(`Folder ${folderId} not found`);
    }
  }

  private buildAdminWhere(
    query: DocumentQueryDto,
  ): Prisma.DocumentWhereInput {
    const where: Prisma.DocumentWhereInput = {};
    // M024 Q3 follow-up: deleted_only takes precedence (returns ONLY soft-deleted);
    // mutual exclusion with include_deleted is enforced at DTO level (.refine → 422).
    if (query.deleted_only) {
      where.deletedAt = { not: null };
    } else if (!query.include_deleted) {
      where.deletedAt = null;
    }
    if (query.folder_id) where.folderId = query.folder_id;
    if (query.assigned_to) where.assignedTo = query.assigned_to;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.file_type) {
      where.file = {
        originalName: { endsWith: `.${query.file_type}`, mode: 'insensitive' },
      };
    }
    return where;
  }

  private buildEmployeeSearchFilters(
    query: DocumentQueryDto,
  ): Prisma.DocumentWhereInput {
    const where: Prisma.DocumentWhereInput = {};
    if (query.folder_id) where.folderId = query.folder_id;
    if (query.search) {
      where.AND = [
        {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      ];
    }
    if (query.file_type) {
      where.file = {
        originalName: { endsWith: `.${query.file_type}`, mode: 'insensitive' },
      };
    }
    return where;
  }

  private mapSortColumn(
    column: DocumentQueryDto['sort_by'],
  ): 'title' | 'createdAt' | 'updatedAt' {
    switch (column) {
      case 'title':
        return 'title';
      case 'updated_at':
        return 'updatedAt';
      case 'created_at':
      default:
        return 'createdAt';
    }
  }

  /**
   * Wrap StorageService.get() so that driver-level failures (S3 outage,
   * fs.readFile EACCES, missing on-disk file with present DB row, etc.)
   * surface as a controlled 500 with a friendly message instead of a raw
   * driver exception. Pre-existing NestJS exceptions (NotFoundException for
   * an orphaned file_id FK) are re-thrown unchanged.
   */
  private async fetchFromStorage(
    fileId: string,
  ): Promise<{ file: File; buffer: Buffer }> {
    try {
      return await this.storage.get(fileId);
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error(
        `Storage retrieval failed for file ${fileId}: ${err instanceof Error ? err.message : err}`,
      );
      throw new InternalServerErrorException(
        'Unable to retrieve file from storage',
      );
    }
  }

  private touchLastAccessed(documentId: string): void {
    // Best-effort per spec Business Rule 9 — fire-and-forget, swallow errors
    this.prisma.document
      .update({
        where: { id: documentId },
        data: { lastAccessedAt: new Date() },
      })
      .catch((err) =>
        this.logger.warn(
          `Failed to update last_accessed_at for document ${documentId}: ${err}`,
        ),
      );
  }

  private async fetchVisibleEmployeeDocument(userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: {
        id,
        deletedAt: null,
        OR: [
          { assignedTo: userId },
          { AND: [{ assignedTo: null }, { isPrivate: false }] },
        ],
      },
      include: { folder: true, file: true },
    });
    if (!doc) throw new NotFoundException({ messageKey: 'document.not_found' });

    // Iterative ancestor walk for private-folder check (spec clarification 2026-04-23)
    if (doc.folderId && (await this.hasPrivateAncestor(doc.folderId))) {
      throw new NotFoundException({ messageKey: 'document.not_found' });
    }
    return doc;
  }

  private async hasPrivateAncestor(folderId: string): Promise<boolean> {
    let currentId: string | null = folderId;
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const folder: {
        id: string;
        parentId: string | null;
        isPrivate: boolean;
        deletedAt: Date | null;
      } | null = await this.prisma.folder.findUnique({
        where: { id: currentId },
        select: { id: true, parentId: true, isPrivate: true, deletedAt: true },
      });
      if (!folder || folder.deletedAt) return false; // broken chain → treat as visible
      if (folder.isPrivate) return true;
      currentId = folder.parentId;
    }
    return false;
  }

  private async collectPrivateFolderIds(): Promise<string[]> {
    // Returns ids of all folders that are themselves private OR have any
    // private ancestor. Implemented as an iterative breadth-first walk
    // over the folders table (simple, correct, and fast for expected scale;
    // can be swapped for a recursive CTE if list-query p95 regresses).
    const folders = await this.prisma.folder.findMany({
      where: { deletedAt: null },
      select: { id: true, parentId: true, isPrivate: true },
    });
    const byId = new Map(folders.map((f) => [f.id, f]));
    const isPrivateTransitive = new Map<string, boolean>();

    const compute = (id: string, stack: Set<string>): boolean => {
      if (isPrivateTransitive.has(id)) return isPrivateTransitive.get(id)!;
      if (stack.has(id)) return false; // cycle guard
      const f = byId.get(id);
      if (!f) return false;
      stack.add(id);
      const result = f.isPrivate
        ? true
        : f.parentId
        ? compute(f.parentId, stack)
        : false;
      stack.delete(id);
      isPrivateTransitive.set(id, result);
      return result;
    };

    return folders
      .filter((f) => compute(f.id, new Set()))
      .map((f) => f.id);
  }
}
