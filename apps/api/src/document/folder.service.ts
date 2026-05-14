import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import {
  FolderCounts,
  FolderSerializer,
} from './serializers/folder.serializer';
import type {
  CreateFolderDto,
  UpdateFolderDto,
  FolderQueryDto,
} from '@hrm/dto';
import type { FolderResource } from '@hrm/types';

@Injectable()
export class FolderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serializer: FolderSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  async list(query: FolderQueryDto): Promise<FolderResource[]> {
    // M024 Q4 follow-up: when include_descendants=true, omit the parent filter
    // so the entire hierarchy is returned in one call for client-side tree
    // assembly. Default behavior (parent-scoped) is unchanged.
    const folders = await this.prisma.folder.findMany({
      where: {
        deletedAt: null,
        ...(query.include_descendants
          ? {}
          : { parentId: query.parent_id ?? null }),
      },
      include: { creator: true },
      orderBy: { name: 'asc' },
    });
    const counts = await this.countsFor(folders.map((f) => f.id));
    return folders.map((folder) =>
      this.serializer.serialize(
        folder,
        counts.get(folder.id) ?? { childrenCount: 0, documentsCount: 0 },
      ),
    );
  }

  async findById(id: string): Promise<FolderResource> {
    const folder = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
      include: { creator: true },
    });
    if (!folder) throw new NotFoundException({ messageKey: 'document.folder_not_found' });

    const children = await this.prisma.folder.findMany({
      where: { parentId: id, deletedAt: null },
      include: { creator: true },
      orderBy: { name: 'asc' },
    });
    const counts = await this.countsFor([id, ...children.map((c) => c.id)]);
    const ownCounts = counts.get(id) ?? {
      childrenCount: 0,
      documentsCount: 0,
    };
    const enrichedChildren = children.map((c) => ({
      ...c,
      _counts: counts.get(c.id),
    }));
    return this.serializer.serialize(folder, ownCounts, enrichedChildren);
  }

  async create(
    dto: CreateFolderDto,
    adminId: string,
  ): Promise<FolderResource> {
    if (dto.parent_id) {
      await this.assertParentExists(dto.parent_id);
    }
    await this.assertNameUnique(dto.name, dto.parent_id ?? null);

    try {
      const folder = await this.prisma.folder.create({
        data: {
          id: this.idGen.generate(),
          name: dto.name,
          description: dto.description ?? null,
          color: dto.color ?? '#1976D2',
          isPrivate: dto.is_private ?? false,
          parentId: dto.parent_id ?? null,
          createdBy: adminId,
        },
        include: { creator: true },
      });
      return this.serializer.serialize(folder, {
        childrenCount: 0,
        documentsCount: 0,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'A folder with that name already exists at this level',
        );
      }
      throw err;
    }
  }

  async update(
    id: string,
    dto: UpdateFolderDto,
  ): Promise<FolderResource> {
    const existing = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'document.folder_not_found' });

    // Self-reference and circular-reference checks
    if (dto.parent_id !== undefined && dto.parent_id !== null) {
      if (dto.parent_id === id) {
        throw new UnprocessableEntityException({
          messageKey: 'validation.failed',
          errors: { parent_id: ['A folder cannot be its own parent'] },
        });
      }
      await this.assertParentExists(dto.parent_id);
      if (await this.isDescendantOf(dto.parent_id, id)) {
        throw new UnprocessableEntityException({
          messageKey: 'validation.failed',
          errors: {
            parent_id: [
              'Moving the folder here would create a circular reference',
            ],
          },
        });
      }
    }

    const targetName = dto.name ?? existing.name;
    const targetParent =
      dto.parent_id !== undefined ? dto.parent_id : existing.parentId;
    if (dto.name !== undefined || dto.parent_id !== undefined) {
      await this.assertNameUnique(targetName, targetParent, id);
    }

    const data: Prisma.FolderUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.color !== undefined) data.color = dto.color;
    if (dto.is_private !== undefined) data.isPrivate = dto.is_private;
    if (dto.parent_id !== undefined) {
      data.parent = dto.parent_id
        ? { connect: { id: dto.parent_id } }
        : { disconnect: true };
    }

    try {
      const folder = await this.prisma.folder.update({
        where: { id },
        data,
        include: { creator: true },
      });
      const counts = await this.countsFor([folder.id]);
      return this.serializer.serialize(
        folder,
        counts.get(folder.id) ?? {
          childrenCount: 0,
          documentsCount: 0,
        },
      );
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'A folder with that name already exists at this level',
        );
      }
      throw err;
    }
  }

  async delete(id: string): Promise<void> {
    const folder = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
    });
    if (!folder) throw new NotFoundException({ messageKey: 'document.folder_not_found' });

    const [childCount, docCount] = await this.prisma.$transaction([
      this.prisma.folder.count({
        where: { parentId: id, deletedAt: null },
      }),
      // Per spec §Business Rule 2: non-empty check INCLUDES soft-deleted documents
      this.prisma.document.count({ where: { folderId: id } }),
    ]);

    if (childCount > 0) {
      throw new ConflictException({
        messageKey: 'document.folder_not_empty',
        errors: { children_count: childCount },
      });
    }
    if (docCount > 0) {
      throw new ConflictException({
        messageKey: 'document.folder_not_empty',
        errors: { documents_count: docCount },
      });
    }

    await this.prisma.folder.delete({ where: { id } });
  }

  // ==========================================================================
  // Internals
  // ==========================================================================

  private async assertParentExists(parentId: string): Promise<void> {
    const parent = await this.prisma.folder.findFirst({
      where: { id: parentId, deletedAt: null },
    });
    if (!parent) {
      throw new NotFoundException(`Parent folder ${parentId} not found`);
    }
  }

  private async assertNameUnique(
    name: string,
    parentId: string | null,
    excludeId?: string,
  ): Promise<void> {
    const collision = await this.prisma.folder.findFirst({
      where: {
        parentId,
        deletedAt: null,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
    });
    if (collision) {
      throw new ConflictException(
        'A folder with that name already exists at this level',
      );
    }
  }

  /**
   * Returns true if `candidateId` is a descendant (at any depth) of `ancestorId`.
   * Used to prevent circular folder moves.
   */
  private async isDescendantOf(
    candidateId: string,
    ancestorId: string,
  ): Promise<boolean> {
    let currentId: string | null = candidateId;
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      if (currentId === ancestorId) return true;
      const row: { parentId: string | null } | null =
        await this.prisma.folder.findUnique({
          where: { id: currentId },
          select: { parentId: true },
        });
      if (!row) return false;
      currentId = row.parentId;
    }
    return false;
  }

  private async countsFor(
    folderIds: string[],
  ): Promise<Map<string, FolderCounts>> {
    const counts = new Map<string, FolderCounts>();
    for (const id of folderIds) {
      counts.set(id, { childrenCount: 0, documentsCount: 0 });
    }
    if (folderIds.length === 0) return counts;

    const [children, documents] = await this.prisma.$transaction([
      this.prisma.folder.findMany({
        where: {
          parentId: { in: folderIds },
          deletedAt: null,
        },
        select: { parentId: true },
      }),
      this.prisma.document.findMany({
        where: {
          folderId: { in: folderIds },
          deletedAt: null,
        },
        select: { folderId: true },
      }),
    ]);

    for (const row of children) {
      if (row.parentId) {
        const c = counts.get(row.parentId);
        if (c) c.childrenCount += 1;
      }
    }
    for (const row of documents) {
      if (row.folderId) {
        const c = counts.get(row.folderId);
        if (c) c.documentsCount += 1;
      }
    }
    return counts;
  }
}
