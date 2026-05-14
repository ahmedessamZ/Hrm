import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma, Asset, AssetStatus as PrismaAssetStatus, Employee } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { EmployeeService } from '../employee/employee.service';
import type {
  CreateAssetDto,
  UpdateAssetDto,
  QueryAssetDto,
  AssignAssetDto,
} from '@hrm/dto';
import type {
  AdminAssetResource,
  AssigneeSummary,
  EmployeeAssetResource,
} from './entities/asset.entity';

// ─── Valid status transitions via PATCH (spec BR-7 + Clarification Q3) ────────
// /assign and /return handle assigned <-> available transitions; PATCH covers
// all other status changes. `assigned` cannot be set via PATCH at all (422 at
// Zod); transitions listed here produce 409 when disallowed.
const VALID_TRANSITIONS: Record<PrismaAssetStatus, PrismaAssetStatus[]> = {
  available: ['under_repair', 'retired'],
  under_repair: ['available', 'retired'],
  assigned: [], // PATCH cannot change status of an assigned asset — must /return first
  retired: ['available'], // Q3: reversible to available; to any other state, go via available
};

type AssetWithAssignee = Asset & {
  assignee:
    | (Pick<Employee, 'id' | 'name'> & { employeeId: string })
    | null;
};

// Minimal projection for Employee used when serializing an asset's assignee.
// Prisma returns camelCase; we serialize to snake_case for the API.
const ASSIGNEE_SELECT = {
  id: true,
  name: true,
  employeeId: true,
} as const;

@Injectable()
export class AssetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employeeService: EmployeeService,
    private readonly idGen: IdGeneratorService,
  ) {}

  // ───────────────────────── Helpers ─────────────────────────

  /** Format a sequence value as AST{6-digit zero-padded}. */
  private formatAssetId(n: number): string {
    return `AST${String(n).padStart(6, '0')}`;
  }

  /** Auto-derive warranty_expires_at from purchase_date + warranty_months when both present. */
  private deriveWarrantyExpiry(purchaseDate: Date | null, warrantyMonths: number | null): Date | null {
    if (!purchaseDate || warrantyMonths == null) return null;
    const d = new Date(purchaseDate);
    d.setUTCMonth(d.getUTCMonth() + warrantyMonths);
    return d;
  }

  /** Run a body under `SELECT ... FOR UPDATE` on the asset row, inside a transaction. */
  private async withAssetLock<T>(
    id: string,
    cb: (tx: Prisma.TransactionClient, asset: { id: string; status: PrismaAssetStatus; assignedTo: string | null }) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; status: PrismaAssetStatus; assigned_to: string | null }>
      >`SELECT id, status, assigned_to FROM "assets" WHERE id = ${id}::uuid AND is_active = TRUE FOR UPDATE`;

      if (rows.length === 0) {
        throw new NotFoundException({ messageKey: 'asset.not_found' });
      }

      const row = rows[0];
      return cb(tx, { id: row.id, status: row.status, assignedTo: row.assigned_to });
    });
  }

  /** Convert a Prisma Asset (with optional assignee include) to the admin API resource shape. */
  private toAdminResource(asset: AssetWithAssignee): AdminAssetResource {
    const assignee: AssigneeSummary | null = asset.assignee
      ? {
          id: asset.assignee.id,
          name: asset.assignee.name,
          employee_id: asset.assignee.employeeId,
        }
      : null;

    return {
      id: asset.id,
      asset_id: asset.assetId,
      name: asset.name,
      description: asset.description,
      serial_number: asset.serialNumber,
      brand: asset.brand,
      model: asset.model,
      location: asset.location,
      category: asset.category,
      status: asset.status,
      condition: asset.condition,
      is_active: asset.isActive,
      purchase_date: asset.purchaseDate ? asset.purchaseDate.toISOString().split('T')[0] : null,
      purchase_cost: asset.purchaseCost ? Number(asset.purchaseCost) : null,
      warranty_months: asset.warrantyMonths,
      warranty_expires_at: asset.warrantyExpiresAt ? asset.warrantyExpiresAt.toISOString().split('T')[0] : null,
      assigned_to: assignee,
      assigned_at: asset.assignedAt ? asset.assignedAt.toISOString() : null,
      created_at: asset.createdAt.toISOString(),
      updated_at: asset.updatedAt.toISOString(),
    };
  }

  /** Convert a Prisma Asset (minimal projection) to the employee slim resource. */
  private toEmployeeResource(asset: Pick<Asset, 'id' | 'name' | 'description' | 'serialNumber' | 'category' | 'condition' | 'assignedAt'>): EmployeeAssetResource {
    return {
      id: asset.id,
      name: asset.name,
      description: asset.description,
      serial_number: asset.serialNumber,
      category: asset.category,
      condition: asset.condition,
      // asset.assignedAt is non-null here because the caller filters assignedTo != null
      assigned_at: asset.assignedAt!.toISOString(),
    };
  }

  // ───────────────────────── List ─────────────────────────

  async list(query: QueryAssetDto): Promise<{ messageKey: string; data: AdminAssetResource[]; meta: { page: number; limit: number; total: number; totalPages: number } }> {
    const { search, category, status, condition, assigned_to, sort_by, sort_order, page, limit } = query;

    const where: Prisma.AssetWhereInput = { isActive: true };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { serialNumber: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;
    if (status) where.status = status;
    if (condition) where.condition = condition;
    if (assigned_to) where.assignedTo = assigned_to;

    // Map API sort_by → Prisma field
    const sortFieldMap: Record<string, keyof Prisma.AssetOrderByWithRelationInput> = {
      name: 'name',
      category: 'category',
      status: 'status',
      purchase_date: 'purchaseDate',
      created_at: 'createdAt',
    };
    const orderBy: Prisma.AssetOrderByWithRelationInput = {
      [sortFieldMap[sort_by]]: sort_order,
    };

    const [assets, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        include: { assignee: { select: ASSIGNEE_SELECT } },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.asset.count({ where }),
    ]);

    return {
      messageKey: 'asset.list_retrieved',
      data: (assets as AssetWithAssignee[]).map((a) => this.toAdminResource(a)),
      meta: {
        page,
        limit,
        total,
        totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
      },
    };
  }

  // ───────────────────────── Detail ─────────────────────────

  async findById(id: string): Promise<{ messageKey: string; data: AdminAssetResource }> {
    const asset = await this.prisma.asset.findFirst({
      where: { id, isActive: true },
      include: { assignee: { select: ASSIGNEE_SELECT } },
    });
    if (!asset) throw new NotFoundException({ messageKey: 'asset.not_found' });
    return { messageKey: 'asset.retrieved', data: this.toAdminResource(asset as AssetWithAssignee) };
  }

  // ───────────────────────── Create ─────────────────────────

  async create(dto: CreateAssetDto): Promise<{ messageKey: string; data: AdminAssetResource }> {
    // Defense in depth — Zod already rejects dto.status === 'assigned'
    if ((dto.status as string) === 'assigned') {
      throw new BadRequestException({ messageKey: 'asset.cannot_set_assigned' });
    }

    const purchaseDate = dto.purchase_date ? new Date(dto.purchase_date) : null;
    const warrantyMonths = dto.warranty_months ?? null;
    const warrantyExpiresAt =
      dto.warranty_expires_at
        ? new Date(dto.warranty_expires_at)
        : this.deriveWarrantyExpiry(purchaseDate, warrantyMonths);

    try {
      const asset = await this.prisma.$transaction(async (tx) => {
        const seq = await tx.$queryRaw<Array<{ nextval: bigint }>>`SELECT nextval('asset_id_seq') AS nextval`;
        const nextVal = Number(seq[0].nextval);
        const assetId = this.formatAssetId(nextVal);

        return tx.asset.create({
          data: {
            id: this.idGen.generate(),
            assetId,
            name: dto.name,
            description: dto.description ?? null,
            serialNumber: dto.serial_number,
            brand: dto.brand ?? null,
            model: dto.model ?? null,
            location: dto.location ?? null,
            warrantyMonths,
            category: dto.category,
            status: dto.status ?? 'available',
            condition: dto.condition,
            purchaseDate,
            purchaseCost: dto.purchase_cost ?? null,
            warrantyExpiresAt,
            // isActive defaults to true; assignedTo/assignedAt default to null
          },
          include: { assignee: { select: ASSIGNEE_SELECT } },
        });
      });

      return { messageKey: 'asset.created', data: this.toAdminResource(asset as AssetWithAssignee) };
    } catch (e) {
      if (this.isUniqueConstraintOn(e, 'serial_number')) {
        throw new ConflictException({ messageKey: 'asset.duplicate_serial', errors: { serial_number: ['Serial number already exists'] } });
      }
      throw e;
    }
  }

  // ───────────────────────── Update ─────────────────────────

  async update(id: string, dto: UpdateAssetDto): Promise<{ messageKey: string; data: AdminAssetResource }> {
    if ((dto as Record<string, unknown>).assigned_to !== undefined || (dto as Record<string, unknown>).assigned_at !== undefined) {
      throw new BadRequestException('assigned_to and assigned_at are server-controlled and cannot be set via PATCH');
    }
    if ((dto.status as string) === 'assigned') {
      throw new BadRequestException('status=assigned cannot be set via PATCH; use /assign endpoint');
    }

    const existing = await this.prisma.asset.findFirst({ where: { id, isActive: true } });
    if (!existing) throw new NotFoundException({ messageKey: 'asset.not_found' });

    // Serial-number uniqueness excluding self
    if (dto.serial_number && dto.serial_number !== existing.serialNumber) {
      const dup = await this.prisma.asset.findFirst({
        where: { serialNumber: dto.serial_number, id: { not: id } },
      });
      if (dup) {
        throw new ConflictException({ messageKey: 'asset.duplicate_serial', errors: { serial_number: ['Serial number already exists'] } });
      }
    }

    // Status transition guard
    if (dto.status && dto.status !== existing.status) {
      const allowed = VALID_TRANSITIONS[existing.status];
      if (!allowed.includes(dto.status)) {
        throw new ConflictException(`Invalid status transition: ${existing.status} → ${dto.status}`);
      }
    }

    // Warranty recalculation
    const purchaseDateChanged = Object.prototype.hasOwnProperty.call(dto, 'purchase_date');
    const warrantyMonthsChanged = Object.prototype.hasOwnProperty.call(dto, 'warranty_months');
    const warrantyExpiresAtExplicit = Object.prototype.hasOwnProperty.call(dto, 'warranty_expires_at');

    const mergedPurchaseDate =
      purchaseDateChanged
        ? (dto.purchase_date ? new Date(dto.purchase_date) : null)
        : existing.purchaseDate;

    const mergedWarrantyMonths =
      warrantyMonthsChanged ? (dto.warranty_months ?? null) : existing.warrantyMonths;

    let newWarrantyExpiresAt: Date | null | undefined = undefined;
    if (warrantyExpiresAtExplicit) {
      // Explicit override wins
      newWarrantyExpiresAt = dto.warranty_expires_at ? new Date(dto.warranty_expires_at) : null;
    } else if (purchaseDateChanged || warrantyMonthsChanged) {
      // Recompute from merged inputs
      newWarrantyExpiresAt = this.deriveWarrantyExpiry(mergedPurchaseDate, mergedWarrantyMonths);
    }
    // else: leave untouched

    const data: Prisma.AssetUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.serial_number !== undefined) data.serialNumber = dto.serial_number;
    if (dto.brand !== undefined) data.brand = dto.brand;
    if (dto.model !== undefined) data.model = dto.model;
    if (dto.location !== undefined) data.location = dto.location;
    if (dto.warranty_months !== undefined) data.warrantyMonths = dto.warranty_months;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.condition !== undefined) data.condition = dto.condition;
    if (dto.purchase_date !== undefined) data.purchaseDate = dto.purchase_date ? new Date(dto.purchase_date) : null;
    if (dto.purchase_cost !== undefined) data.purchaseCost = dto.purchase_cost;
    if (newWarrantyExpiresAt !== undefined) data.warrantyExpiresAt = newWarrantyExpiresAt;

    try {
      const updated = await this.prisma.asset.update({
        where: { id },
        data,
        include: { assignee: { select: ASSIGNEE_SELECT } },
      });
      return { messageKey: 'asset.updated', data: this.toAdminResource(updated as AssetWithAssignee) };
    } catch (e) {
      if (this.isUniqueConstraintOn(e, 'serial_number')) {
        throw new ConflictException({ messageKey: 'asset.duplicate_serial', errors: { serial_number: ['Serial number already exists'] } });
      }
      throw e;
    }
  }

  // ───────────────────────── Soft-delete ─────────────────────────

  async softDelete(id: string): Promise<void> {
    const existing = await this.prisma.asset.findFirst({ where: { id, isActive: true } });
    if (!existing) throw new NotFoundException({ messageKey: 'asset.not_found' });
    if (existing.status === 'assigned' || existing.status === 'under_repair') {
      throw new ConflictException(`Asset cannot be deleted while ${existing.status}; return or complete repair first`);
    }
    await this.prisma.asset.update({ where: { id }, data: { isActive: false } });
  }

  // ───────────────────────── Assign ─────────────────────────

  async assign(id: string, dto: AssignAssetDto): Promise<{ messageKey: string; data: AdminAssetResource }> {
    // Validate employee exists (outside lock — employee row is not the contested resource)
    await this.employeeService.findById(dto.employee_id); // throws NotFoundException if absent

    const updated = await this.withAssetLock(id, async (tx, asset) => {
      if (asset.status !== 'available') {
        throw new ConflictException(`Asset is ${asset.status} and cannot be assigned`);
      }
      return tx.asset.update({
        where: { id },
        data: {
          status: 'assigned',
          assignedTo: dto.employee_id,
          assignedAt: new Date(),
        },
        include: { assignee: { select: ASSIGNEE_SELECT } },
      });
    });

    return { messageKey: 'asset.assigned', data: this.toAdminResource(updated as AssetWithAssignee) };
  }

  // ───────────────────────── Return ─────────────────────────

  async returnAsset(id: string): Promise<{ messageKey: string; data: AdminAssetResource }> {
    const updated = await this.withAssetLock(id, async (tx, asset) => {
      if (asset.status !== 'assigned') {
        throw new ConflictException(`Asset is ${asset.status} and cannot be returned`);
      }
      return tx.asset.update({
        where: { id },
        data: {
          status: 'available',
          assignedTo: null,
          assignedAt: null,
        },
        include: { assignee: { select: ASSIGNEE_SELECT } },
      });
    });

    return { messageKey: 'asset.returned', data: this.toAdminResource(updated as AssetWithAssignee) };
  }

  // ───────────────────────── Employee list ─────────────────────────

  async listForEmployee(
    userId: string,
    params: { page: number; limit: number },
  ): Promise<{ messageKey: string; data: EmployeeAssetResource[]; meta: { page: number; limit: number; total: number; totalPages: number } }> {
    const { page, limit } = params;
    const where: Prisma.AssetWhereInput = { assignedTo: userId, isActive: true };

    const [assets, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        select: {
          id: true,
          name: true,
          description: true,
          serialNumber: true,
          category: true,
          condition: true,
          assignedAt: true,
        },
        orderBy: { assignedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.asset.count({ where }),
    ]);

    return {
      messageKey: 'asset.employee_list_retrieved',
      data: assets.map((a) => this.toEmployeeResource(a)),
      meta: {
        page,
        limit,
        total,
        totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
      },
    };
  }

  // ───────────────────────── Utility ─────────────────────────

  /** Detect Prisma's P2002 unique-constraint error on a specific column. */
  private isUniqueConstraintOn(e: unknown, column: string): boolean {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = (e.meta as { target?: string | string[] } | undefined)?.target;
      if (Array.isArray(target)) return target.includes(column);
      if (typeof target === 'string') return target.includes(column);
    }
    return false;
  }
}
