import { JobCategory } from '@prisma/client';

type JobCategoryWithCount = JobCategory & { _count?: { jobOpenings: number } };

export function serializeJobCategory(category: JobCategoryWithCount, jobsCount?: number) {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    is_active: category.isActive,
    jobs_count: jobsCount ?? category._count?.jobOpenings ?? 0,
    created_at: category.createdAt,
    updated_at: category.updatedAt,
  };
}
