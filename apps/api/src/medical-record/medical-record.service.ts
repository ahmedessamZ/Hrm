import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { CreateMedicalRecordDto, UpdateMedicalRecordDto, QueryMedicalRecordDto } from '@hrm/dto';
import { Prisma } from '@prisma/client';

const EMPLOYEE_INCLUDE = { employee: true } as const;

@Injectable()
export class MedicalRecordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll(query: QueryMedicalRecordDto) {
    const { search, employee_id, insurance_status, insurance_relation, sort_by, sort_order, page, limit } = query;

    const where: Prisma.MedicalRecordWhereInput = {
      ...(employee_id && { employeeId: employee_id }),
      ...(insurance_status && { insuranceStatus: insurance_status }),
      ...(insurance_relation && { insuranceRelation: insurance_relation }),
      ...(search && {
        employee: {
          name: { contains: search, mode: Prisma.QueryMode.insensitive },
        },
      }),
    };

    const sortField: Record<string, Prisma.MedicalRecordOrderByWithRelationInput> = {
      created_at:      { createdAt: sort_order },
      annual_cost:     { annualCost: sort_order },
      monthly_cost:    { monthlyCost: sort_order },
      activation_date: { activationDate: sort_order },
    };

    const [data, total] = await Promise.all([
      this.prisma.medicalRecord.findMany({
        where,
        include: EMPLOYEE_INCLUDE,
        orderBy: sortField[sort_by],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.medicalRecord.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(id: string) {
    const record = await this.prisma.medicalRecord.findUnique({
      where: { id },
      include: EMPLOYEE_INCLUDE,
    });
    if (!record) throw new NotFoundException({ messageKey: 'medical_record.not_found' });
    return record;
  }

  async findByEmployee(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId, deletedAt: null },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    return this.prisma.medicalRecord.findMany({
      where: { employeeId },
      include: EMPLOYEE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: CreateMedicalRecordDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employee_id, deletedAt: null },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    return this.prisma.medicalRecord.create({
      data: {
        id:                this.idGen.generate(),
        employeeId:        dto.employee_id,
        insuranceStatus:   dto.insurance_status,
        insuranceRelation: dto.insurance_relation,
        insuranceNumber:   dto.insurance_number ?? null,
        annualCost:        dto.annual_cost,
        monthlyCost:       dto.monthly_cost,
        activationDate:    dto.activation_date ? new Date(dto.activation_date) : null,
        deactivationDate:  dto.deactivation_date ? new Date(dto.deactivation_date) : null,
        notes:             dto.notes ?? null,
      },
      include: EMPLOYEE_INCLUDE,
    });
  }

  async update(id: string, dto: UpdateMedicalRecordDto) {
    const existing = await this.prisma.medicalRecord.findUnique({
      where: { id },
      select: { activationDate: true, deactivationDate: true },
    });
    if (!existing) throw new NotFoundException({ messageKey: 'medical_record.not_found' });

    const resolvedActivation   = 'activation_date' in dto   ? dto.activation_date   : existing.activationDate?.toISOString().split('T')[0];
    const resolvedDeactivation = 'deactivation_date' in dto ? dto.deactivation_date : existing.deactivationDate?.toISOString().split('T')[0];

    if (resolvedActivation && resolvedDeactivation && resolvedDeactivation < resolvedActivation) {
      throw new BadRequestException('deactivation_date must be on or after activation_date');
    }

    return this.prisma.medicalRecord.update({
      where: { id },
      data: {
        ...(dto.insurance_status !== undefined   && { insuranceStatus: dto.insurance_status }),
        ...(dto.insurance_relation !== undefined && { insuranceRelation: dto.insurance_relation }),
        ...('insurance_number' in dto            && { insuranceNumber: dto.insurance_number ?? null }),
        ...(dto.annual_cost !== undefined        && { annualCost: dto.annual_cost }),
        ...(dto.monthly_cost !== undefined       && { monthlyCost: dto.monthly_cost }),
        ...('activation_date' in dto            && { activationDate: dto.activation_date ? new Date(dto.activation_date) : null }),
        ...('deactivation_date' in dto          && { deactivationDate: dto.deactivation_date ? new Date(dto.deactivation_date) : null }),
        ...('notes' in dto                      && { notes: dto.notes ?? null }),
      },
      include: EMPLOYEE_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findById(id);
    await this.prisma.medicalRecord.delete({ where: { id } });
  }
}
