import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Attendance } from '@prisma/client';
import dayjs from 'dayjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { TimeService } from '../common/time/time.service';
import { StorageService } from '../storage/storage.service';
import { WorkPlanResolverService } from './services/work-plan-resolver.service';
import { LateCalculatorService } from './services/late-calculator.service';
import { WorkingHoursCalculatorService } from './services/working-hours-calculator.service';
import { MonthlyStatsService } from './services/monthly-stats.service';
import type {
  CheckInResponse,
  CheckOutResponse,
  AttendanceResource,
  AdminAttendanceStatsResponse,
  EmployeeMonthlyStatsResponse,
  PaginationMeta,
} from '@hrm/types';
import type { AttendanceSnapshot } from './interfaces/audit-payload.interface';
import {
  toAttendanceResource,
  type AttendanceWithRefs,
} from './serializers/attendance.serializer';

export interface AttendanceAdminQuery {
  employee_id?: string;
  department_id?: string;
  date_from?: string;
  date_to?: string;
  is_late?: boolean;
  sort_by?: 'date' | 'created_at';
  sort_order?: 'asc' | 'desc';
  page: number;
  per_page: number;
}

export interface EmployeeAttendanceQuery {
  month?: string;
  page: number;
  per_page: number;
}

export interface CreateAttendanceInput {
  employee_id: string;
  date: string; // YYYY-MM-DD
  check_in_time: string; // HH:mm
  check_out_time?: string | null; // HH:mm
  late_minutes?: number;
  notes?: string | null;
}

export interface UpdateAttendanceInput {
  check_in_time?: string;
  check_out_time?: string | null;
  late_minutes?: number;
  notes?: string | null;
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: TimeService,
    private readonly storage: StorageService,
    private readonly workPlanResolver: WorkPlanResolverService,
    private readonly lateCalc: LateCalculatorService,
    private readonly hoursCalc: WorkingHoursCalculatorService,
    private readonly monthlyStats: MonthlyStatsService,
    private readonly idGen: IdGeneratorService,
  ) {}

  // ─── Employee: check-in ─────────────────────────────────────────────────
  async checkIn(employeeId: string): Promise<CheckInResponse> {
    return this.prisma.$transaction(async (tx) => {
      const now = this.time.now();
      const today = now.startOf('day');

      const plan = await this.workPlanResolver.resolveForEmployee(employeeId, today, tx);
      const lateMinutes = this.lateCalc.calculate(now, plan);

      try {
        const row = await tx.attendance.create({
          data: {
            id: this.idGen.generate(),
            employeeId,
            workPlanId: plan.id,
            date: today.toDate(),
            checkInTime: now.toDate(),
            lateMinutes,
            isManual: false,
          },
        });

        return {
          attendance_id: row.id,
          check_in_time: this.time.formatHms(dayjs(row.checkInTime!)),
          late_minutes: row.lateMinutes,
          is_late: row.lateMinutes > 0,
        };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw new BadRequestException({ messageKey: 'attendance.already_checked_in' });
        }
        throw e;
      }
    });
  }

  // ─── Employee: check-out ────────────────────────────────────────────────
  async checkOut(employeeId: string): Promise<CheckOutResponse> {
    return this.prisma.$transaction(async (tx) => {
      const now = this.time.now();
      const today = now.startOf('day');

      // Read-only: fetch the open row to compute working/missing hours.
      // The actual close is done atomically via updateMany + checkOutTime: null predicate
      // so two concurrent check-outs cannot both succeed (TOCTOU-safe).
      const open = await tx.attendance.findFirst({
        where: {
          employeeId,
          date: today.toDate(),
          checkOutTime: null,
        },
      });

      if (!open) {
        throw new BadRequestException('Not checked in today');
      }

      const plan = open.workPlanId
        ? await tx.workPlan.findUnique({ where: { id: open.workPlanId } })
        : await this.workPlanResolver.resolveForEmployee(employeeId, today, tx);

      const workingHours = this.hoursCalc.workingHours(dayjs(open.checkInTime!), now);
      const expected = plan ? this.hoursCalc.expectedHours(plan) : 0;
      const missingHours = this.hoursCalc.missingHours(expected, workingHours);

      // Atomic close: matches only the still-open row. Under concurrent check-out
      // attempts, exactly one request gets count === 1; others see count === 0
      // and are told they're not checked in.
      const result = await tx.attendance.updateMany({
        where: {
          employeeId,
          date: today.toDate(),
          checkOutTime: null,
        },
        data: {
          checkOutTime: now.toDate(),
          workingHours,
          missingHours,
        },
      });

      if (result.count === 0) {
        throw new BadRequestException('Not checked in today');
      }

      const updated = await tx.attendance.findUniqueOrThrow({ where: { id: open.id } });

      return {
        attendance_id: updated.id,
        check_in_time: this.time.formatHms(dayjs(updated.checkInTime!)),
        check_out_time: this.time.formatHms(dayjs(updated.checkOutTime!)),
        working_hours: Number(updated.workingHours ?? 0),
        missing_hours: Number(updated.missingHours ?? 0),
        late_minutes: updated.lateMinutes,
      };
    });
  }

  // ─── Employee: today ────────────────────────────────────────────────────
  async getTodayRow(employeeId: string): Promise<Attendance | null> {
    return this.prisma.attendance.findFirst({
      where: { employeeId, date: this.time.today().toDate() },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Employee: duration (live polling) ──────────────────────────────────
  async getOpenTodayRow(employeeId: string): Promise<Attendance | null> {
    return this.prisma.attendance.findFirst({
      where: {
        employeeId,
        date: this.time.today().toDate(),
        checkOutTime: null,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Employee: list own attendance (by month) ───────────────────────────
  async listForEmployee(
    employeeId: string,
    query: EmployeeAttendanceQuery,
  ): Promise<{ data: AttendanceResource[]; meta: PaginationMeta }> {
    const yyyymm = query.month ?? this.time.now().format('YYYY-MM');
    const { start, end } = this.time.monthRange(yyyymm);

    const where: Prisma.AttendanceWhereInput = {
      employeeId,
      date: { gte: start.toDate(), lte: end.toDate() },
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.attendance.count({ where }),
      this.prisma.attendance.findMany({
        where,
        orderBy: { date: 'desc' },
        skip: (query.page - 1) * query.per_page,
        take: query.per_page,
        include: this.listIncludes(),
      }),
    ]);

    return {
      data: rows.map((r) => toAttendanceResource(r as AttendanceWithRefs, this.time, this.storage)),
      meta: this.buildMeta(query.page, query.per_page, total),
    };
  }

  async monthlyStatsForEmployee(
    employeeId: string,
    month?: string,
  ): Promise<EmployeeMonthlyStatsResponse> {
    const yyyymm = month ?? this.time.now().format('YYYY-MM');
    return this.monthlyStats.compute(employeeId, yyyymm);
  }

  // ─── Admin: list ────────────────────────────────────────────────────────
  async listForAdmin(
    query: AttendanceAdminQuery,
  ): Promise<{ data: AttendanceResource[]; meta: PaginationMeta }> {
    const where: Prisma.AttendanceWhereInput = {};
    if (query.employee_id) where.employeeId = query.employee_id;
    if (query.department_id) {
      where.employee = { departmentId: query.department_id };
    }
    if (query.date_from || query.date_to) {
      where.date = {};
      if (query.date_from) where.date.gte = new Date(query.date_from);
      if (query.date_to) where.date.lte = new Date(query.date_to);
    }
    if (query.is_late === true) where.lateMinutes = { gt: 0 };

    const sortField = query.sort_by ?? 'date';
    const sortOrder = query.sort_order ?? 'desc';

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.attendance.count({ where }),
      this.prisma.attendance.findMany({
        where,
        orderBy: { [sortField === 'created_at' ? 'createdAt' : 'date']: sortOrder },
        skip: (query.page - 1) * query.per_page,
        take: query.per_page,
        include: this.listIncludes(),
      }),
    ]);

    return {
      data: rows.map((r) => toAttendanceResource(r as AttendanceWithRefs, this.time, this.storage)),
      meta: this.buildMeta(query.page, query.per_page, total),
    };
  }

  // ─── Admin: today dashboard stats ───────────────────────────────────────
  async todayStats(): Promise<AdminAttendanceStatsResponse> {
    const today = this.time.today().toDate();

    const [checkedIn, totalActive, closed] = await this.prisma.$transaction([
      this.prisma.attendance.count({ where: { date: today } }),
      this.prisma.employee.count({ where: { status: 'active', deletedAt: null } }),
      this.prisma.attendance.findMany({
        where: { date: today, checkOutTime: { not: null }, workingHours: { not: null } },
        select: { workingHours: true, lateMinutes: true },
      }),
    ]);

    const lateToday = closed.filter((r) => r.lateMinutes > 0).length;
    const avgHours =
      closed.length > 0
        ? closed.reduce((sum, r) => sum + Number(r.workingHours ?? 0), 0) / closed.length
        : 0;

    return {
      checked_in_today: checkedIn,
      total_active_employees: totalActive,
      absent_today: Math.max(0, totalActive - checkedIn),
      average_hours_today: Math.round(avgHours * 100) / 100,
      late_today: lateToday,
    };
  }

  // ─── Admin: create manual attendance (with audit) ───────────────────────
  async createManual(
    actorAdminId: string,
    dto: CreateAttendanceInput,
  ): Promise<AttendanceResource> {
    return this.prisma.$transaction(async (tx) => {
      const date = dayjs.tz(dto.date, this.time.zone).startOf('day');
      const checkIn = this.time.parseHmOn(dto.check_in_time, date);

      let checkOut: dayjs.Dayjs | null = null;
      let workingHours: number | null = null;
      let missingHours: number | null = null;

      const plan = await this.workPlanResolver
        .resolveForEmployee(dto.employee_id, date, tx)
        .catch(() => null);

      if (dto.check_out_time) {
        let co = this.time.parseHmOn(dto.check_out_time, date);
        if (co.isBefore(checkIn) || co.isSame(checkIn)) {
          co = co.add(1, 'day'); // overnight
        }
        checkOut = co;
        workingHours = this.hoursCalc.workingHours(checkIn, co);
        const expected = plan ? this.hoursCalc.expectedHours(plan) : 0;
        missingHours = this.hoursCalc.missingHours(expected, workingHours);
      }

      try {
        const created = await tx.attendance.create({
          data: {
            id: this.idGen.generate(),
            employeeId: dto.employee_id,
            workPlanId: plan?.id ?? null,
            date: date.toDate(),
            checkInTime: checkIn.toDate(),
            checkOutTime: checkOut?.toDate() ?? null,
            workingHours,
            missingHours,
            lateMinutes: dto.late_minutes ?? 0,
            isManual: true,
            notes: dto.notes ?? null,
          },
        });

        await tx.attendanceAudit.create({
          data: {
            id: this.idGen.generate(),
            attendanceId: created.id,
            actorAdminId,
            action: 'create',
            beforeJson: Prisma.DbNull,
            afterJson: this.snapshot(created) as unknown as Prisma.InputJsonValue,
          },
        });

        const full = await tx.attendance.findUniqueOrThrow({
          where: { id: created.id },
          include: this.listIncludes(),
        });
        return toAttendanceResource(full as AttendanceWithRefs, this.time, this.storage);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw new ConflictException(
            'An attendance record already exists for that employee and date',
          );
        }
        throw e;
      }
    });
  }

  // ─── Admin: update (with audit) ─────────────────────────────────────────
  async updateRecord(
    actorAdminId: string,
    id: string,
    dto: UpdateAttendanceInput,
  ): Promise<AttendanceResource> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.attendance.findUnique({ where: { id } });
      if (!before) throw new NotFoundException({ messageKey: 'attendance.not_found' });

      const date = dayjs(before.date).tz(this.time.zone).startOf('day');
      let newCheckIn = before.checkInTime;
      let newCheckOut = before.checkOutTime;

      if (dto.check_in_time) {
        newCheckIn = this.time.parseHmOn(dto.check_in_time, date).toDate();
      }
      if (dto.check_out_time !== undefined) {
        if (dto.check_out_time === null) {
          newCheckOut = null;
        } else {
          let co = this.time.parseHmOn(dto.check_out_time, date);
          if (newCheckIn && co.isBefore(dayjs(newCheckIn))) {
            co = co.add(1, 'day');
          }
          newCheckOut = co.toDate();
        }
      }

      let workingHours = before.workingHours;
      let missingHours = before.missingHours;
      if (newCheckIn && newCheckOut) {
        const plan = before.workPlanId
          ? await tx.workPlan.findUnique({ where: { id: before.workPlanId } })
          : null;
        const wh = this.hoursCalc.workingHours(dayjs(newCheckIn), dayjs(newCheckOut));
        workingHours = new Prisma.Decimal(wh);
        const expected = plan ? this.hoursCalc.expectedHours(plan) : 0;
        missingHours = new Prisma.Decimal(this.hoursCalc.missingHours(expected, wh));
      } else if (newCheckOut === null) {
        workingHours = null;
        missingHours = null;
      }

      const updated = await tx.attendance.update({
        where: { id },
        data: {
          checkInTime: newCheckIn,
          checkOutTime: newCheckOut,
          workingHours,
          missingHours,
          lateMinutes: dto.late_minutes ?? before.lateMinutes,
          notes: dto.notes === undefined ? before.notes : dto.notes,
          isManual: true,
        },
      });

      await tx.attendanceAudit.create({
        data: {
          id: this.idGen.generate(),
          attendanceId: updated.id,
          actorAdminId,
          action: 'update',
          beforeJson: this.snapshot(before) as unknown as Prisma.InputJsonValue,
          afterJson: this.snapshot(updated) as unknown as Prisma.InputJsonValue,
        },
      });

      const full = await tx.attendance.findUniqueOrThrow({
        where: { id: updated.id },
        include: this.listIncludes(),
      });
      return toAttendanceResource(full as AttendanceWithRefs, this.time, this.storage);
    });
  }

  // ─── Admin: delete (with audit) ─────────────────────────────────────────
  async deleteRecord(actorAdminId: string, id: string): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.attendance.findUnique({ where: { id } });
      if (!before) throw new NotFoundException({ messageKey: 'attendance.not_found' });

      await tx.attendanceAudit.create({
        data: {
          id: this.idGen.generate(),
          attendanceId: before.id,
          actorAdminId,
          action: 'delete',
          beforeJson: this.snapshot(before) as unknown as Prisma.InputJsonValue,
          afterJson: Prisma.DbNull,
        },
      });

      await tx.attendance.delete({ where: { id } });
      return { id };
    });
  }

  // ─── Helpers ────────────────────────────────────────────────────────────

  private listIncludes() {
    return {
      employee: {
        select: {
          id: true,
          name: true,
          employeeId: true,
          avatar: true,
          department: { select: { id: true, name: true } },
        },
      },
    } satisfies Prisma.AttendanceInclude;
  }

  private snapshot(row: Attendance): AttendanceSnapshot {
    return {
      id: row.id,
      employee_id: row.employeeId,
      work_plan_id: row.workPlanId,
      date: dayjs(row.date).format('YYYY-MM-DD'),
      check_in_time: row.checkInTime ? row.checkInTime.toISOString() : null,
      check_out_time: row.checkOutTime ? row.checkOutTime.toISOString() : null,
      working_hours: row.workingHours ? Number(row.workingHours) : null,
      missing_hours: row.missingHours ? Number(row.missingHours) : null,
      late_minutes: row.lateMinutes,
      is_manual: row.isManual,
      notes: row.notes,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  }

  private buildMeta(page: number, perPage: number, total: number): PaginationMeta {
    return {
      page,
      limit: perPage,
      total,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
    };
  }
}
