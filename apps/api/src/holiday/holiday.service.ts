import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import isLeapYear from 'dayjs/plugin/isLeapYear';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { HolidaySerializer } from './serializers/holiday.serializer';
import { HolidayEmployeeSerializer } from './serializers/holiday-employee.serializer';
import type {
  CreateHolidayDto,
  UpdateHolidayDto,
  AdminHolidayQueryDto,
  EmployeeHolidayQueryDto,
} from '@hrm/dto';
import type {
  HolidayEmployeeItem,
  HolidayResource,
  PaginationMeta,
} from '@hrm/types';
import { Prisma } from '@prisma/client';
import type { Department, Holiday, HolidayType } from '@prisma/client';

dayjs.extend(isLeapYear);

interface ListResult {
  data: HolidayResource[];
  meta: PaginationMeta;
}

interface CreateResult {
  data: HolidayResource;
  warning?: string;
}

@Injectable()
export class HolidayService {
  private readonly logger = new Logger(HolidayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly serializer: HolidaySerializer,
    private readonly employeeSerializer: HolidayEmployeeSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  // ==========================================================================
  // Admin endpoints
  // ==========================================================================

  async list(query: AdminHolidayQueryDto): Promise<ListResult> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 20;
    const includeInactive = query.include_inactive ?? false;

    const [holidays, total] = query.department_id
      ? await this.listWithDepartmentFilter(query, page, perPage, includeInactive)
      : await this.listWithoutDepartmentFilter(query, page, perPage, includeInactive);

    const deptMap = await this.hydrateDepartmentMap(holidays);

    return {
      data: this.serializer.serializeMany(holidays, deptMap),
      meta: {
        page,
        limit: perPage,
        total,
        totalPages: perPage > 0 ? Math.ceil(total / perPage) : 0,
      },
    };
  }

  async findById(id: string): Promise<HolidayResource> {
    const holiday = await this.prisma.holiday.findUnique({ where: { id } });
    if (!holiday) throw new NotFoundException({ messageKey: 'holiday.not_found' });
    const deptMap = await this.hydrateDepartmentMap([holiday]);
    return this.serializer.serialize(holiday, deptMap);
  }

  async create(dto: CreateHolidayDto): Promise<CreateResult> {
    await this.ensureDepartmentsExist(dto.departments);

    const created = await this.prisma.holiday.create({
      data: { id: this.idGen.generate(), ...this.toPrismaCreateInput(dto) },
    });

    const warning = await this.checkScopeDuplicate(
      created.id,
      created.date,
      created.departments as string[] | null,
    );

    const deptMap = await this.hydrateDepartmentMap([created]);
    return {
      data: this.serializer.serialize(created, deptMap),
      ...(warning ? { warning } : {}),
    };
  }

  async update(id: string, dto: UpdateHolidayDto): Promise<HolidayResource> {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'holiday.not_found' });

    // Merge DTO onto existing row (in-memory) so we can re-validate cross-field rules.
    const merged = {
      date: dto.date ? this.parseDate(dto.date) : existing.date,
      endDate:
        dto.end_date !== undefined
          ? dto.end_date === null
            ? null
            : this.parseDate(dto.end_date)
          : existing.endDate,
      isRecurring: dto.is_recurring ?? existing.isRecurring,
    };

    if (merged.endDate && merged.endDate < merged.date) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { end_date: ['end_date must be on or after date'] },
      });
    }
    if (
      merged.isRecurring &&
      merged.endDate &&
      merged.date.getUTCFullYear() !== merged.endDate.getUTCFullYear()
    ) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: {
          end_date: [
            'Recurring holidays cannot span across years — end_date must have the same year as date',
          ],
        },
      });
    }

    if (dto.departments !== undefined) {
      await this.ensureDepartmentsExist(dto.departments);
    }

    const data: Prisma.HolidayUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.date !== undefined) data.date = this.parseDate(dto.date);
    if (dto.end_date !== undefined) {
      data.endDate = dto.end_date === null ? null : this.parseDate(dto.end_date);
    }
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.type !== undefined) data.type = dto.type as HolidayType;
    if (dto.is_recurring !== undefined) data.isRecurring = dto.is_recurring;
    if (dto.is_paid !== undefined) data.isPaid = dto.is_paid;
    if (dto.departments !== undefined) {
      data.departments =
        dto.departments === null ? Prisma.JsonNull : (dto.departments as Prisma.InputJsonValue);
    }
    if (dto.color !== undefined) data.color = dto.color;
    if (dto.is_active !== undefined) data.isActive = dto.is_active;

    const updated = await this.prisma.holiday.update({ where: { id }, data });
    const deptMap = await this.hydrateDepartmentMap([updated]);
    return this.serializer.serialize(updated, deptMap);
  }

  async delete(id: string): Promise<{ id: string }> {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'holiday.not_found' });
    await this.prisma.holiday.delete({ where: { id } });
    return { id };
  }

  // ==========================================================================
  // Employee endpoint
  // ==========================================================================

  async listForEmployee(
    employeeId: string,
    query: EmployeeHolidayQueryDto,
  ): Promise<{ data: HolidayEmployeeItem[] }> {
    const targetYear = query.year ?? new Date().getFullYear();
    const upcoming = query.upcoming ?? false;

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { departmentId: true },
    });
    const departmentId = employee?.departmentId ?? null;

    const holidays = await this.fetchHolidaysForEmployeeYear(departmentId, targetYear);

    // Materialize dates per holiday (Feb 29 rule for recurring).
    const todayStart = this.startOfTodayUtc();
    const rows: Array<{
      holiday: Holiday;
      resolvedDate: Date;
      resolvedEndDate: Date | null;
    }> = [];

    for (const h of holidays) {
      const { resolvedDate, resolvedEndDate } = this.materializeHoliday(h, targetYear);
      if (upcoming) {
        const dateVisible = resolvedDate >= todayStart;
        const endVisible = resolvedEndDate !== null && resolvedEndDate >= todayStart;
        if (!dateVisible && !endVisible) continue;
      }
      rows.push({ holiday: h, resolvedDate, resolvedEndDate });
    }

    rows.sort((a, b) => {
      const t = a.resolvedDate.getTime() - b.resolvedDate.getTime();
      return t !== 0 ? t : a.holiday.id.localeCompare(b.holiday.id);
    });

    return {
      data: rows.map((r) =>
        this.employeeSerializer.serialize(r.holiday, r.resolvedDate, r.resolvedEndDate),
      ),
    };
  }

  // ==========================================================================
  // M07 integration — range-based holiday date lookup
  // ==========================================================================

  /**
   * Returns a flat, deduplicated Date[] of every holiday date within the
   * [startDate, endDate] window (inclusive). Multi-day holidays are expanded
   * into every constituent date. Recurring holidays are materialized per
   * matching year (Feb 29 → Feb 28 in non-leap years).
   *
   * Inactive holidays are always excluded. Department filter is optional:
   *   - `undefined` → include all holidays (company-wide + department-scoped)
   *   - UUID → include company-wide (`departments IS NULL`) + holidays whose
   *     `departments` array contains that UUID
   */
  async getHolidayDatesForRange(
    startDate: Date,
    endDate: Date,
    departmentId?: string,
  ): Promise<Date[]> {
    const holidays = await this.fetchActiveHolidaysForRange(departmentId);

    const startYear = startDate.getUTCFullYear();
    const endYear = endDate.getUTCFullYear();
    const seen = new Set<string>();
    const results: Date[] = [];

    for (const h of holidays) {
      for (let y = startYear; y <= endYear; y++) {
        if (!h.isRecurring && h.date.getUTCFullYear() !== y) continue;
        const dates = this.expandHoliday(h, y, startDate, endDate);
        for (const d of dates) {
          const key = this.isoDateUtc(d);
          if (!seen.has(key)) {
            seen.add(key);
            results.push(d);
          }
        }
      }
    }

    results.sort((a, b) => a.getTime() - b.getTime());
    return results;
  }

  // ==========================================================================
  // Private — query helpers
  // ==========================================================================

  private async listWithoutDepartmentFilter(
    query: AdminHolidayQueryDto,
    page: number,
    perPage: number,
    includeInactive: boolean,
  ): Promise<[Holiday[], number]> {
    const where: Prisma.HolidayWhereInput = {};
    if (query.year !== undefined) {
      where.OR = [
        { isRecurring: true },
        {
          date: {
            gte: new Date(Date.UTC(query.year, 0, 1)),
            lte: new Date(Date.UTC(query.year, 11, 31)),
          },
        },
      ];
    }
    if (query.is_recurring !== undefined) where.isRecurring = query.is_recurring;
    if (query.search) where.name = { contains: query.search, mode: 'insensitive' };
    if (!includeInactive) where.isActive = true;

    const [items, total] = await Promise.all([
      this.prisma.holiday.findMany({
        where,
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.holiday.count({ where }),
    ]);
    return [items, total];
  }

  private async listWithDepartmentFilter(
    query: AdminHolidayQueryDto,
    page: number,
    perPage: number,
    includeInactive: boolean,
  ): Promise<[Holiday[], number]> {
    const departmentId = query.department_id!;
    const filters: Prisma.Sql[] = [
      Prisma.sql`(departments IS NULL OR departments @> to_jsonb(ARRAY[${departmentId}::uuid]::uuid[]))`,
    ];
    if (query.year !== undefined) {
      filters.push(
        Prisma.sql`(is_recurring = TRUE OR EXTRACT(YEAR FROM date) = ${query.year})`,
      );
    }
    if (query.is_recurring !== undefined) {
      filters.push(Prisma.sql`is_recurring = ${query.is_recurring}`);
    }
    if (query.search) {
      filters.push(Prisma.sql`name ILIKE ${'%' + query.search + '%'}`);
    }
    if (!includeInactive) {
      filters.push(Prisma.sql`is_active = TRUE`);
    }

    const whereClause = Prisma.join(filters, ' AND ');
    const offset = (page - 1) * perPage;

    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT * FROM holidays
      WHERE ${whereClause}
      ORDER BY date ASC, id ASC
      OFFSET ${offset} LIMIT ${perPage}
    `;
    const countRows = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM holidays WHERE ${whereClause}
    `;

    const holidays = rows.map(this.mapRawRowToHoliday);
    const total = Number(countRows[0]?.count ?? 0);
    return [holidays, total];
  }

  private async fetchHolidaysForEmployeeYear(
    departmentId: string | null,
    year: number,
  ): Promise<Holiday[]> {
    // Same department-containment semantics as admin list; is_active = true hard-coded.
    if (!departmentId) {
      return this.prisma.holiday.findMany({
        where: {
          isActive: true,
          OR: [
            { isRecurring: true },
            {
              date: {
                gte: new Date(Date.UTC(year, 0, 1)),
                lte: new Date(Date.UTC(year, 11, 31)),
              },
            },
          ],
          departments: { equals: Prisma.DbNull },
        },
        orderBy: { date: 'asc' },
      });
    }

    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT * FROM holidays
      WHERE is_active = TRUE
        AND (departments IS NULL OR departments @> to_jsonb(ARRAY[${departmentId}::uuid]::uuid[]))
        AND (is_recurring = TRUE OR EXTRACT(YEAR FROM date) = ${year})
      ORDER BY date ASC
    `;
    return rows.map(this.mapRawRowToHoliday);
  }

  private async fetchActiveHolidaysForRange(
    departmentId: string | undefined,
  ): Promise<Holiday[]> {
    if (!departmentId) {
      return this.prisma.holiday.findMany({
        where: { isActive: true },
        orderBy: { date: 'asc' },
      });
    }
    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT * FROM holidays
      WHERE is_active = TRUE
        AND (departments IS NULL OR departments @> to_jsonb(ARRAY[${departmentId}::uuid]::uuid[]))
      ORDER BY date ASC
    `;
    return rows.map(this.mapRawRowToHoliday);
  }

  private async hydrateDepartmentMap(
    holidays: Holiday[],
  ): Promise<Map<string, Department>> {
    const ids = this.serializer.collectDepartmentIds(holidays);
    if (ids.length === 0) return new Map();
    const depts = await this.prisma.department.findMany({
      where: { id: { in: ids } },
    });
    return new Map(depts.map((d) => [d.id, d]));
  }

  private async ensureDepartmentsExist(
    departments: string[] | null | undefined,
  ): Promise<void> {
    if (departments === null || departments === undefined || departments.length === 0) {
      return;
    }
    const existing = await this.prisma.department.findMany({
      where: { id: { in: departments } },
      select: { id: true },
    });
    const existingSet = new Set(existing.map((d) => d.id));
    const errors: Record<string, string[]> = {};
    departments.forEach((id, i) => {
      if (!existingSet.has(id)) {
        errors[`departments.${i}`] = ['Department not found'];
      }
    });
    if (Object.keys(errors).length > 0) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors,
      });
    }
  }

  private async checkScopeDuplicate(
    newId: string,
    date: Date,
    departments: string[] | null,
  ): Promise<string | undefined> {
    const candidates = await this.prisma.holiday.findMany({
      where: { date, id: { not: newId } },
    });
    const isMatch = (other: Holiday): boolean => {
      const otherDepts = other.departments as string[] | null;
      if (departments === null) return otherDepts === null;
      if (otherDepts === null) return false;
      if (otherDepts.length !== departments.length) return false;
      const a = [...otherDepts].sort();
      const b = [...departments].sort();
      return a.every((v, i) => v === b[i]);
    };
    const match = candidates.find(isMatch);
    if (!match) return undefined;

    const scopeLabel =
      departments === null
        ? 'company-wide'
        : `the same ${departments.length} department(s)`;
    const msg = `A holiday already exists for ${this.isoDateUtc(date)} with the same scope (${scopeLabel})`;
    this.logger.warn(`${msg} — existing holiday id=${match.id}, new id=${newId}`);
    return msg;
  }

  private toPrismaCreateInput(dto: CreateHolidayDto): Omit<Prisma.HolidayCreateInput, 'id'> {
    return {
      name: dto.name,
      date: this.parseDate(dto.date),
      endDate: dto.end_date ? this.parseDate(dto.end_date) : null,
      description: dto.description ?? null,
      type: dto.type as HolidayType,
      isRecurring: dto.is_recurring,
      isPaid: dto.is_paid ?? true,
      departments:
        dto.departments === null || dto.departments === undefined
          ? Prisma.JsonNull
          : (dto.departments as Prisma.InputJsonValue),
      color: dto.color ?? '#3B82F6',
      isActive: dto.is_active ?? true,
    };
  }

  // ==========================================================================
  // Private — date helpers (Feb 29 rule + multi-day expansion)
  // ==========================================================================

  /**
   * Materialize a recurring stored date against a target year. If the stored
   * date is Feb 29 and the target year is not a leap year, substitutes Feb 28.
   * Non-recurring dates are returned as-is (the caller is responsible for
   * deciding whether to materialize).
   */
  private materializeRecurring(storedDate: Date, targetYear: number): Date {
    const m = storedDate.getUTCMonth(); // 0-indexed
    const d = storedDate.getUTCDate();
    if (m === 1 && d === 29 && !dayjs(`${targetYear}-01-01`).isLeapYear()) {
      return new Date(Date.UTC(targetYear, 1, 28));
    }
    return new Date(Date.UTC(targetYear, m, d));
  }

  private materializeHoliday(
    holiday: Holiday,
    targetYear: number,
  ): { resolvedDate: Date; resolvedEndDate: Date | null } {
    const resolvedDate = holiday.isRecurring
      ? this.materializeRecurring(holiday.date, targetYear)
      : holiday.date;
    const resolvedEndDate = holiday.endDate
      ? holiday.isRecurring
        ? this.materializeRecurring(holiday.endDate, targetYear)
        : holiday.endDate
      : null;
    return { resolvedDate, resolvedEndDate };
  }

  /**
   * Expand a holiday for a specific target year and intersect the result with
   * the requested [windowStart, windowEnd] window (inclusive on both ends).
   */
  private expandHoliday(
    holiday: Holiday,
    targetYear: number,
    windowStart: Date,
    windowEnd: Date,
  ): Date[] {
    const { resolvedDate, resolvedEndDate } = this.materializeHoliday(holiday, targetYear);
    const endDate = resolvedEndDate ?? resolvedDate;
    const out: Date[] = [];
    let cur = new Date(resolvedDate.getTime());
    while (cur <= endDate) {
      if (cur >= windowStart && cur <= windowEnd) {
        out.push(new Date(cur.getTime()));
      }
      cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1));
    }
    return out;
  }

  private startOfTodayUtc(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  private isoDateUtc(d: Date): string {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseDate(isoDate: string): Date {
    return new Date(`${isoDate}T00:00:00.000Z`);
  }

  /**
   * Convert a raw row from $queryRaw (snake_case, untyped) into a Holiday
   * object matching the Prisma-generated shape (camelCase).
   */
  private mapRawRowToHoliday = (row: Record<string, unknown>): Holiday => {
    return {
      id: row['id'] as string,
      name: row['name'] as string,
      date: new Date(row['date'] as string | Date),
      endDate: row['end_date'] ? new Date(row['end_date'] as string | Date) : null,
      description: (row['description'] as string | null) ?? null,
      type: row['type'] as HolidayType,
      isRecurring: row['is_recurring'] as boolean,
      isPaid: row['is_paid'] as boolean,
      departments: (row['departments'] as Prisma.JsonValue) ?? null,
      color: (row['color'] as string | null) ?? null,
      isActive: row['is_active'] as boolean,
      createdAt: new Date(row['created_at'] as string | Date),
      updatedAt: new Date(row['updated_at'] as string | Date),
    };
  };
}
