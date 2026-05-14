import { Prisma } from '@prisma/client';

type ApplicationList = Prisma.JobApplicationGetPayload<{
  include: { jobOpening: true; stage: true };
}>;

export function serializeApplicationList(app: ApplicationList) {
  return {
    id: app.id,
    job: { id: app.jobOpening.id, title: app.jobOpening.title },
    stage: { id: app.stage.id, name: app.stage.name, color: app.stage.color },
    first_name: app.firstName,
    last_name: app.lastName,
    applicant_email: app.applicantEmail,
    years_of_experience: app.yearsOfExperience,
    rating: app.rating,
    status: app.status === 'new_status' ? 'new' : app.status,
    applied_at: app.appliedAt,
    created_at: app.createdAt,
  };
}
