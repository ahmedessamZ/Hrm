export type RequestType = 'vacation' | 'attendance';

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'escalated';

export type RequestStage = 'manager_review' | 'hr_review';

export type ApprovalStage = 'manager' | 'hr';

export type ApprovalAction = 'approved' | 'rejected' | 'escalated';

export type ReviewerType = 'admin' | 'employee';

export interface ApprovalRow {
  id: string;
  stage: ApprovalStage;
  action: ApprovalAction;
  reviewer_type: ReviewerType;
  reviewer_id: string;
  notes: string | null;
  rejection_reason: string | null;
  escalated_to: string | null;
  created_at: string;
}

export interface RequestAttachmentItem {
  id: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
}

export interface RequestResource {
  id: string;
  employee_id: string;
  type: RequestType;
  vacation_type_id: string | null;
  attendance_type_id: string | null;
  status: RequestStatus;
  current_stage: RequestStage | null;
  workflow_requires_manager_approval: boolean;
  workflow_requires_hr_approval: boolean;
  reason: string;
  rejection_reason: string | null;
  start_date: string | null;
  end_date: string | null;
  request_date: string | null;
  start_time: string | null;
  end_time: string | null;
  total_days: number | null;
  hours: number | null;
  admin_notes: string | null;
  reviewer_type: ReviewerType | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  escalated_to: string | null;
  approvals: ApprovalRow[];
  attachments: RequestAttachmentItem[];
  created_at: string;
  updated_at: string;
}

export interface RequestListEmployee {
  id: string;
  name: string;
  avatar_url: string | null;
}

export interface RequestListItem {
  id: string;
  employee_id: string;
  employee: RequestListEmployee | null;
  type: RequestType;
  vacation_type_id: string | null;
  attendance_type_id: string | null;
  status: RequestStatus;
  current_stage: RequestStage | null;
  reason: string;
  start_date: string | null;
  end_date: string | null;
  request_date: string | null;
  total_days: number | null;
  hours: number | null;
  reviewed_by: string | null;
  escalated_to: string | null;
  created_at: string;
}
