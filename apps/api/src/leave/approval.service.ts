import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import type { Prisma, Request as PrismaRequest } from '@prisma/client';

interface InitialStageResult {
  status: string;
  currentStage: string | null;
}

@Injectable()
export class ApprovalService {
  private readonly logger = new Logger(ApprovalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  initialStageForSubmission(
    workflowRequiresManagerApproval: boolean,
    workflowRequiresHrApproval: boolean,
    reportingTo: string | null,
  ): InitialStageResult {
    if (!workflowRequiresManagerApproval && !workflowRequiresHrApproval) {
      return { status: 'approved', currentStage: null };
    }
    if (workflowRequiresManagerApproval && reportingTo) {
      return { status: 'pending', currentStage: 'manager_review' };
    }
    if (workflowRequiresHrApproval) {
      return { status: 'pending', currentStage: 'hr_review' };
    }
    return { status: 'approved', currentStage: null };
  }

  async hrApprove(
    requestId: string,
    actingAdminId: string,
    notes?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (request.status === 'escalated') {
      if (request.escalatedTo !== actingAdminId) {
        throw new ForbiddenException('Only the escalated-to admin can approve this request');
      }
    } else if (!(request.status === 'pending' && request.currentStage === 'hr_review')) {
      throw new UnprocessableEntityException(
        'Request must be pending at hr_review stage to approve',
      );
    }

    const now = new Date();
    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: 'hr',
        action: 'approved',
        reviewerType: 'admin',
        reviewerId: actingAdminId,
        notes: notes ?? null,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: {
        status: 'approved',
        currentStage: null,
        escalatedTo: null,
        reviewerType: 'admin',
        reviewedBy: actingAdminId,
        reviewedAt: now,
      },
    });

    this.logger.log(
      `request_id=${requestId} from_state=${request.status}/${request.currentStage} to_state=approved/null actor_type=admin actor_id=${actingAdminId}`,
    );

    return updated;
  }

  async hrReject(
    requestId: string,
    actingAdminId: string,
    rejectionReason: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (request.status === 'escalated') {
      if (request.escalatedTo !== actingAdminId) {
        throw new ForbiddenException('Only the escalated-to admin can reject this request');
      }
    } else if (!(request.status === 'pending' && request.currentStage === 'hr_review')) {
      throw new UnprocessableEntityException(
        'Request must be pending at hr_review stage to reject',
      );
    }

    if (!rejectionReason?.trim()) {
      throw new UnprocessableEntityException({ messageKey: 'leave.rejection_reason_required' });
    }

    const now = new Date();
    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: 'hr',
        action: 'rejected',
        reviewerType: 'admin',
        reviewerId: actingAdminId,
        rejectionReason,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: {
        status: 'rejected',
        currentStage: null,
        escalatedTo: null,
        rejectionReason,
        reviewerType: 'admin',
        reviewedBy: actingAdminId,
        reviewedAt: now,
      },
    });

    this.logger.log(
      `request_id=${requestId} from_state=${request.status}/${request.currentStage} to_state=rejected/null actor_type=admin actor_id=${actingAdminId}`,
    );

    return updated;
  }

  async employeeCancel(
    requestId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (request.employeeId !== employeeId) {
      throw new ForbiddenException({ messageKey: 'leave.not_owner' });
    }

    if (!['pending', 'escalated'].includes(request.status)) {
      throw new UnprocessableEntityException(
        'Only pending or escalated requests can be cancelled by the employee',
      );
    }

    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: request.currentStage === 'manager_review' ? 'manager' : 'hr',
        action: 'cancelled',
        reviewerType: 'employee',
        reviewerId: employeeId,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: { status: 'cancelled', currentStage: null },
    });

    this.logger.log(
      `request_id=${requestId} from_state=${request.status}/${request.currentStage} to_state=cancelled/null actor_type=employee actor_id=${employeeId}`,
    );

    return updated;
  }

  async adminCancel(
    requestId: string,
    actingAdminId: string,
    notes?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (!['pending', 'escalated', 'approved'].includes(request.status)) {
      throw new UnprocessableEntityException(
        'Only pending, escalated, or approved requests can be cancelled by admin',
      );
    }

    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: request.currentStage === 'manager_review' ? 'manager' : 'hr',
        action: 'cancelled',
        reviewerType: 'admin',
        reviewerId: actingAdminId,
        notes: notes ?? null,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: {
        status: 'cancelled',
        currentStage: null,
        reviewerType: 'admin',
        reviewedBy: actingAdminId,
        reviewedAt: new Date(),
        ...(notes ? { adminNotes: notes } : {}),
      },
    });

    this.logger.log(
      `request_id=${requestId} from_state=${request.status}/${request.currentStage} to_state=cancelled/null actor_type=admin actor_id=${actingAdminId}`,
    );

    return updated;
  }

  async managerApprove(
    requestId: string,
    actingEmployeeId: string,
    notes?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({
      where: { id: requestId },
      include: { employee: true },
    });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (request.employee.reportingTo !== actingEmployeeId) {
      throw new ForbiddenException('You are not the direct manager of this employee');
    }

    const actingEmployee = await db.employee.findUnique({
      where: { id: actingEmployeeId },
    });
    if (!actingEmployee || actingEmployee.status !== 'active') {
      throw new ForbiddenException('Only active employees can approve requests');
    }

    if (!(request.status === 'pending' && request.currentStage === 'manager_review')) {
      throw new UnprocessableEntityException(
        'Request must be pending at manager_review stage',
      );
    }

    const now = new Date();
    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: 'manager',
        action: 'approved',
        reviewerType: 'employee',
        reviewerId: actingEmployeeId,
        notes: notes ?? null,
      },
    });

    let updated: PrismaRequest;
    if (request.workflowRequiresHrApproval) {
      updated = await db.request.update({
        where: { id: requestId },
        data: { currentStage: 'hr_review' },
      });
    } else {
      updated = await db.request.update({
        where: { id: requestId },
        data: {
          status: 'approved',
          currentStage: null,
          reviewerType: 'employee',
          reviewedBy: actingEmployeeId,
          reviewedAt: now,
        },
      });
    }

    this.logger.log(
      `request_id=${requestId} from_state=pending/manager_review to_state=${updated.status}/${updated.currentStage} actor_type=employee actor_id=${actingEmployeeId}`,
    );

    return updated;
  }

  async managerReject(
    requestId: string,
    actingEmployeeId: string,
    rejectionReason: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({
      where: { id: requestId },
      include: { employee: true },
    });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (request.employee.reportingTo !== actingEmployeeId) {
      throw new ForbiddenException('You are not the direct manager of this employee');
    }

    const actingEmployee = await db.employee.findUnique({
      where: { id: actingEmployeeId },
    });
    if (!actingEmployee || actingEmployee.status !== 'active') {
      throw new ForbiddenException('Only active employees can reject requests');
    }

    if (!(request.status === 'pending' && request.currentStage === 'manager_review')) {
      throw new UnprocessableEntityException(
        'Request must be pending at manager_review stage',
      );
    }

    if (!rejectionReason?.trim()) {
      throw new UnprocessableEntityException({ messageKey: 'leave.rejection_reason_required' });
    }

    const now = new Date();
    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: 'manager',
        action: 'rejected',
        reviewerType: 'employee',
        reviewerId: actingEmployeeId,
        rejectionReason,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: {
        status: 'rejected',
        currentStage: null,
        rejectionReason,
        reviewerType: 'employee',
        reviewedBy: actingEmployeeId,
        reviewedAt: now,
      },
    });

    this.logger.log(
      `request_id=${requestId} from_state=pending/manager_review to_state=rejected/null actor_type=employee actor_id=${actingEmployeeId}`,
    );

    return updated;
  }

  async hrEscalate(
    requestId: string,
    actingAdminId: string,
    escalatedToAdminId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PrismaRequest> {
    const db = tx ?? this.prisma;

    const request = await db.request.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException({ messageKey: 'leave.request_not_found' });

    if (!(request.status === 'pending' && request.currentStage === 'hr_review')) {
      throw new UnprocessableEntityException(
        'Request must be pending at hr_review stage to escalate',
      );
    }

    if (escalatedToAdminId === actingAdminId) {
      throw new UnprocessableEntityException('Cannot escalate to yourself');
    }

    const targetAdmin = await db.admin.findUnique({ where: { id: escalatedToAdminId } });
    if (!targetAdmin) {
      throw new UnprocessableEntityException('Target admin not found');
    }

    await db.requestApproval.create({
      data: {
      id: this.idGen.generate(),
        requestId,
        stage: 'hr',
        action: 'escalated',
        reviewerType: 'admin',
        reviewerId: actingAdminId,
        escalatedTo: escalatedToAdminId,
      },
    });

    const updated = await db.request.update({
      where: { id: requestId },
      data: { status: 'escalated', escalatedTo: escalatedToAdminId },
    });

    this.logger.log(
      `request_id=${requestId} from_state=pending/hr_review to_state=escalated/hr_review actor_type=admin actor_id=${actingAdminId} escalated_to=${escalatedToAdminId}`,
    );

    return updated;
  }
}
