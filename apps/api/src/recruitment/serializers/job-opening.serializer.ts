import { Prisma } from '@prisma/client';

type JobOpeningFull = Prisma.JobOpeningGetPayload<{
  include: {
    department: true;
    position: true;
    category: true;
    creator: true;
    customQuestions: { include: { customQuestion: true } };
    _count: { select: { applications: true } };
  };
}>;

export function serializeJobOpening(opening: JobOpeningFull) {
  return {
    id: opening.id,
    title: opening.title,
    slug: opening.slug,
    department: { id: opening.department.id, name: opening.department.name },
    position: { id: opening.position.id, name: opening.position.name },
    category: opening.category
      ? { id: opening.category.id, name: opening.category.name }
      : null,
    work_type: opening.workType,
    work_mode: opening.workMode,
    experience_level: opening.experienceLevel,
    short_description: opening.shortDescription,
    long_description: opening.longDescription,
    requirements: opening.requirements,
    benefits: opening.benefits,
    start_date: opening.startDate,
    end_date: opening.endDate,
    status: opening.status,
    created_by: { id: opening.creator.id, name: opening.creator.name },
    applications_count: opening._count?.applications ?? 0,
    custom_questions: opening.customQuestions
      .sort((a, b) => a.order - b.order)
      .map((jcq) => ({
        id: jcq.customQuestion.id,
        question_text: jcq.customQuestion.questionText,
        question_type: jcq.customQuestion.questionType,
        options: jcq.customQuestion.options,
        is_required: jcq.customQuestion.isRequired,
        order: jcq.order,
      })),
    created_at: opening.createdAt,
    updated_at: opening.updatedAt,
  };
}
