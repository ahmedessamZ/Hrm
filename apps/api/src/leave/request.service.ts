import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { StorageService } from '../storage/storage.service';
import { BalanceService } from './balance.service';
import { ApprovalService } from './approval.service';
import { RequestSerializer } from './serializers/request.serializer';
import { RequestListSerializer } from './serializers/request-list.serializer';
import { BalanceSerializer } from './serializers/balance.serializer';
import type { RequestResource, RequestListItem, BalanceResource } from '@hrm/types';
import type {
  CreateVacationRequestDto,
  CreateAttendanceRequestDto,
  RequestQueryDto,
  ManagerToReviewQueryDto,
  TeamRequestQueryDto,
} from '@hrm/dto';
import type { Prisma } from '@prisma/client';
import type { LeavePageResult } from './types';

dayjs.extend(isoWeek);

const REQUEST_INCLUDE = {
  approvals: true,
  attachments: { include: { file: true } },
} as const;

@Injectable()
export class RequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly balanceService: BalanceService,
    private readonly approvalService: ApprovalService,
    private readonly requestSerializer: RequestSerializer,
    private readonly listSerializer: RequestListSerializer,
    private readonly balanceSerializer: BalanceSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  async submitVacation(
    employeeId: string,
    dto: CreateVacationRequestDto,
    files?: Express.Multer.File[],
  ): Promise<RequestResource> {
    this.validateAttachments(files);

    return this.prisma.$transaction(
      async (tx) => {
        const [vt, employee] = await Promise.all([
          tx.vacationType.findUnique({ where: { id: dto.vacation_type_id } }),
          tx.employee.findUnique({ where: { id: employeeId } }),
        ]);

        if (!vt || !vt.isActive) {
          throw new NotFoundException('Vacation type not found or inactive');
        }
        if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

        const startDate = dayjs(dto.start_date);
        const endDate = dayjs(dto.end_date);

        if (vt.noticeDays > 0) {
          const minStart = dayjs().add(vt.noticeDays, 'day');
          if (startDate.isBefore(minStart, 'day')) {
            throw new UnprocessableEntityException(
              `This vacation type requires ${vt.noticeDays} days notice`,
            );
          }
        }

        const workingDates = await this.balanceService.workingDatesInRange(
          employeeId,
          startDate.toDate(),
          endDate.toDate(),
          tx,
        );

        if (workingDates.length === 0) {
          throw new UnprocessableEntityException(
            'No working days found in the selected date range',
          );
        }

        const overlap = await tx.request.findFirst({
          where: {
            employeeId,
            type: 'vacation',
            status: { in: ['pending', 'escalated', 'approved'] },
            startDate: { lte: endDate.toDate() },
            endDate: { gte: startDate.toDate() },
          },
        });
        if (overlap) {
          throw new UnprocessableEntityException(
            'Overlapping vacation request already exists',
          );
        }

        const affectedYears = [...new Set(workingDates.map((d) => parseInt(d.split('-')[0])))];
        const balances = await Promise.all(
          affectedYears.map((year) =>
            this.balanceService.calculateForYear(employeeId, vt.id, year, tx),
          ),
        );

        for (let i = 0; i < affectedYears.length; i++) {
          const year = affectedYears[i];
          const balance = balances[i];

          if (!balance.unlocked) {
            throw new UnprocessableEntityException(
              `You have not yet unlocked ${vt.name} for ${year}`,
            );
          }

          const daysThisYear = this.balanceService.daysInYear(year, workingDates);
          if (daysThisYear > balance.available) {
            throw new UnprocessableEntityException(
              `Insufficient balance for ${vt.name} in ${year}`,
            );
          }
        }

        if (vt.maxDaysPerMonth) {
          const monthGroups: Record<string, string[]> = {};
          for (const d of workingDates) {
            const ym = d.slice(0, 7);
            (monthGroups[ym] ??= []).push(d);
          }
          for (const [ym, dates] of Object.entries(monthGroups)) {
            const existing = await tx.request.findMany({
              where: {
                employeeId,
                vacationTypeId: vt.id,
                type: 'vacation',
                status: { in: ['pending', 'escalated', 'approved'] },
                startDate: { lte: dayjs(ym + '-01').endOf('month').toDate() },
                endDate: { gte: dayjs(ym + '-01').toDate() },
              },
              select: { startDate: true, endDate: true },
            });

            let usedInMonth = 0;
            for (const req of existing) {
              if (!req.startDate || !req.endDate) continue;
              const reqDates = await this.balanceService.workingDatesInRange(
                employeeId,
                req.startDate,
                req.endDate,
                tx,
              );
              usedInMonth += this.balanceService.daysInMonth(ym, reqDates);
            }
            usedInMonth += dates.length;
            if (usedInMonth > vt.maxDaysPerMonth) {
              throw new UnprocessableEntityException(
                `Monthly limit exceeded for ${vt.name} in ${ym}`,
              );
            }
          }
        }

        if (vt.maxDaysPerWeek) {
          const weekGroups: Record<string, string[]> = {};
          for (const d of workingDates) {
            const dt = dayjs(d);
            const key = `${dt.isoWeekYear()}-W${String(dt.isoWeek()).padStart(2, '0')}`;
            (weekGroups[key] ??= []).push(d);
          }
          for (const [isoKey, dates] of Object.entries(weekGroups)) {
            const [yearStr, weekStr] = isoKey.split('-W');
            const weekNum = parseInt(weekStr);
            const weekYear = parseInt(yearStr);
            // ISO week 1 always contains Jan 4; add (weekNum-1) weeks to find start
            const weekStart = dayjs(`${weekYear}-01-04`)
              .add(weekNum - 1, 'week')
              .startOf('isoWeek');
            const weekEnd = weekStart.endOf('isoWeek');

            const existing = await tx.request.findMany({
              where: {
                employeeId,
                vacationTypeId: vt.id,
                type: 'vacation',
                status: { in: ['pending', 'escalated', 'approved'] },
                startDate: { lte: weekEnd.toDate() },
                endDate: { gte: weekStart.toDate() },
              },
              select: { startDate: true, endDate: true },
            });

            let usedInWeek = 0;
            for (const req of existing) {
              if (!req.startDate || !req.endDate) continue;
              const reqDates = await this.balanceService.workingDatesInRange(
                employeeId,
                req.startDate,
                req.endDate,
                tx,
              );
              usedInWeek += this.balanceService.daysInIsoWeek(isoKey, reqDates);
            }
            usedInWeek += dates.length;
            if (usedInWeek > vt.maxDaysPerWeek) {
              throw new UnprocessableEntityException(
                `Weekly limit exceeded for ${vt.name} in ISO week ${isoKey}`,
              );
            }
          }
        }

        const { status, currentStage } = this.approvalService.initialStageForSubmission(
          vt.requiresManagerApproval,
          vt.requiresHrApproval,
          employee.reportingTo,
        );

        const totalDays = workingDates.length;

        const request = await tx.request.create({
          data: {
            id: this.idGen.generate(),
            employeeId,
            type: 'vacation',
            vacationTypeId: vt.id,
            status: status as Prisma.RequestUncheckedCreateInput['status'],
            currentStage: currentStage as Prisma.RequestUncheckedCreateInput['currentStage'],
            workflowRequiresManagerApproval: vt.requiresManagerApproval,
            workflowRequiresHrApproval: vt.requiresHrApproval,
            reason: dto.reason,
            startDate: startDate.toDate(),
            endDate: endDate.toDate(),
            totalDays,
          },
          include: REQUEST_INCLUDE,
        });

        if (files && files.length > 0) {
          for (const file of files) {
            const stored = await this.storageService.upload(
              file.buffer,
              file.mimetype,
              'request_attachments',
              file.originalname,
            );
            await tx.requestAttachment.create({
              data: { id: this.idGen.generate(), requestId: request.id, fileId: stored.id },
            });
          }
        }

        const full = await tx.request.findUniqueOrThrow({
          where: { id: request.id },
          include: REQUEST_INCLUDE,
        });

        return this.requestSerializer.serialize(full as Parameters<typeof this.requestSerializer.serialize>[0]);
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async submitAttendance(
    employeeId: string,
    dto: CreateAttendanceRequestDto,
    files?: Express.Multer.File[],
  ): Promise<RequestResource> {
    this.validateAttachments(files);

    return this.prisma.$transaction(
      async (tx) => {
        const [at, employee] = await Promise.all([
          tx.attendanceType.findUnique({ where: { id: dto.attendance_type_id } }),
          tx.employee.findUnique({ where: { id: employeeId } }),
        ]);

        if (!at || !at.isActive) {
          throw new NotFoundException('Attendance type not found or inactive');
        }
        if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

        const [startH, startM] = dto.start_time.split(':').map(Number);
        const [endH, endM] = dto.end_time.split(':').map(Number);
        const startMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        if (endMinutes <= startMinutes) {
          throw new UnprocessableEntityException('end_time must be after start_time');
        }

        const hours = (endMinutes - startMinutes) / 60;
        const requestDate = dayjs(dto.request_date);

        if (at.hasLimit && at.maxHoursPerRequest != null) {
          if (hours > Number(at.maxHoursPerRequest)) {
            throw new UnprocessableEntityException(
              `Request exceeds max ${at.maxHoursPerRequest} hours per request`,
            );
          }
        }

        const overlapStart = new Date(
          requestDate.year(),
          requestDate.month(),
          requestDate.date(),
          startH,
          startM,
        );
        const overlapEnd = new Date(
          requestDate.year(),
          requestDate.month(),
          requestDate.date(),
          endH,
          endM,
        );

        const overlap = await tx.request.findFirst({
          where: {
            employeeId,
            type: 'attendance',
            status: { in: ['pending', 'escalated', 'approved'] },
            requestDate: requestDate.toDate(),
            startTime: { lt: overlapEnd },
            endTime: { gt: overlapStart },
          },
        });
        if (overlap) {
          throw new UnprocessableEntityException(
            'Overlapping attendance request already exists for these dates and times',
          );
        }

        if (at.hasLimit) {
          const monthStart = requestDate.startOf('month').toDate();
          const monthEnd = requestDate.endOf('month').toDate();

          const monthRequests = await tx.request.findMany({
            where: {
              employeeId,
              attendanceTypeId: at.id,
              type: 'attendance',
              status: { in: ['pending', 'escalated', 'approved'] },
              requestDate: { gte: monthStart, lte: monthEnd },
            },
            select: { hours: true },
          });

          if (at.maxRequestsPerMonth != null) {
            if (monthRequests.length >= at.maxRequestsPerMonth) {
              throw new UnprocessableEntityException(
                `Monthly request count limit (${at.maxRequestsPerMonth}) exceeded for ${at.name}`,
              );
            }
          }

          if (at.maxHoursPerMonth != null) {
            const usedHours = monthRequests.reduce(
              (sum, r) => sum + (r.hours ? Number(r.hours) : 0),
              0,
            );
            if (usedHours + hours > at.maxHoursPerMonth) {
              throw new UnprocessableEntityException(
                `Monthly hours limit (${at.maxHoursPerMonth}h) exceeded for ${at.name}`,
              );
            }
          }
        }

        const { status, currentStage } = this.approvalService.initialStageForSubmission(
          false,
          at.requiresApproval,
          null,
        );

        const baseDate = requestDate.toDate();
        const startTime = new Date(baseDate);
        startTime.setHours(startH, startM, 0, 0);
        const endTime = new Date(baseDate);
        endTime.setHours(endH, endM, 0, 0);

        const request = await tx.request.create({
          data: {
            id: this.idGen.generate(),
            employeeId,
            type: 'attendance',
            attendanceTypeId: at.id,
            status: status as Prisma.RequestUncheckedCreateInput['status'],
            currentStage: currentStage as Prisma.RequestUncheckedCreateInput['currentStage'],
            workflowRequiresManagerApproval: false,
            workflowRequiresHrApproval: at.requiresApproval,
            reason: dto.reason,
            requestDate: baseDate,
            startTime,
            endTime,
            hours,
          },
          include: REQUEST_INCLUDE,
        });

        if (files && files.length > 0) {
          for (const file of files) {
            const stored = await this.storageService.upload(
              file.buffer,
              file.mimetype,
              'request_attachments',
              file.originalname,
            );
            await tx.requestAttachment.create({
              data: { id: this.idGen.generate(), requestId: request.id, fileId: stored.id },
            });
          }
        }

        const full = await tx.request.findUniqueOrThrow({
          where: { id: request.id },
          include: REQUEST_INCLUDE,
        });

        return this.requestSerializer.serialize(full as Parameters<typeof this.requestSerializer.serialize>[0]);
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async listOwn(
    employeeId: string,
    query: RequestQueryDto,
  ): Promise<LeavePageResult<RequestListItem>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.RequestWhereInput = { employeeId };
    if (query.status) where.status = query.status as Prisma.RequestWhereInput['status'];
    if (query.type) where.type = query.type as Prisma.RequestWhereInput['type'];

    const sortBy = query.sort_by === 'start_date' ? 'startDate' : query.sort_by === 'status' ? 'status' : 'createdAt';

    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { [sortBy]: query.sort_order ?? 'desc' },
      }),
      this.prisma.request.count({ where }),
    ]);

    return {
      data: this.listSerializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async listAdmin(query: RequestQueryDto): Promise<LeavePageResult<RequestListItem>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.RequestWhereInput = {};
    if (query.status) where.status = query.status as Prisma.RequestWhereInput['status'];
    if (query.stage) where.currentStage = query.stage as Prisma.RequestWhereInput['currentStage'];
    if (query.type) where.type = query.type as Prisma.RequestWhereInput['type'];
    if (query.employee_id) where.employeeId = query.employee_id;
    if (query.date_from || query.date_to) {
      where.startDate = {};
      if (query.date_from) where.startDate.gte = new Date(query.date_from);
      if (query.date_to) where.startDate.lte = new Date(query.date_to);
    }

    const sortBy = query.sort_by === 'start_date' ? 'startDate' : query.sort_by === 'status' ? 'status' : 'createdAt';

    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { [sortBy]: query.sort_order ?? 'desc' },
        include: {
          employee: { select: { id: true, name: true, avatar: true } },
        },
      }),
      this.prisma.request.count({ where }),
    ]);

    return {
      data: this.listSerializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async getById(id: string, scope: 'admin' | { employeeId: string }): Promise<RequestResource> {
    const request = await this.prisma.request.findUnique({
      where: { id },
      include: REQUEST_INCLUDE,
    });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (scope !== 'admin' && request.employeeId !== scope.employeeId) {
      throw new ForbiddenException('Access denied');
    }

    return this.requestSerializer.serialize(request as Parameters<typeof this.requestSerializer.serialize>[0]);
  }

  async cancelOwn(id: string, employeeId: string): Promise<RequestResource> {
    const updated = await this.approvalService.employeeCancel(id, employeeId);
    const full = await this.prisma.request.findUniqueOrThrow({
      where: { id: updated.id },
      include: REQUEST_INCLUDE,
    });
    return this.requestSerializer.serialize(full as Parameters<typeof this.requestSerializer.serialize>[0]);
  }

  async adminCancel(id: string, adminId: string, notes?: string): Promise<RequestResource> {
    const updated = await this.approvalService.adminCancel(id, adminId, notes);
    const full = await this.prisma.request.findUniqueOrThrow({
      where: { id: updated.id },
      include: REQUEST_INCLUDE,
    });
    return this.requestSerializer.serialize(full as Parameters<typeof this.requestSerializer.serialize>[0]);
  }

  async getBalanceForCurrentYear(
    employeeId: string,
    year?: number,
  ): Promise<BalanceResource[]> {
    const targetYear = year ?? new Date().getFullYear();
    const vacationTypes = await this.prisma.vacationType.findMany({
      where: { isActive: true },
    });

    const balances = await Promise.all(
      vacationTypes.map(async (vt) => {
        const balance = await this.balanceService.calculateForYear(
          employeeId,
          vt.id,
          targetYear,
        );
        return this.balanceSerializer.serialize({
          vacationTypeId: vt.id,
          vacationTypeName: vt.name,
          year: targetYear,
          ...balance,
        });
      }),
    );

    return balances;
  }

  async listToReview(
    managerEmployeeId: string,
    query: ManagerToReviewQueryDto,
  ): Promise<LeavePageResult<RequestListItem>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.RequestWhereInput = {
      employee: { reportingTo: managerEmployeeId },
      status: 'pending',
      currentStage: 'manager_review',
    };
    if (query.type) where.type = query.type as Prisma.RequestWhereInput['type'];
    if (query.employee_id) where.employeeId = query.employee_id;

    const sortBy = query.sort_by === 'start_date' ? 'startDate' : 'createdAt';

    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { [sortBy]: query.sort_order ?? 'desc' },
      }),
      this.prisma.request.count({ where }),
    ]);

    return {
      data: this.listSerializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async listTeamRequests(
    managerEmployeeId: string,
    query: TeamRequestQueryDto,
  ): Promise<LeavePageResult<RequestListItem>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.RequestWhereInput = {
      employee: { reportingTo: managerEmployeeId },
    };
    if (query.status) where.status = query.status as Prisma.RequestWhereInput['status'];
    if (query.stage) where.currentStage = query.stage as Prisma.RequestWhereInput['currentStage'];
    if (query.type) where.type = query.type as Prisma.RequestWhereInput['type'];
    if (query.employee_id) where.employeeId = query.employee_id;

    const sortBy = query.sort_by === 'start_date' ? 'startDate' : query.sort_by === 'status' ? 'status' : 'createdAt';

    const [items, total] = await Promise.all([
      this.prisma.request.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { [sortBy]: query.sort_order ?? 'desc' },
      }),
      this.prisma.request.count({ where }),
    ]);

    return {
      data: this.listSerializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async getByIdAsManager(
    id: string,
    managerEmployeeId: string,
  ): Promise<RequestResource> {
    const request = await this.prisma.request.findUnique({
      where: { id },
      include: { ...REQUEST_INCLUDE, employee: true },
    });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });
    if (request.employee.reportingTo !== managerEmployeeId) {
      throw new ForbiddenException('Access denied — not the direct manager');
    }
    return this.requestSerializer.serialize(request as Parameters<typeof this.requestSerializer.serialize>[0]);
  }

  private validateAttachments(files?: Express.Multer.File[]): void {
    if (!files || files.length === 0) return;
    const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
    const MAX_SIZE = 5 * 1024 * 1024;
    const MAX_COUNT = 5;

    if (files.length > MAX_COUNT) {
      throw new UnprocessableEntityException(`Maximum ${MAX_COUNT} attachments allowed`);
    }
    for (const file of files) {
      if (file.size > MAX_SIZE) {
        throw new UnprocessableEntityException(
          `File "${file.originalname}" exceeds 5MB limit`,
        );
      }
      if (!ALLOWED_MIMES.has(file.mimetype)) {
        throw new UnprocessableEntityException(
          `File "${file.originalname}" has unsupported MIME type. Allowed: JPEG, PNG, PDF`,
        );
      }
    }
  }
}
