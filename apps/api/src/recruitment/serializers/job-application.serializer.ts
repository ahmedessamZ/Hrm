import { Prisma } from '@prisma/client';

type ApplicationFull = Prisma.JobApplicationGetPayload<{
  include: {
    jobOpening: true;
    stage: true;
    cvFile: true;
    answers: { include: { customQuestion: true } };
    notes: { include: { admin: true } };
  };
}>;

export function serializeApplication(app: ApplicationFull) {
  return {
    id: app.id,
    job: { id: app.jobOpening.id, title: app.jobOpening.title, slug: app.jobOpening.slug },
    stage: {
      id: app.stage.id,
      name: app.stage.name,
      color: app.stage.color,
    },
    first_name: app.firstName,
    last_name: app.lastName,
    applicant_email: app.applicantEmail,
    applicant_phone: app.applicantPhone,
    linkedin_url: app.linkedinUrl,
    cover_letter: app.coverLetter,
    years_of_experience: app.yearsOfExperience,
    rating: app.rating,
    status: app.status === 'new_status' ? 'new' : app.status,
    cv: app.cvFile
      ? {
          id: app.cvFile.id,
          original_name: app.cvFile.originalName,
          size: app.cvFile.size,
          mime_type: app.cvFile.mimeType,
        }
      : null,
    answers: app.answers.map((a) => ({
      question_id: a.customQuestionId,
      question_text: a.customQuestion.questionText,
      answer: a.answerText,
    })),
    notes: app.notes.map((n) => ({
      id: n.id,
      note: n.note,
      is_internal: n.isInternal,
      admin: { id: n.admin.id, name: n.admin.name },
      created_at: n.createdAt,
    })),
    applied_at: app.appliedAt,
    created_at: app.createdAt,
    updated_at: app.updatedAt,
  };
}
