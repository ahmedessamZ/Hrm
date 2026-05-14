import { Injectable } from '@nestjs/common';
import type { Request, RequestApproval, RequestAttachment, File } from '@prisma/client';
import type { RequestResource, RequestAttachmentItem } from '@hrm/types';
import { RequestApprovalSerializer } from './request-approval.serializer';
import { StorageService } from '../../storage/storage.service';

type RequestWithRelations = Request & {
  approvals: RequestApproval[];
  attachments: (RequestAttachment & { file: File })[];
};

@Injectable()
export class RequestSerializer {
  constructor(
    private readonly approvalSerializer: RequestApprovalSerializer,
    private readonly storageService: StorageService,
  ) {}

  serialize(request: RequestWithRelations): RequestResource {
    const attachments: RequestAttachmentItem[] = request.attachments.map((ra) => ({
      id: ra.id,
      original_name: ra.file.originalName,
      mime_type: ra.file.mimeType,
      size: ra.file.size,
      url: this.storageService.getUrl(ra.file),
    }));

    const sortedApprovals = [...request.approvals].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );

    return {
      id: request.id,
      employee_id: request.employeeId,
      type: request.type as RequestResource['type'],
      vacation_type_id: request.vacationTypeId,
      attendance_type_id: request.attendanceTypeId,
      status: request.status as RequestResource['status'],
      current_stage: request.currentStage as RequestResource['current_stage'],
      workflow_requires_manager_approval: request.workflowRequiresManagerApproval,
      workflow_requires_hr_approval: request.workflowRequiresHrApproval,
      reason: request.reason,
      rejection_reason: request.rejectionReason,
      start_date: request.startDate ? request.startDate.toISOString().split('T')[0] : null,
      end_date: request.endDate ? request.endDate.toISOString().split('T')[0] : null,
      request_date: request.requestDate
        ? request.requestDate.toISOString().split('T')[0]
        : null,
      start_time: request.startTime ? request.startTime.toISOString().split('T')[1]?.slice(0, 5) : null,
      end_time: request.endTime ? request.endTime.toISOString().split('T')[1]?.slice(0, 5) : null,
      total_days: request.totalDays ? Number(request.totalDays) : null,
      hours: request.hours ? Number(request.hours) : null,
      admin_notes: request.adminNotes,
      reviewer_type: request.reviewerType as RequestResource['reviewer_type'],
      reviewed_by: request.reviewedBy,
      reviewed_at: request.reviewedAt ? request.reviewedAt.toISOString() : null,
      escalated_to: request.escalatedTo,
      approvals: this.approvalSerializer.serializeMany(sortedApprovals),
      attachments,
      created_at: request.createdAt.toISOString(),
      updated_at: request.updatedAt.toISOString(),
    };
  }
}
