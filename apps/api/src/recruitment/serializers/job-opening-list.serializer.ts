import { Prisma } from '@prisma/client';

type JobOpeningList = Prisma.JobOpeningGetPayload<{
  include: {
    department: true;
    category: true;
    _count: { select: { applications: true } };
  };
}>;

export function serializeJobOpeningList(opening: JobOpeningList) {
  return {
    id: opening.id,
    title: opening.title,
    slug: opening.slug,
    department: { id: opening.department.id, name: opening.department.name },
    category: opening.category
      ? { id: opening.category.id, name: opening.category.name }
      : null,
    work_type: opening.workType,
    work_mode: opening.workMode,
    experience_level: opening.experienceLevel,
    short_description: opening.shortDescription,
    start_date: opening.startDate,
    end_date: opening.endDate,
    status: opening.status,
    applications_count: opening._count?.applications ?? 0,
    created_at: opening.createdAt,
    updated_at: opening.updatedAt,
  };
}
