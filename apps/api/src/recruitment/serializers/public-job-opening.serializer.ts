import { Prisma } from '@prisma/client';

type PublicJobOpening = Prisma.JobOpeningGetPayload<{
  include: {
    department: true;
    position: true;
    category: true;
    customQuestions: { include: { customQuestion: true } };
  };
}>;

export function serializePublicJobOpening(job: PublicJobOpening) {
  return {
    id: job.id,
    title: job.title,
    slug: job.slug,
    department: { id: job.department.id, name: job.department.name },
    position: { id: job.position.id, name: job.position.name },
    category: job.category ? { id: job.category.id, name: job.category.name } : null,
    work_type: job.workType,
    work_mode: job.workMode,
    experience_level: job.experienceLevel,
    short_description: job.shortDescription,
    long_description: job.longDescription,
    requirements: job.requirements,
    benefits: job.benefits,
    start_date: job.startDate,
    end_date: job.endDate,
    custom_questions: job.customQuestions
      .sort((a, b) => a.order - b.order)
      .map((jcq) => ({
        id: jcq.customQuestion.id,
        question_text: jcq.customQuestion.questionText,
        question_type: jcq.customQuestion.questionType,
        options: jcq.customQuestion.options,
        is_required: jcq.customQuestion.isRequired,
        order: jcq.order,
      })),
  };
}
