import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { EmployeeIdService } from './employee-id.service';
import { MailService } from '../mail/mail.service';
import { StorageService } from '../storage/storage.service';
import type { CreateEmployeeDto } from "@hrm/dto";
import type { UpdateEmployeeDto } from '@hrm/dto';
import { EmployeeQuery } from './interfaces/employee-query.interface';
import { serializeEmployee } from './serializers/employee.serializer';
import { serializeEmployeeList } from './serializers/employee-list.serializer';
import { Prisma } from '@prisma/client';

const EMPLOYEE_FULL_INCLUDE = {
  department: true,
  position: true,
  manager: true,
  avatar: true,
} as const;

const EMPLOYEE_LIST_INCLUDE = {
  department: true,
  position: true,
  avatar: true,
} as const;

@Injectable()
export class EmployeeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employeeIdService: EmployeeIdService,
    private readonly mailService: MailService,
    private readonly storageService: StorageService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll(query: EmployeeQuery) {
    const { search, department_id, position_id, status, level, contract_type, sort_by, sort_order, page, per_page } = query;

    const where: Prisma.EmployeeWhereInput = { deletedAt: null };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { employeeId: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (department_id) where.departmentId = department_id;
    if (position_id) where.positionId = position_id;
    if (status) where.status = status as Prisma.EnumEmployeeStatusFilter;
    if (level) where.level = level as Prisma.EnumEmployeeLevelFilter;
    if (contract_type) where.contractType = contract_type as Prisma.EnumContractTypeFilter;

    // Map sort_by to Prisma field names
    const sortFieldMap: Record<string, string> = {
      name: 'name',
      email: 'email',
      employee_id: 'employeeId',
      created_at: 'createdAt',
      company_date_of_joining: 'companyDateOfJoining',
    };
    const orderBy = { [sortFieldMap[sort_by] || 'createdAt']: sort_order };

    const [employees, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        include: EMPLOYEE_LIST_INCLUDE,
        orderBy,
        skip: (page - 1) * per_page,
        take: per_page,
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      messageKey: 'employee.list_retrieved',
      data: employees.map((e) => serializeEmployeeList(e, this.storageService)),
      meta: {
        page,
        limit: per_page,
        total,
        totalPages: Math.ceil(total / per_page),
      },
    };
  }

  async create(dto: CreateEmployeeDto) {
    // Check email uniqueness (including soft-deleted)
    const existing = await this.prisma.employee.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException({ messageKey: 'employee.email_exists' });
    }

    // Validate department exists, not soft-deleted, and active (M05)
    const dept = await this.prisma.department.findFirst({
      where: { id: dto.department_id, deletedAt: null, isActive: true },
    });
    if (!dept) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { department_id: ['Department not found or inactive'] },
      });
    }

    // Validate position exists, not soft-deleted, and active (M05)
    const pos = await this.prisma.position.findFirst({
      where: { id: dto.position_id, deletedAt: null, isActive: true },
    });
    if (!pos) {
      throw new UnprocessableEntityException({
        messageKey: 'validation.failed',
        errors: { position_id: ['Position not found or inactive'] },
      });
    }

    // Validate reporting_to if provided
    if (dto.reporting_to) {
      const manager = await this.prisma.employee.findFirst({
        where: { id: dto.reporting_to, deletedAt: null },
      });
      if (!manager) throw new BadRequestException({ messageKey: 'employee.manager_not_found' });
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const employeeId = await this.employeeIdService.generate();

    const employee = await this.prisma.employee.create({
      data: {
        id: this.idGen.generate(),
        employeeId,
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
        personalEmail: dto.personal_email ?? undefined,
        phone: dto.phone,
        businessPhone: dto.business_phone ?? undefined,
        dateOfBirth: dto.date_of_birth ? new Date(dto.date_of_birth) : undefined,
        gender: dto.gender,
        maritalStatus: dto.marital_status ?? undefined,
        nationalId: dto.national_id ?? undefined,
        address: dto.address ?? undefined,
        emergencyContactName: dto.emergency_contact_name ?? undefined,
        emergencyContactRelation: dto.emergency_contact_relation ?? undefined,
        emergencyContactPhone: dto.emergency_contact_phone ?? undefined,
        departmentId: dto.department_id,
        positionId: dto.position_id,
        reportingTo: dto.reporting_to ?? undefined,
        level: dto.level,
        contractType: dto.contract_type,
        companyDateOfJoining: new Date(dto.company_date_of_joining),
        socialInsuranceStatus: dto.social_insurance_status ?? undefined,
        socialInsuranceNumber: dto.social_insurance_number ?? undefined,
      },
      include: EMPLOYEE_FULL_INCLUDE,
    });

    // Log welcome email (stub)
    await this.mailService.sendWelcomeEmail(dto.email, dto.password);

    return {
      messageKey: 'employee.created',
      data: serializeEmployee(employee, this.storageService),
    };
  }

  async findById(id: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      include: EMPLOYEE_FULL_INCLUDE,
    });

    if (!employee) {
      throw new NotFoundException({ messageKey: 'employee.not_found' });
    }

    return {
      messageKey: 'employee.retrieved',
      data: serializeEmployee(employee, this.storageService),
    };
  }

  async update(id: string, dto: UpdateEmployeeDto) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    // Check email uniqueness if changed
    if (dto.email && dto.email !== employee.email) {
      const existing = await this.prisma.employee.findUnique({
        where: { email: dto.email },
      });
      if (existing) throw new ConflictException({ messageKey: 'employee.email_exists' });
    }

    // Validate department_id if changing (M05 — must exist, not soft-deleted, active)
    if (dto.department_id !== undefined && dto.department_id !== employee.departmentId) {
      const dept = await this.prisma.department.findFirst({
        where: { id: dto.department_id, deletedAt: null, isActive: true },
      });
      if (!dept) {
        throw new UnprocessableEntityException({
          messageKey: 'validation.failed',
          errors: { department_id: ['Department not found or inactive'] },
        });
      }
    }

    // Validate position_id if changing (M05 — must exist, not soft-deleted, active)
    if (dto.position_id !== undefined && dto.position_id !== employee.positionId) {
      const pos = await this.prisma.position.findFirst({
        where: { id: dto.position_id, deletedAt: null, isActive: true },
      });
      if (!pos) {
        throw new UnprocessableEntityException({
          messageKey: 'validation.failed',
          errors: { position_id: ['Position not found or inactive'] },
        });
      }
    }

    // Validate reporting_to cycle
    if (dto.reporting_to !== undefined) {
      if (dto.reporting_to === id) {
        throw new BadRequestException('Employee cannot report to themselves');
      }
      if (dto.reporting_to) {
        const hasCycle = await this.detectReportingCycle(id, dto.reporting_to);
        if (hasCycle) {
          throw new BadRequestException('Reporting chain cycle detected');
        }
      }
    }

    const data: Prisma.EmployeeUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.password !== undefined) data.password = await bcrypt.hash(dto.password, 12);
    if (dto.personal_email !== undefined) data.personalEmail = dto.personal_email;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.business_phone !== undefined) data.businessPhone = dto.business_phone;
    if (dto.date_of_birth !== undefined) data.dateOfBirth = dto.date_of_birth ? new Date(dto.date_of_birth) : null;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.marital_status !== undefined) data.maritalStatus = dto.marital_status;
    if (dto.national_id !== undefined) data.nationalId = dto.national_id;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.emergency_contact_name !== undefined) data.emergencyContactName = dto.emergency_contact_name;
    if (dto.emergency_contact_relation !== undefined) data.emergencyContactRelation = dto.emergency_contact_relation;
    if (dto.emergency_contact_phone !== undefined) data.emergencyContactPhone = dto.emergency_contact_phone;
    if (dto.department_id !== undefined) data.department = { connect: { id: dto.department_id } };
    if (dto.position_id !== undefined) data.position = { connect: { id: dto.position_id } };
    if (dto.reporting_to !== undefined) {
      data.manager = dto.reporting_to ? { connect: { id: dto.reporting_to } } : { disconnect: true };
    }
    if (dto.level !== undefined) data.level = dto.level;
    if (dto.contract_type !== undefined) data.contractType = dto.contract_type;
    if (dto.company_date_of_joining !== undefined) data.companyDateOfJoining = new Date(dto.company_date_of_joining);
    if (dto.social_insurance_status !== undefined) data.socialInsuranceStatus = dto.social_insurance_status;
    if (dto.social_insurance_number !== undefined) data.socialInsuranceNumber = dto.social_insurance_number;
    if (dto.status !== undefined) data.status = dto.status;

    const updated = await this.prisma.employee.update({
      where: { id },
      data,
      include: EMPLOYEE_FULL_INCLUDE,
    });

    return {
      messageKey: 'employee.updated',
      data: serializeEmployee(updated, this.storageService),
    };
  }

  async softDelete(id: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    await this.prisma.employee.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { messageKey: 'employee.deleted', data: null };
  }

  async listAttendance(employeeId: string, query: { page: number; per_page: number }) {
    await this.ensureEmployeeExists(employeeId);
    return {
      message: 'Attendance records retrieved',
      data: [],
      meta: { page: query.page, limit: query.per_page, total: 0, totalPages: 0 },
    };
  }

  async listRequests(employeeId: string, query: { page: number; per_page: number }) {
    await this.ensureEmployeeExists(employeeId);
    return {
      messageKey: 'leave.requests_retrieved',
      data: [],
      meta: { page: query.page, limit: query.per_page, total: 0, totalPages: 0 },
    };
  }

  private async ensureEmployeeExists(id: string): Promise<void> {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });
  }

  private async detectReportingCycle(
    employeeId: string,
    targetManagerId: string,
  ): Promise<boolean> {
    const result = await this.prisma.$queryRaw<{ found: number }[]>`
      WITH RECURSIVE ancestors AS (
        SELECT id, reporting_to, 1 AS depth
        FROM employees WHERE id = ${targetManagerId}::uuid
        UNION ALL
        SELECT e.id, e.reporting_to, a.depth + 1
        FROM employees e
        JOIN ancestors a ON e.id = a.reporting_to
        WHERE a.depth < 50
      )
      SELECT 1 AS found FROM ancestors WHERE id = ${employeeId}::uuid LIMIT 1
    `;
    return result.length > 0;
  }

  async listActive(): Promise<{ id: string; name: string; employee_id: string; avatar_url: string | null }[]> {
    const employees = await this.prisma.employee.findMany({
      where: { status: 'active', deletedAt: null },
      select: { id: true, name: true, employeeId: true, avatar: true },
      orderBy: { name: 'asc' },
    });
    return employees.map((e) => ({
      id: e.id,
      name: e.name,
      employee_id: e.employeeId,
      avatar_url: e.avatar ? this.storageService.getUrl(e.avatar) : null,
    }));
  }
}
