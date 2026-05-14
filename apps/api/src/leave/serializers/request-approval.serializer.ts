import { Injectable } from '@nestjs/common';
import type { RequestApproval } from '@prisma/client';
import type { ApprovalRow } from '@hrm/types';

@Injectable()
export class RequestApprovalSerializer {
  serialize(approval: RequestApproval): ApprovalRow {
    return {
      id: approval.id,
      stage: approval.stage as ApprovalRow['stage'],
      action: approval.action as ApprovalRow['action'],
      reviewer_type: approval.reviewerType as ApprovalRow['reviewer_type'],
      reviewer_id: approval.reviewerId,
      notes: approval.notes,
      rejection_reason: approval.rejectionReason,
      escalated_to: approval.escalatedTo,
      created_at: approval.createdAt.toISOString(),
    };
  }

  serializeMany(items: RequestApproval[]): ApprovalRow[] {
    return items.map((i) => this.serialize(i));
  }
}
