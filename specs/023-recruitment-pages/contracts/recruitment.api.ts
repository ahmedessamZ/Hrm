/**
 * M023 — Recruitment Pages API Contract
 *
 * Documents the frontend↔backend interface consumed by M023.
 * All endpoints are under /api/v1/ (set globally by NestJS API prefix).
 * This file is documentation only — it is NOT compiled or executed.
 */

import type {
  JobOpeningListResource,
  JobOpeningResource,
  JobApplicationListResource,
  JobApplicationResource,
  ApplicationNoteResource,
  JobStageResource,
  JobCategoryResource,
  CustomQuestionResource,
} from '@hrm/types';

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ApiResponse<T> {
  status: true;
  message: string; // already translated by backend
  data: T;
}

interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: PaginationMeta;
}

// ---------------------------------------------------------------------------
// Jobs  —  /admin/recruitment/jobs
// ---------------------------------------------------------------------------

/** GET /admin/recruitment/jobs */
interface ListJobsQuery {
  search?: string;
  status?: 'draft' | 'open' | 'closed' | 'archived';
  department_id?: string;
  category_id?: string;
  work_type?: 'full_time' | 'part_time' | 'contract' | 'internship';
  experience_level?: 'entry' | 'junior' | 'mid' | 'senior' | 'lead';
  sort_by?: 'title' | 'created_at' | 'start_date' | 'end_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;  // max 100
}
declare function listJobs(q: ListJobsQuery): Promise<PaginatedResponse<JobOpeningListResource>>;

/** POST /admin/recruitment/jobs */
interface CreateJobPayload {
  title: string;
  department_id: string;
  position_id: string;
  job_category_id?: string;
  work_type: 'full_time' | 'part_time' | 'contract' | 'internship';
  work_mode?: 'remote' | 'onsite' | 'hybrid';
  experience_level: 'entry' | 'junior' | 'mid' | 'senior' | 'lead';
  short_description: string;
  long_description?: string;
  requirements?: string;
  benefits?: string;
  start_date: string;  // YYYY-MM-DD or ISO datetime
  end_date: string;
  custom_question_ids?: string[];
}
declare function createJob(payload: CreateJobPayload): Promise<ApiResponse<JobOpeningResource>>;

/** GET /admin/recruitment/jobs/:id */
declare function getJob(id: string): Promise<ApiResponse<JobOpeningResource>>;

/** PUT /admin/recruitment/jobs/:id */
type UpdateJobPayload = Partial<CreateJobPayload & { status: 'draft' | 'open' | 'closed' | 'archived' }>;
declare function updateJob(id: string, payload: UpdateJobPayload): Promise<ApiResponse<JobOpeningResource>>;

/** DELETE /admin/recruitment/jobs/:id */
declare function deleteJob(id: string): Promise<ApiResponse<null>>;

/** GET /admin/recruitment/jobs/:id/applications */
interface ListJobApplicationsQuery {
  page?: number;
  per_page?: number;
  stage_id?: string;
}
declare function listJobApplications(jobId: string, q: ListJobApplicationsQuery): Promise<PaginatedResponse<JobApplicationListResource>>;

// ---------------------------------------------------------------------------
// Applications  —  /admin/recruitment/applications
// ---------------------------------------------------------------------------

/** GET /admin/recruitment/applications/:id */
declare function getApplication(id: string): Promise<ApiResponse<JobApplicationResource>>;

/** PUT /admin/recruitment/applications/:id/stage */
interface MoveStagePayload {
  stage_id: string;
  send_email?: boolean;  // default true
}
declare function moveApplicationStage(id: string, payload: MoveStagePayload): Promise<ApiResponse<JobApplicationResource>>;

/** POST /admin/recruitment/applications/:id/notes */
interface CreateNotePayload {
  note: string;          // field name is `note` (not `content`)
  is_internal?: boolean; // default true
}
declare function addApplicationNote(id: string, payload: CreateNotePayload): Promise<ApiResponse<ApplicationNoteResource>>;

// ---------------------------------------------------------------------------
// Pipeline Stages  —  /admin/recruitment/stages
// ---------------------------------------------------------------------------

/** GET /admin/recruitment/stages */
declare function listStages(): Promise<ApiResponse<JobStageResource[]>>;

/** POST /admin/recruitment/stages */
interface CreateStagePayload {
  name: string;
  order: number;
  color?: string;        // hex #rrggbb
  email_subject?: string;
  email_body?: string;
  send_email?: boolean;
  is_default?: boolean;
}
declare function createStage(payload: CreateStagePayload): Promise<ApiResponse<JobStageResource>>;

/**
 * PUT /admin/recruitment/stages/:id
 * NOTE: No bulk reorder endpoint exists. Reordering calls this per-stage
 * with updated `order` values.
 */
type UpdateStagePayload = Partial<CreateStagePayload>;
declare function updateStage(id: string, payload: UpdateStagePayload): Promise<ApiResponse<JobStageResource>>;

/** DELETE /admin/recruitment/stages/:id */
declare function deleteStage(id: string): Promise<ApiResponse<null>>;

// ---------------------------------------------------------------------------
// Job Categories  —  /admin/recruitment/categories
// ---------------------------------------------------------------------------

/** GET /admin/recruitment/categories */
declare function listCategories(): Promise<ApiResponse<JobCategoryResource[]>>;

/** POST /admin/recruitment/categories */
interface CreateCategoryPayload {
  name: string;
  description?: string;
  is_active?: boolean;
}
declare function createCategory(payload: CreateCategoryPayload): Promise<ApiResponse<JobCategoryResource>>;

/** PUT /admin/recruitment/categories/:id */
type UpdateCategoryPayload = Partial<CreateCategoryPayload>;
declare function updateCategory(id: string, payload: UpdateCategoryPayload): Promise<ApiResponse<JobCategoryResource>>;

/** DELETE /admin/recruitment/categories/:id */
declare function deleteCategory(id: string): Promise<ApiResponse<null>>;

// ---------------------------------------------------------------------------
// Custom Questions  —  /admin/recruitment/custom-questions
// ---------------------------------------------------------------------------

/** GET /admin/recruitment/custom-questions */
declare function listCustomQuestions(): Promise<ApiResponse<CustomQuestionResource[]>>;

/** POST /admin/recruitment/custom-questions */
interface CreateQuestionPayload {
  question_text: string;
  question_type: 'text' | 'textarea' | 'select' | 'checkbox' | 'date' | 'file_upload' | 'toggle';
  options?: string[];    // required when question_type is 'select' or 'checkbox' (min 2)
  is_required?: boolean;
}
declare function createCustomQuestion(payload: CreateQuestionPayload): Promise<ApiResponse<CustomQuestionResource>>;

/** PUT /admin/recruitment/custom-questions/:id */
type UpdateQuestionPayload = Partial<CreateQuestionPayload>;
declare function updateCustomQuestion(id: string, payload: UpdateQuestionPayload): Promise<ApiResponse<CustomQuestionResource>>;

/** DELETE /admin/recruitment/custom-questions/:id */
declare function deleteCustomQuestion(id: string): Promise<ApiResponse<null>>;

// ---------------------------------------------------------------------------
// Departments (from M05, used in filters/form)  —  /admin/departments
// ---------------------------------------------------------------------------

/** GET /admin/departments?per_page=200 */
interface DepartmentOption { id: string; name: string; }
declare function listDepartments(): Promise<PaginatedResponse<DepartmentOption>>;

// ---------------------------------------------------------------------------
// Positions (from M05, used in job form)  —  /admin/positions
// ---------------------------------------------------------------------------

/** GET /admin/positions?per_page=200 */
interface PositionOption { id: string; name: string; department_id: string; }
declare function listPositions(): Promise<PaginatedResponse<PositionOption>>;
