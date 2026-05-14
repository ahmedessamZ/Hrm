import { CustomQuestion } from '@prisma/client';

export function serializeCustomQuestion(q: CustomQuestion) {
  return {
    id: q.id,
    question_text: q.questionText,
    question_type: q.questionType,
    options: q.options,
    is_required: q.isRequired,
    is_active: q.isActive,
    created_at: q.createdAt,
    updated_at: q.updatedAt,
  };
}
