import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  PaginationMeta,
  JobOpeningListResource,
  JobOpeningResource,
  JobApplicationListResource,
  JobApplicationResource,
  ApplicationNoteResource,
  JobStageResource,
  JobCategoryResource,
  CustomQuestionResource,
  WorkType,
  WorkMode,
  ExperienceLevel,
  JobStatus,
} from '@hrm/types';

// ── Shared ─────────────────────────────────────────────────────────────────

export type JobsPage = { data: JobOpeningListResource[]; meta: PaginationMeta };
export type ApplicationsPage = { data: JobApplicationListResource[]; meta: PaginationMeta };

export type JobFilters = {
  search?: string;
  status?: JobStatus;
  department_id?: string;
  category_id?: string;
  work_type?: WorkType;
  experience_level?: ExperienceLevel;
  sort_by?: 'title' | 'created_at' | 'start_date' | 'end_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
};

export type ApplicationFilters = {
  page?: number;
  per_page?: number;
  stage_id?: string;
};

export type CreateJobPayload = {
  title: string;
  department_id: string;
  position_id: string;
  job_category_id?: string;
  work_type: WorkType;
  work_mode?: WorkMode;
  experience_level: ExperienceLevel;
  short_description: string;
  long_description?: string;
  requirements?: string;
  benefits?: string;
  start_date: string;
  end_date?: string;
  status?: JobStatus;
  custom_question_ids?: string[];
};

export type UpdateJobPayload = Partial<CreateJobPayload & { status: JobStatus }>;

export type MoveStagePayload = { stage_id: string; send_email?: boolean };

export type CreateNotePayload = { note: string; is_internal?: boolean };

export type CreateStagePayload = {
  name: string;
  order: number;
  color?: string;
  email_subject?: string;
  email_body?: string;
  send_email?: boolean;
  is_default?: boolean;
};

export type UpdateStagePayload = Partial<CreateStagePayload>;

export type CreateCategoryPayload = { name: string; description?: string; is_active?: boolean };
export type UpdateCategoryPayload = Partial<CreateCategoryPayload>;

export type CreateQuestionPayload = {
  question_text: string;
  question_type: 'text' | 'textarea' | 'select' | 'checkbox' | 'date' | 'file_upload' | 'toggle';
  options?: string[];
  is_required?: boolean;
};
export type UpdateQuestionPayload = Partial<CreateQuestionPayload>;

// ── Jobs ──────────────────────────────────────────────────────────────────

export async function listJobs(filters: JobFilters = {}): Promise<JobsPage> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.status) params.set('status', filters.status);
  if (filters.department_id) params.set('department_id', filters.department_id);
  if (filters.category_id) params.set('category_id', filters.category_id);
  if (filters.work_type) params.set('work_type', filters.work_type);
  if (filters.experience_level) params.set('experience_level', filters.experience_level);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<JobOpeningListResource[]> & { meta: PaginationMeta }>(
    `/admin/recruitment/jobs?${params}`
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function createJob(payload: CreateJobPayload): Promise<JobOpeningResource> {
  const res = await apiFetch<ApiResponse<JobOpeningResource>>('/admin/recruitment/jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

export async function getJob(id: string, locale?: string): Promise<JobOpeningResource> {
  const res = await apiFetch<ApiResponse<JobOpeningResource>>(
    `/admin/recruitment/jobs/${id}`,
    {},
    locale
  );
  return res.data!;
}

export async function updateJob(id: string, payload: UpdateJobPayload): Promise<JobOpeningResource> {
  const res = await apiFetch<ApiResponse<JobOpeningResource>>(
    `/admin/recruitment/jobs/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function deleteJob(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/recruitment/jobs/${id}`, { method: 'DELETE' });
}

// ── Applications ──────────────────────────────────────────────────────────

export async function listJobApplications(
  jobId: string,
  filters: ApplicationFilters = {},
  locale?: string
): Promise<ApplicationsPage> {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));
  if (filters.stage_id) params.set('stage_id', filters.stage_id);

  const res = await apiFetch<ApiResponse<JobApplicationListResource[]> & { meta: PaginationMeta }>(
    `/admin/recruitment/jobs/${jobId}/applications?${params}`,
    {},
    locale
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getApplication(id: string, locale?: string): Promise<JobApplicationResource> {
  const res = await apiFetch<ApiResponse<JobApplicationResource>>(
    `/admin/recruitment/applications/${id}`,
    {},
    locale
  );
  return res.data!;
}

export async function moveApplicationStage(
  id: string,
  payload: MoveStagePayload
): Promise<JobApplicationResource> {
  const res = await apiFetch<ApiResponse<JobApplicationResource>>(
    `/admin/recruitment/applications/${id}/stage`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function addApplicationNote(
  id: string,
  payload: CreateNotePayload
): Promise<ApplicationNoteResource> {
  const res = await apiFetch<ApiResponse<ApplicationNoteResource>>(
    `/admin/recruitment/applications/${id}/notes`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return res.data!;
}

// ── Pipeline Stages ───────────────────────────────────────────────────────

export async function listStages(locale?: string): Promise<JobStageResource[]> {
  const res = await apiFetch<ApiResponse<JobStageResource[]>>(
    '/admin/recruitment/stages',
    {},
    locale
  );
  return res.data ?? [];
}

export async function createStage(payload: CreateStagePayload): Promise<JobStageResource> {
  const res = await apiFetch<ApiResponse<JobStageResource>>('/admin/recruitment/stages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

export async function updateStage(id: string, payload: UpdateStagePayload): Promise<JobStageResource> {
  const res = await apiFetch<ApiResponse<JobStageResource>>(
    `/admin/recruitment/stages/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function deleteStage(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/recruitment/stages/${id}`, { method: 'DELETE' });
}

// ── Job Categories ─────────────────────────────────────────────────────────

export async function listCategories(): Promise<JobCategoryResource[]> {
  const res = await apiFetch<ApiResponse<JobCategoryResource[]>>('/admin/recruitment/categories');
  return res.data ?? [];
}

export async function createCategory(payload: CreateCategoryPayload): Promise<JobCategoryResource> {
  const res = await apiFetch<ApiResponse<JobCategoryResource>>('/admin/recruitment/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

export async function updateCategory(id: string, payload: UpdateCategoryPayload): Promise<JobCategoryResource> {
  const res = await apiFetch<ApiResponse<JobCategoryResource>>(
    `/admin/recruitment/categories/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function deleteCategory(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/recruitment/categories/${id}`, { method: 'DELETE' });
}

// ── Custom Questions ───────────────────────────────────────────────────────

export async function listCustomQuestions(): Promise<CustomQuestionResource[]> {
  const res = await apiFetch<ApiResponse<CustomQuestionResource[]>>(
    '/admin/recruitment/questions'
  );
  return res.data ?? [];
}

export async function createCustomQuestion(
  payload: CreateQuestionPayload
): Promise<CustomQuestionResource> {
  const res = await apiFetch<ApiResponse<CustomQuestionResource>>(
    '/admin/recruitment/questions',
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function updateCustomQuestion(
  id: string,
  payload: UpdateQuestionPayload
): Promise<CustomQuestionResource> {
  const res = await apiFetch<ApiResponse<CustomQuestionResource>>(
    `/admin/recruitment/questions/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
  return res.data!;
}

export async function deleteCustomQuestion(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(
    `/admin/recruitment/questions/${id}`,
    { method: 'DELETE' }
  );
}

// ── Departments & Positions (from M05) ────────────────────────────────────

export type DepartmentOption = { id: string; name: string };
export type PositionOption = { id: string; name: string; department_id: string };

export async function listDepartments(): Promise<DepartmentOption[]> {
  const res = await apiFetch<ApiResponse<DepartmentOption[]> & { meta: PaginationMeta }>(
    '/admin/departments?per_page=100'
  );
  return res.data ?? [];
}

export async function listPositions(departmentId: string): Promise<PositionOption[]> {
  const params = new URLSearchParams({ per_page: '100', department_id: departmentId });
  const res = await apiFetch<ApiResponse<Array<{ id: string; name: string; department: { id: string; name: string } }>> & { meta: PaginationMeta }>(
    `/admin/positions?${params}`
  );
  return (res.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    department_id: p.department.id,
  }));
}
