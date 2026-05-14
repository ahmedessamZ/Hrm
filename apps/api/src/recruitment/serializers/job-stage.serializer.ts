import { JobStage } from '@prisma/client';

type JobStageWithCount = JobStage & { _count?: { applications: number } };

export function serializeJobStage(stage: JobStageWithCount, applicationsCount?: number) {
  return {
    id: stage.id,
    name: stage.name,
    order: stage.order,
    color: stage.color,
    email_subject: stage.emailSubject,
    email_body: stage.emailBody,
    send_email: stage.sendEmail,
    is_default: stage.isDefault,
    is_active: stage.isActive,
    applications_count: applicationsCount ?? stage._count?.applications ?? 0,
    created_at: stage.createdAt,
    updated_at: stage.updatedAt,
  };
}
